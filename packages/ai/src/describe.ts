import type {
  Thinking,
  AssetDescription,
  AssetId,
  DescriptionQuality,
  MediaAsset,
  Moment,
} from "@magpiecut/core";
import { Subject, needsDescription } from "@magpiecut/core";
import { DateTime, Effect, Schema, Semaphore, Stream } from "effect";
import type { Scope } from "effect";
import { joinParts, videoParts } from "./moments.ts";
import type { VideoPart } from "./moments.ts";
import { FootageNotDescribed } from "./errors.ts";
import type { ToolFailed, ToolTimedOut } from "./errors.ts";
import { describeFootagePrompt } from "./prompts/describe-footage.ts";
import { askTool } from "./tool.ts";
import type { AiTool } from "./tool.ts";

const BATCH_SIZE = 8;
const CONCURRENCY = 6;
const PARTS_AT_ONCE = 3;
const TIMEOUT_MS = 5 * 60_000;

/** How many photos go in one request. A model of the user's own has a small context. */
export const requestSize = (quality: DescriptionQuality, own: boolean) =>
  own ? 1 : quality === "high" ? 4 : BATCH_SIZE;

/** A still, one timed frame, or a sheet with tile times in reading order. */
export type Frame = {
  readonly atMs?: number;
  readonly timesMs?: ReadonlyArray<number>;
  readonly path: string;
  readonly width?: number;
};

type Pictures = {
  readonly frames: ReadonlyArray<Frame>;
  readonly framesPerSecond?: number;
  readonly changesMs?: ReadonlyArray<number>;
  readonly audio?: ReadonlyArray<Moment>;
};

type InputQuality = AssetDescription["inputQuality"];

/** Hints for one item. Keep source information separate from file paths and identifiers. */
export type DescriptionContext = {
  readonly place?: string;
  readonly timeZone?: string;
  readonly albums?: ReadonlyArray<string>;
  readonly folders?: ReadonlyArray<string>;
  readonly caption?: string;
  readonly keywords?: ReadonlyArray<string>;
};

export type DescribeOptions<E, R> = {
  /** Read just before asking, so a lookup can finish while pictures are prepared. */
  readonly context?: (asset: MediaAsset) => DescriptionContext;
  /** Shared by concurrent batches. Prepare pictures while waiting, then read the latest hints. */
  readonly requests?: Semaphore.Semaphore;
  readonly assets: ReadonlyArray<MediaAsset>;
  /** What we know already, so nothing is paid for twice. */
  readonly existing: ReadonlyMap<AssetId, AssetDescription>;
  /** The scope holds pictures for one batch or part, including a possible higher quality retry. */
  readonly loadFrames: (
    asset: MediaAsset,
    quality: InputQuality,
    part?: VideoPart,
  ) => Effect.Effect<Pictures, E, R | Scope.Scope>;
  readonly onProgress?: (id: AssetId, fraction: number) => void;
  readonly language?: "en" | "pl";
  readonly model?: string;
  readonly thinking?: Thinking;
  readonly quality: DescriptionQuality;
};

const text = Schema.String.check(Schema.isMaxLength(4000));
// Tools write the answer in this order. Naming the item first keeps a note with its own picture.
const DescribedItem = Schema.Struct({
  item: text,
  summary: text,
  details: text,
  moments: Schema.Array(
    Schema.Struct({
      endMs: Schema.Finite,
      kind: Schema.Literals(["scene", "event"]),
      quality: Schema.Literals(["strong", "good", "skip"]),
      startMs: Schema.Finite,
      summary: text,
    }),
  ).check(Schema.isMaxLength(100)),
  subject: Schema.NullOr(Subject),
  readableText: Schema.Boolean,
  sure: Schema.Boolean,
});
const Answer = Schema.Struct({
  items: Schema.Array(DescribedItem).check(Schema.isMaxLength(BATCH_SIZE)),
});

type Item = Pictures & { readonly asset: MediaAsset; readonly part?: VideoPart };
type Result = {
  readonly item: Item;
  readonly description: AssetDescription;
  readonly sure: boolean;
  readonly changesMs: ReadonlyArray<number>;
};

export function captureTime(capturedAt?: string, timeZone?: string) {
  if (!capturedAt || !Number.isFinite(Date.parse(capturedAt))) {
    return undefined;
  }
  const instant = new Date(capturedAt);
  if (timeZone) {
    try {
      return {
        local: new Intl.DateTimeFormat("sv-SE", {
          timeZone,
          dateStyle: "short",
          timeStyle: "medium",
        }).format(instant),
      };
    } catch {
      // The OS may know a newer time zone than this runtime.
    }
  }
  return { utc: instant.toISOString() };
}

