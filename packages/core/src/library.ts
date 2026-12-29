import { Schema as S } from "effect";
import {
  AlbumId,
  AssetDescription,
  AssetId,
  DescriptionQuality,
  MediaAsset,
  Moment,
} from "./media.ts";
import { Tool, ToolBlock } from "./tools.ts";

/** The renderer and AI get opaque IDs, never paths or Photos identifiers. */
export const FootageItem = S.Struct({
  ...MediaAsset.fields,
  source: S.Literals(["Photos", "Disk"]),
});
export type FootageItem = typeof FootageItem.Type;

export const PhotosSource = S.Union([
  S.TaggedStruct("Photos", {}),
  S.TaggedStruct("Album", { albumId: AlbumId, title: S.String }),
]);
export type PhotosSource = typeof PhotosSource.Type;
export const LibrarySource = S.Struct({
  id: S.String,
  kind: S.Literals(["Photos", "Album", "Folder", "File"]),
  name: S.String,
  count: S.Int,
  unavailable: S.Boolean,
  albumId: S.optionalKey(AlbumId),
  covers: S.Array(AssetId),
  cloud: S.Int,
  /** Its files are being listed for the first time, so the counts mean nothing yet. */
  reading: S.optionalKey(S.Boolean),
});
export type LibrarySource = typeof LibrarySource.Type;

const nonnegative = S.Int.check(S.isGreaterThanOrEqualTo(0));
const page = {
  sourceId: S.optionalKey(S.String),
  limit: S.optionalKey(S.Int.check(S.isBetween({ minimum: 1, maximum: 200 }))),
  offset: S.optionalKey(nonnegative),
};
/** Capture dates are ISO strings, from inclusive and until exclusive. Length is the item's. */
export const LibraryQuery = S.Struct({
  ...page,
  text: S.optionalKey(S.String.check(S.isMaxLength(512))),
  kind: Moment.fields.kind,
  mediaKind: S.optionalKey(MediaAsset.fields.kind),
  quality: S.optionalKey(Moment.fields.quality),
  from: S.optionalKey(S.String),
  until: S.optionalKey(S.String),
  place: S.optionalKey(
    S.Struct({ south: S.Finite, north: S.Finite, west: S.Finite, east: S.Finite }),
  ),
  minDurationMs: S.optionalKey(nonnegative),
  maxDurationMs: S.optionalKey(nonnegative),
});
export type LibraryQuery = typeof LibraryQuery.Type;
export const LibraryHit = S.Struct({
  ...Moment.fields,
  kind: S.requiredKey(Moment.fields.kind),
  item: AssetId,
});
export type LibraryHit = typeof LibraryHit.Type;
export const DescribedItem = S.Struct({ item: FootageItem, description: AssetDescription });
export type DescribedItem = typeof DescribedItem.Type;

export const DescribingOptions = S.Struct({
  tool: Tool,
  quality: DescriptionQuality,
  language: S.Literals(["en", "pl"]),
});
export type DescribingOptions = typeof DescribingOptions.Type;
export const PauseReason = S.Literals([
  ...ToolBlock.literals,
  "paused",
  "consentRequired",
  "storage",
]);
export type PauseReason = typeof PauseReason.Type;
export const LibraryCounts = S.Struct({
  done: S.Int,
  waiting: S.Int,
  failed: S.Int,
  cloud: S.Int,
  videos: S.Int,
  fromPhotos: S.Int,
  renew: S.Int,
});
export type LibraryCounts = typeof LibraryCounts.Type;

export const DescribingState = S.Struct({
  options: S.NullOr(DescribingOptions),
  paused: S.NullOr(PauseReason),
  current: S.Array(AssetId),
  scanning: S.Boolean,
  /** Fraction completed for active videos with at least one finished part. */
  progress: S.Record(AssetId, S.Finite.check(S.isBetween({ minimum: 0, maximum: 1 }))),
  ...LibraryCounts.fields,
});
export type DescribingState = typeof DescribingState.Type;
const status = S.Literals(["waiting", "cloud", "failed", "done"]);
export const LibraryPage = S.Struct({
  ...page,
  afterId: S.optionalKey(AssetId),
  media: S.optionalKey(S.Literals(["video", "photo"])),
  status: S.optionalKey(status),
});
export type LibraryPage = typeof LibraryPage.Type;
export const LibraryEntry = S.Struct({
  item: FootageItem,
  status,
  summary: S.optionalKey(S.String),
});
export type LibraryEntry = typeof LibraryEntry.Type;
