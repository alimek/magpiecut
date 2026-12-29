import { Schema } from "effect";

/** Our own ID for a file. It stays the same across films, so a description is never paid for twice. */
export const AssetId = Schema.String.pipe(Schema.brand("AssetId"));
export type AssetId = typeof AssetId.Type;

export const AlbumId = Schema.String.pipe(Schema.brand("AlbumId"));
export type AlbumId = typeof AlbumId.Type;

const Milliseconds = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0));

/** Frames per second as a fraction, because 29.97 is really 30000/1001. */
export const FrameRate = Schema.Struct({
  denominator: Schema.Int.check(Schema.isGreaterThan(0)),
  numerator: Schema.Int.check(Schema.isGreaterThan(0)),
});
export type FrameRate = typeof FrameRate.Type;

const FILM_RATES = [30, 25, 24] as const;
function nearestFilmRate(rate: number) {
  let shown = rate;
  while (shown > 32) {
    shown /= 2;
  }
  return FILM_RATES.reduce<number>(
    (best, film) => (Math.abs(film - shown) < Math.abs(best - shown) ? film : best),
    FILM_RATES[0],
  );
}
/**
 * The frame rate most of the videos fit, because dropped or repeated frames make movement jerk.
 * Fast video counts as its half: 60 plays well at 30. Films of photos get 30.
 */
export function filmFrameRate(videos: ReadonlyArray<number>): FrameRate {
  // Time-lapses and screen recordings can report a few frames per second. They don't vote.
  const votes = videos.flatMap((rate) => (rate < 20 ? [] : nearestFilmRate(rate)));
  const count = (rate: number) => votes.filter((vote) => vote === rate).length;
  const numerator = FILM_RATES.reduce<number>(
    (best, rate) => (count(rate) > count(best) ? rate : best),
    FILM_RATES[0],
  );
  return { denominator: 1, numerator };
}

/** Where the original lives. We only ever read it. */
export const MediaSource = Schema.Union([
  Schema.TaggedStruct("Photos", {
    /** Stable across devices. Missing when the library is not synced with iCloud. */
    cloudIdentifier: Schema.optionalKey(Schema.String),
    localIdentifier: Schema.String,
  }),
  Schema.TaggedStruct("Disk", { path: Schema.String }),
]);
export type MediaSource = typeof MediaSource.Type;

export const MediaAsset = Schema.Struct({
  /** `cloudOnly` means the original has to be downloaded before it can be used in a film. */
  availability: Schema.Literals(["local", "cloudOnly"]),
  capturedAt: Schema.optionalKey(Schema.String),
  /** Missing for still photos. */
  durationMs: Schema.optionalKey(Milliseconds),
  filename: Schema.String,
  height: Schema.Int,
  id: AssetId,
  isFavorite: Schema.Boolean,
  kind: Schema.Literals(["video", "photo", "livePhoto"]),
  location: Schema.optionalKey(
    Schema.Struct({ latitude: Schema.Finite, longitude: Schema.Finite }),
  ),
  source: MediaSource,
  width: Schema.Int,
});
export type MediaAsset = typeof MediaAsset.Type;

export const Album = Schema.Struct({
  assetCount: Schema.Int,
  coverAssetId: Schema.optionalKey(AssetId),
  id: AlbumId,
  title: Schema.String,
});
export type Album = typeof Album.Type;

/** A stretch of a video worth using, or worth avoiding. */
export const Moment = Schema.Struct({
  endMs: Milliseconds,
  /** Older descriptions contain scenes only. Speech holds the spoken phrase in summary. */
  kind: Schema.optionalKey(Schema.Literals(["scene", "event", "speech", "sound"])),
  quality: Schema.Literals(["strong", "good", "skip"]),
  startMs: Milliseconds,
  summary: Schema.String,
});
export type Moment = typeof Moment.Type;

const coordinate = Schema.Finite.check(Schema.isBetween({ minimum: 0, maximum: 1 }));
export const Subject = Schema.Struct({ x: coordinate, y: coordinate });
export const Framing = Schema.Literals(["fit", "fill"]);
export const pictureFields = {
  subject: Schema.optionalKey(Subject),
  readableText: Schema.optionalKey(Schema.Boolean),
};

export const AssetDescription = Schema.Struct({
  ...pictureFields,
  assetId: AssetId,
  describedAt: Schema.String,
  details: Schema.String,
  /** Missing for photos and for videos described before we kept it. */
  framesPerSecond: Schema.optionalKey(Schema.Finite),
  /** Quick samples videos sparsely. Preview and high use the same timing at different sizes. */
  inputQuality: Schema.Literals(["quick", "preview", "high"]),
  model: Schema.String,
  /** Empty for still photos. */
  moments: Schema.Array(Moment),
  /** Which version of the instructions the AI followed. An older one means it is worth asking again. */
  promptVersion: Schema.optionalKey(Schema.Int),
  summary: Schema.String,
});
export type AssetDescription = typeof AssetDescription.Type;

export const DescriptionQuality = Schema.Literals(["quick", "automatic", "high"]);
export type DescriptionQuality = typeof DescriptionQuality.Type;
export const DESCRIPTION_PROMPT_VERSION = 2;
export const needsDescription = (
  description: AssetDescription | undefined,
  quality: DescriptionQuality,
): boolean =>
  (description?.promptVersion ?? 0) < DESCRIPTION_PROMPT_VERSION ||
  (description?.promptVersion === DESCRIPTION_PROMPT_VERSION &&
    ((quality !== "quick" && description.inputQuality === "quick") ||
      (quality === "high" && description.inputQuality !== "high")));

export function descriptionCounts(
  ids: Iterable<AssetId>,
  notes: ReadonlyMap<AssetId, AssetDescription>,
  quality: DescriptionQuality,
) {
  let send = 0,
    renew = 0,
    reuse = 0;
  for (const id of ids) {
    const note = notes.get(id);
    if (needsDescription(note, quality)) {
      send++;
      if (note) {
        renew++;
      }
    } else {
      reuse++;
    }
  }
  return { send, renew, reuse };
}

/** An original that has been copied into the project folder and can be opened as a normal file. */
export const ResolvedMedia = Schema.Struct({
  assetId: AssetId,
  durationMs: Schema.optionalKey(Milliseconds),
  frameRate: Schema.optionalKey(FrameRate),
  hasAudio: Schema.Boolean,
  height: Schema.Int,
  path: Schema.String,
  width: Schema.Int,
});
export type ResolvedMedia = typeof ResolvedMedia.Type;