function hints(asset: MediaAsset, context: DescriptionContext = {}) {
  const { place, timeZone, albums, folders, caption, keywords } = context;
  const captured = asset.cameraTime
    ? { camera: asset.cameraTime }
    : captureTime(asset.capturedAt, timeZone);
  return {
    ...(captured && { captured }),
    ...(place && { place }),
    ...(albums?.length && { albums }),
    ...(folders?.length && { folders }),
    ...(caption?.trim() && { caption }),
    ...(keywords?.length && { keywords }),
  };
}

const buildPrompt = (
  items: ReadonlyArray<Item>,
  language = "en",
  context?: (asset: MediaAsset) => DescriptionContext,
): string => {
  const data = {
    items: items.map(({ asset, part, changesMs }, index) => ({
      item: `a${index + 1}`,
      kind: asset.kind,
      context: hints(asset, context?.(asset)),
      ...(part && { lengthMs: part.lengthMs, changesMs }),
    })),
    pictures: items
      .flatMap(({ frames }, index) => frames.map((frame) => ({ ...frame, item: `a${index + 1}` })))
      .map(({ atMs, timesMs, item }, index) => ({
        picture: index + 1,
        item,
        timesMs,
        ...(atMs !== undefined && { atMs }),
      })),
  };
  return `${describeFootagePrompt.text}\nWrite summaries and details in ${language === "pl" ? "Polish" : "English"}.\n\nData:\n${JSON.stringify(data)}`;
};

const load = <E, R>(
  loadFrames: DescribeOptions<E, R>["loadFrames"],
  asset: MediaAsset,
  input: InputQuality,
  part?: VideoPart,
) =>
  loadFrames(asset, input, part).pipe(
    Effect.map((pictures): Item | undefined =>
      pictures.frames.length ? { ...pictures, asset, ...(part && { part }) } : undefined,
    ),
    Effect.orElseSucceed(() => undefined),
  );

const isLarger = (better: Item, item: Item) => {
  const width = item.frames[0]?.width;
  const next = better.frames[0]?.width;
  return !width || !next || next > width;
};

/**
 * Describes footage a few items at a time and emits each description as soon as it is ready. A
 * tool that stops working ends the stream. A single item that can't be described doesn't: the
 * others are finished first, then the stream fails with `FootageNotDescribed`.
 */
export const describeFootage = <E, R>(
  tool: AiTool,
  {
    assets,
    existing,
    context,
    requests,
    loadFrames,
    language,
    model,
    thinking,
    quality,
    onProgress,
  }: DescribeOptions<E, R>,
): Stream.Stream<
  AssetDescription,
  FootageNotDescribed | ToolFailed | ToolTimedOut,
  Exclude<R, Scope.Scope>
