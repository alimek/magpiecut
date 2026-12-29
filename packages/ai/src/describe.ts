import { Subject, needsDescription } from "@magpiecut/core";
import type {
  AssetDescription,
  AssetId,
  DescriptionQuality,
  MediaAsset,
  Moment,
} from "@magpiecut/core";
import { DateTime, Effect, Schema, Stream } from "effect";
import type { Scope } from "effect";
import { joinParts, videoParts } from "./moments.ts";
import type { VideoPart } from "./moments.ts";
import { FootageNotDescribed } from "./errors.ts";
import type { ToolFailed, ToolTimedOut } from "./errors.ts";
import { describeFootagePrompt } from "./prompts/describe-footage.ts";
import { askTool } from "./tool.ts";
import type { AiTool } from "./tool.ts";

const BATCH_SIZE = 4;
const CONCURRENCY = 2;
const TIMEOUT_MS = 5 * 60_000;

/** A still, one timed frame, or a sheet with tile times in reading order. */
export type Frame = {
  readonly atMs?: number;
  readonly timesMs?: ReadonlyArray<number>;
  readonly path: string;
};

type Pictures = {
  readonly frames: ReadonlyArray<Frame>;
  readonly framesPerSecond?: number;
  readonly changesMs?: ReadonlyArray<number>;
  readonly audio?: ReadonlyArray<Moment>;
};

type InputQuality = AssetDescription["inputQuality"];

export type DescribeOptions<E, R> = {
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
  readonly quality: DescriptionQuality;
};

const text = Schema.String.check(Schema.isMaxLength(4000));
const DescribedItem = Schema.Struct({
  details: text,
  item: text,
  moments: Schema.Array(
    Schema.Struct({
      endMs: Schema.Finite,
      kind: Schema.Literals(["scene", "event"]),
      quality: Schema.Literals(["strong", "good", "skip"]),
      startMs: Schema.Finite,
      summary: text,
    }),
  ).check(Schema.isMaxLength(100)),
  summary: text,
  subject: Schema.NullOr(Subject),
  readableText: Schema.Boolean,
  sure: Schema.Boolean,
});
const Answer = Schema.Struct({
  items: Schema.Array(DescribedItem).check(Schema.isMaxLength(BATCH_SIZE)),
});

type Item = Pictures & { readonly asset: MediaAsset; readonly part?: VideoPart };
type Result = {
  readonly asset: MediaAsset;
  readonly description: AssetDescription;
  readonly sure: boolean;
  readonly changesMs: ReadonlyArray<number>;
};

const buildPrompt = (items: ReadonlyArray<Item>, language = "en"): string => {
  const data = {
    items: items.map(({ asset, part, changesMs }, index) => ({
      item: `a${index + 1}`,
      kind: asset.kind,
      ...(part && { lengthMs: part.lengthMs, changesMs }),
    })),
    pictures: items.flatMap(({ frames }, index) =>
      frames.map(({ atMs, timesMs }) => ({
        timesMs,
        item: `a${index + 1}`,
        ...(atMs !== undefined && { atMs }),
      })),
    ),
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

/**
 * Describes footage a few items at a time and emits each description as soon as it is ready. A
 * tool that stops working ends the stream. A single item that can't be described doesn't: the
 * others are finished first, then the stream fails with `FootageNotDescribed`.
 */
export const describeFootage = <E, R>(
  tool: AiTool,
  { assets, existing, loadFrames, language, model, quality, onProgress }: DescribeOptions<E, R>,
): Stream.Stream<
  AssetDescription,
  FootageNotDescribed | ToolFailed | ToolTimedOut,
  Exclude<R, Scope.Scope>
> =>
  Stream.suspend(() => {
    const failed: Array<{ readonly assetId: AssetId; readonly reason: string }> = [];

    const ask = Effect.fnUntraced(function* (
      items: ReadonlyArray<Item>,
      inputQuality: InputQuality,
    ) {
      const answer = yield* askTool(tool, Answer, {
        model,
        pictures: items.flatMap(({ frames }) => frames.map(({ path }) => path)),
        prompt: buildPrompt(items, language),
        timeoutMs: TIMEOUT_MS,
      }).pipe(Effect.catchTag("InvalidAnswer", () => Effect.succeed(undefined)));
      const describedAt = DateTime.formatIso(yield* DateTime.now);
      return items.map(
        ({ asset, part, changesMs, audio, framesPerSecond }, index): Result | undefined => {
          const found = answer?.value.items.find(({ item }) => item === `a${index + 1}`);
          return (
            answer &&
            found && {
              asset,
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
        },
      );
    });

    const describeBatch = Effect.fnUntraced(function* (
      batch: ReadonlyArray<MediaAsset>,
      part?: VideoPart,
    ) {
      const inputQuality =
        quality === "high" ? "high" : part && quality === "quick" ? "quick" : "preview";
      const items: Array<Item> = [];
      for (const asset of batch) {
        const item = yield* load(loadFrames, asset, inputQuality, part);
        if (item) {
          items.push(item);
        } else {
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
      const results: Array<Result> = [];
      for (const result of [...first, ...second]) {
        if (!result) {
          continue;
        }
        if (result.sure || quality !== "automatic") {
          results.push(result);
          continue;
        }
        const better = yield* load(loadFrames, result.asset, "high", part);
        const [improved] = better ? yield* ask([better], "high") : [];
        results.push(improved ?? result);
      }
      return results;
    }, Effect.scoped);

    const describe = Effect.fnUntraced(function* (batch: ReadonlyArray<MediaAsset>) {
      const [asset] = batch;
      if (asset?.kind !== "video" || !asset.durationMs) {
        return (yield* describeBatch(batch)).map((result) => result.description);
      }
      const parts = [];
      for (const part of videoParts(asset.durationMs, quality, tool.contextTokens)) {
        const [result] = yield* describeBatch(batch, part);
        if (!result) {
          return [];
        }
        parts.push({ ...part, description: result.description, changesMs: result.changesMs });
        const end = part.startMs + part.lengthMs;
        if (end < asset.durationMs) {
          onProgress?.(asset.id, end / asset.durationMs);
        }
      }
      return [joinParts(parts)];
    });

    const waiting = assets.filter(({ id }) => needsDescription(existing.get(id), quality));
    const batches: Array<Array<MediaAsset>> = [];
    for (const asset of waiting) {
      const batch = batches.at(-1);
      if (
        !tool.contextTokens &&
        quality !== "high" &&
        asset.kind !== "video" &&
        batch &&
        batch.length < BATCH_SIZE &&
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
