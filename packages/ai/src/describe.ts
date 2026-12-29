import { Subject } from "@magpiecut/core";
import type {
  AssetDescription,
  AssetId,
  DescriptionQuality,
  MediaAsset,
  Moment,
} from "@magpiecut/core";
import { DateTime, Effect, Schema, Stream } from "effect";
import { FootageNotDescribed } from "./errors.ts";
import type { ToolFailed, ToolTimedOut } from "./errors.ts";
import { describeFootagePrompt } from "./prompts/describe-footage.ts";
import { askTool } from "./tool.ts";
import type { AiTool } from "./tool.ts";

const BATCH_SIZE = 4;
const CONCURRENCY = 2;
const MAX_FRAMES = { high: 12, preview: 6 };
const TIMEOUT_MS = 5 * 60_000;

/** A JPEG, PNG or WebP picture of an item. `atMs` is missing for a still photo. */
export type Frame = { readonly atMs?: number; readonly path: string };

type InputQuality = AssetDescription["inputQuality"];

export type DescribeOptions<E, R> = {
  readonly assets: ReadonlyArray<MediaAsset>;
  /** What we know already, so nothing is paid for twice. */
  readonly existing: ReadonlyMap<AssetId, AssetDescription>;
  /** Called right before the frames are needed: `high` only when `preview` was not enough. */
  readonly loadFrames: (
    asset: MediaAsset,
    quality: InputQuality,
  ) => Effect.Effect<ReadonlyArray<Frame>, E, R>;
  readonly language?: "en" | "pl";
  readonly model?: string;
  readonly quality: DescriptionQuality;
};

export const needsDescription = (
  description: AssetDescription | undefined,
  quality: DescriptionQuality,
): boolean =>
  description?.promptVersion !== describeFootagePrompt.version ||
  (quality === "high" && description.inputQuality === "preview");

const text = Schema.String.check(Schema.isMaxLength(4000));
const DescribedItem = Schema.Struct({
  details: text,
  item: text,
  moments: Schema.Array(
    Schema.Struct({
      endMs: Schema.Finite,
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

/** Keeps moments inside the video, because the AI only estimates times between frames. */
const fitMoments = (
  moments: (typeof DescribedItem.Type)["moments"],
  durationMs: number | undefined,
): ReadonlyArray<Moment> => {
  if (durationMs === undefined) {
    return [];
  }
  const fit = (ms: number) => Math.min(durationMs, Math.max(0, Math.round(ms)));
  return moments
    .map((moment) => ({ ...moment, endMs: fit(moment.endMs), startMs: fit(moment.startMs) }))
    .filter(({ endMs, startMs }) => endMs > startMs)
    .toSorted((a, b) => a.startMs - b.startMs);
};

/** Spreads the choice over the whole item, first and last frame included. */
const pickFrames = (frames: ReadonlyArray<Frame>, limit: number): ReadonlyArray<Frame> =>
  frames.length <= limit
    ? frames
    : Array.from({ length: limit }, (_, index) =>
        frames.at(Math.round((index * (frames.length - 1)) / (limit - 1))),
      ).filter((frame) => frame !== undefined);

type Item = { readonly asset: MediaAsset; readonly frames: ReadonlyArray<Frame> };
type Result = {
  readonly asset: MediaAsset;
  readonly description: AssetDescription;
  readonly sure: boolean;
};

const buildPrompt = (items: ReadonlyArray<Item>, language = "en"): string => {
  const data = {
    items: items.map(({ asset }, index) => ({
      item: `a${index + 1}`,
      kind: asset.kind,
      ...(asset.durationMs !== undefined && { lengthMs: asset.durationMs }),
    })),
    pictures: items.flatMap(({ frames }, index) =>
      frames.map(({ atMs }) => ({ item: `a${index + 1}`, ...(atMs !== undefined && { atMs }) })),
    ),
  };
  return `${describeFootagePrompt.text}\nWrite summaries and details in ${language === "pl" ? "Polish" : "English"}.\n\nData:\n${JSON.stringify(data)}`;
};

/** An item without pictures is reported at the end. The rest is still worth describing. */
const load = <E, R>(
  loadFrames: DescribeOptions<E, R>["loadFrames"],
  asset: MediaAsset,
  quality: InputQuality,
) =>
  loadFrames(asset, quality).pipe(
    Effect.map((frames) => pickFrames(frames, MAX_FRAMES[quality])),
    Effect.orElseSucceed((): ReadonlyArray<Frame> => []),
  );

/**
 * Describes footage a few items at a time and emits each description as soon as it is ready. A
 * tool that stops working ends the stream. A single item that can't be described doesn't: the
 * others are finished first, then the stream fails with `FootageNotDescribed`.
 */
export const describeFootage = <E, R>(
  tool: AiTool,
  { assets, existing, loadFrames, language, model, quality }: DescribeOptions<E, R>,
): Stream.Stream<AssetDescription, FootageNotDescribed | ToolFailed | ToolTimedOut, R> =>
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
      return items.map(({ asset }, index): Result | undefined => {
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
              model: answer.model,
              moments: fitMoments(found.moments, asset.durationMs),
              promptVersion: describeFootagePrompt.version,
              summary: found.summary,
            },
            sure: found.sure,
          }
        );
      });
    });

    const describeBatch = Effect.fnUntraced(function* (
      batch: ReadonlyArray<MediaAsset>,
      inputQuality: InputQuality,
    ) {
      const items: Array<Item> = [];
      for (const asset of batch) {
        const frames = yield* load(loadFrames, asset, inputQuality);
        if (frames.length > 0) {
          items.push({ asset, frames });
        } else {
          failed.push({ assetId: asset.id, reason: "There were no pictures of it to look at." });
        }
      }
      if (items.length === 0) {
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
      return [...first, ...second].filter((result) => result !== undefined);
    });

    const improve = Effect.fnUntraced(function* ({ asset, description, sure }: Result) {
      if (sure || description.inputQuality === "high") {
        return description;
      }
      const frames = yield* load(loadFrames, asset, "high");
      const [better] = frames.length === 0 ? [] : yield* ask([{ asset, frames }], "high");
      return better?.description ?? description;
    });

    const inputQuality = quality === "high" ? "high" : "preview";
    // Large pictures go one item at a time, or a request becomes too big to send.
    const size = quality === "high" ? 1 : BATCH_SIZE;
    const waiting = assets.filter(({ id }) => needsDescription(existing.get(id), quality));
    const batches = Array.from({ length: Math.ceil(waiting.length / size) }, (_, index) =>
      waiting.slice(index * size, (index + 1) * size),
    );

    return Stream.fromIterable(batches).pipe(
      Stream.mapEffect((batch) => describeBatch(batch, inputQuality), {
        concurrency: CONCURRENCY,
        unordered: true,
      }),
      Stream.flattenIterable,
      Stream.mapEffect(improve, { concurrency: CONCURRENCY, unordered: true }),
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