> =>
  Stream.suspend(() => {
    const levels = tool.info.models?.find((item) => item.id === model)?.thinking;
    // Keep descriptions fast, without inventing a level for a model that has none.
    const effort =
      thinking ??
      (tool.info.id !== "own" && (!levels || levels.includes("low")) ? "low" : undefined);
    const failed: Array<{ readonly assetId: AssetId; readonly reason: string }> = [];

    const ask = Effect.fnUntraced(function* (
      items: ReadonlyArray<Item>,
      inputQuality: InputQuality,
    ) {
      const request = Effect.suspend(() =>
        askTool(tool, Answer, {
          model,
          pictures: items.flatMap(({ frames }) => frames.map(({ path }) => path)),
          prompt: buildPrompt(items, language, context),
          ...(effort && { thinking: effort }),
          timeoutMs: TIMEOUT_MS,
        }),
      );
      const answer = yield* (requests ? requests.withPermit(request) : request).pipe(
        Effect.catchTag("InvalidAnswer", () => Effect.succeed(undefined)),
      );
      const describedAt = DateTime.formatIso(yield* DateTime.now);
      return items.map((item, index): Result | undefined => {
        const { asset, part, changesMs, audio, framesPerSecond } = item;
        const found = answer?.value.items.find((entry) => entry.item === `a${index + 1}`);
        return (
          answer &&
          found && {
            item,
            description: {
              assetId: asset.id,
              describedAt,
              details: found.details,
              readableText: found.readableText,
              ...(found.subject && { subject: found.subject }),
              inputQuality,
              ...(framesPerSecond && { framesPerSecond }),
              model: answer.model,
              moments: part ? [...found.moments, ...(audio ?? [])] : [],
              promptVersion: describeFootagePrompt.version,
              summary: found.summary,
            },
            sure: found.sure,
            changesMs: changesMs ?? [],
          }
        );
      });
    });

    const describeBatch = Effect.fnUntraced(function* (
      batch: ReadonlyArray<MediaAsset>,
      loading: Semaphore.Semaphore,
      part?: VideoPart,
    ) {
      const inputQuality =
        quality === "high" ? "high" : part && quality === "quick" ? "quick" : "preview";
      const loaded = yield* loading.withPermit(
        Effect.forEach(batch, (asset) => load(loadFrames, asset, inputQuality, part), {
          concurrency: "unbounded",
        }),
      );
      const items = loaded.filter((item) => item !== undefined);
      for (const [index, asset] of batch.entries()) {
        if (!loaded[index]) {
          failed.push({ assetId: asset.id, reason: "There were no pictures of it to look at." });
        }
      }
      if (!items.length) {
        return [];
      }
      const first = yield* ask(items, inputQuality);
      const missing = items.filter((_, index) => !first[index]);
      const second = missing.length === 0 ? [] : yield* ask(missing, inputQuality);
      for (const [index, { asset }] of missing.entries()) {
        if (!second[index]) {
          failed.push({ assetId: asset.id, reason: "The AI tool gave no usable description." });
        }
      }
      const results = [...first, ...second].filter((result) => result !== undefined);
      if (quality !== "automatic" || results.every(({ sure }) => sure)) {
        return results;
      }
      const looks = yield* Effect.forEach(
        results,
        ({ item, sure }) =>
          sure
            ? Effect.succeed(undefined)
            : load(loadFrames, item.asset, "high", part).pipe(
                // Photos kept in iCloud can have nothing larger on this Mac.
                Effect.map((better) => (better && isLarger(better, item) ? better : undefined)),
              ),
        { concurrency: "unbounded" },
      );
      const better = looks.filter((item) => item !== undefined);
      const improved = better.length ? yield* ask(better, "high") : [];
      return results.map(
        (result) =>
          improved.find((other) => other?.item.asset.id === result.item.asset.id) ?? result,
      );
    }, Effect.scoped);

    const describeVideo = Effect.fnUntraced(function* (asset: MediaAsset, durationMs: number) {
      // Reading in order lets the first part with speech settle the language for the rest.
      const reading = yield* Semaphore.make(1);
      let done = 0;
      let stopped = false;
      const parts = yield* Effect.forEach(
        videoParts(durationMs, quality, tool.contextTokens),
        Effect.fnUntraced(function* (part) {
          if (stopped) {
            return [];
          }
          const [result] = yield* describeBatch([asset], reading, part);
          if (!result) {
            stopped = true;
            return [];
          }
          done += part.lengthMs;
          if (done < durationMs) {
            onProgress?.(asset.id, done / durationMs);
          }
          const { description, changesMs } = result;
          return [{ ...part, description, changesMs }];
        }),
        { concurrency: tool.contextTokens ? 1 : PARTS_AT_ONCE },
      );
      return stopped ? [] : [joinParts(parts.flat())];
    });

    const describe = Effect.fnUntraced(function* (batch: ReadonlyArray<MediaAsset>) {
      const [asset] = batch;
      if (asset?.kind === "video" && asset.durationMs) {
        return yield* describeVideo(asset, asset.durationMs);
      }
      const results = yield* describeBatch(batch, yield* Semaphore.make(1));
      return results.map(({ description }) => description);
    });

    const waiting = assets.filter(({ id }) => needsDescription(existing.get(id), quality));
    const batches: Array<Array<MediaAsset>> = [];
    for (const asset of waiting) {
      const batch = batches.at(-1);
      if (
        asset.kind !== "video" &&
        batch &&
        batch.length < requestSize(quality, !!tool.contextTokens) &&
        batch[0]?.kind !== "video"
      ) {
        batch.push(asset);
      } else {
        batches.push([asset]);
      }
    }
    return Stream.fromIterable(batches).pipe(
      Stream.mapEffect(describe, { concurrency: CONCURRENCY, unordered: true }),
      Stream.flattenIterable,
      Stream.concat(
        Stream.suspend(() =>
          failed.length === 0
            ? Stream.empty
            : Stream.fail(
                new FootageNotDescribed({
                  items: failed,
                  message: `${failed.length} of ${waiting.length} items could not be described.`,
                }),
              ),
        ),
      ),
    );
  });
