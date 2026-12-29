import { Schema as S } from "effect";
import { Brief, ClipId, Cut, Project, ProjectId } from "./cut.ts";
import {
  Album,
  AlbumId,
  AssetDescription,
  AssetId,
  FrameRate,
  MediaAsset,
  ResolvedMedia,
} from "./media.ts";

const PhotosAccess = S.Literals(["granted", "limited", "denied", "notDetermined"]);
export type PhotosAccess = typeof PhotosAccess.Type;
const DescriptionQuality = S.Literals(["automatic", "high"]);
export type DescriptionQuality = typeof DescriptionQuality.Type;
const ExportFormat = S.Literals(["mp4", "davinci", "finalcut"]);
export type ExportFormat = typeof ExportFormat.Type;
const Tool = S.Literals(["codex", "claude", "antigravity"]);
const Assignment = S.NullOr(S.Struct({ tool: Tool, model: S.String }));
const Tools = S.Struct({
  installed: S.Array(
    S.Struct({
      id: Tool,
      canAnswerAsJson: S.Boolean,
      canLookAtPictures: S.Boolean,
      canMakePictures: S.Boolean,
    }),
  ),
  describe: Assignment,
  plan: Assignment,
  pictures: S.NullOr(Tool),
});
export type Tools = typeof Tools.Type;

export const DesktopError = S.Literals([
  "InvalidRequest",
  "Busy",
  "StorageFailed",
  "DamagedFile",
  "ProjectMissing",
  "CutMissing",
  "ToolMissing",
  "ToolFailed",
  "ToolTimedOut",
  "FootageNotDescribed",
  "CutNotPlanned",
  "NoPhotosAccess",
  "MediaGone",
  "NotOnThisMac",
  "DownloadFailed",
  "MediaUnreadable",
  "WriteFailed",
  "HelperFailed",
  "HelperMissing",
  "BrowserFailed",
  "RenderFailed",
  "TimelineFailed",
  "Unexpected",
]);
export type DesktopError = typeof DesktopError.Type;
const job = { jobId: S.String, kind: S.Literals(["describe", "plan", "revise", "export"]) };
export type JobId = string;
export const JobEvent = S.Union([
  S.TaggedStruct("Progress", {
    ...job,
    stage: S.Literals([
      "describing",
      "planning",
      "copying",
      "browser",
      "preparing",
      "rendering",
      "encoding",
      "muxing",
      "timeline",
    ]),
    done: S.Finite,
    total: S.Finite,
  }),
  S.TaggedStruct("Described", { ...job, description: AssetDescription }),
  S.TaggedStruct("CutReady", { ...job, cut: Cut, changes: S.Array(S.String) }),
  S.TaggedStruct("Exported", { ...job, folderId: S.String, files: S.Array(S.String) }),
  S.TaggedStruct("Completed", job),
  S.TaggedStruct("Cancelled", job),
  S.TaggedStruct("Failed", { ...job, error: DesktopError }),
]);
export type JobEvent = typeof JobEvent.Type;

export const FootageItem = S.Struct({
  ...MediaAsset.fields,
  source: S.Literals(["Photos", "Disk"]),
});
export type FootageItem = typeof FootageItem.Type;
const urls = S.Record(S.String, S.String);
/** Player input. Paths are opaque keys, and Live Photo parts get separate playback IDs. */
const Preview = S.Struct({
  aspectRatio: Brief.fields.aspectRatio,
  cut: Cut,
  frameRate: FrameRate,
  height: S.Int,
  width: S.Int,
  media: S.Array(ResolvedMedia),
  mediaUrls: S.Struct({ assets: urls, generated: urls }),
});
const ids = S.Array(AssetId);
const version = S.Int.check(S.isGreaterThan(0));
const method = <const A extends ReadonlyArray<S.Constraint>, B extends S.Constraint>(
  args: A,
  value: B,
) => ({
  args: S.Tuple(args),
  reply: S.Union([
    S.TaggedStruct("Ok", { value }),
    S.TaggedStruct("Error", { error: DesktopError }),
  ]),
});

/** Subscribe before starting work. Every job ends with Completed, Cancelled or Failed.
 * Before first use explain that Codex and Antigravity keep generated pictures and
 * Antigravity keeps conversations. Only request Photos access after a user action.
 */
export const desktopMethods = {
  getTools: method([], Tools),
  photosAccess: method([], PhotosAccess),
  requestPhotosAccess: method([], PhotosAccess),
  listAlbums: method([], S.Array(Album)),
  listAssets: method([AlbumId], S.Array(FootageItem)),
  getAssets: method([ids], S.Array(FootageItem)),
  pickFilesFromDisk: method([], S.Struct({ assets: S.Array(FootageItem), unusableCount: S.Int })),
  listProjects: method([], S.Struct({ projects: S.Array(Project), damagedCount: S.Int })),
  getProject: method([ProjectId], Project),
  createProject: method([S.String, Brief, ids], Project),
  setFootage: method([ProjectId, ids], Project),
  getDescriptions: method([ids], S.Array(AssetDescription)),
  describe: method([ids, DescriptionQuality, S.Literals(["en", "pl"])], S.String),
  planCut: method([ProjectId], S.String),
  reviseCut: method([ProjectId, version, S.NonEmptyString], S.String),
  getPreview: method([ProjectId, version], Preview),
  getExportInfo: method(
    [ProjectId, version],
    S.Struct({ cloudItems: S.Int, usedItems: S.Int, truncatedVoiceIds: S.Array(ClipId) }),
  ),
  exportCut: method([ProjectId, version, S.NonEmptyArray(ExportFormat)], S.String),
  showInFinder: method([S.String], S.Void),
  cancelJob: method([S.String], S.Void),
};
type Methods = typeof desktopMethods;
export type DesktopApi = {
  readonly [K in keyof Methods]: (
    ...args: Methods[K]["args"]["Type"]
  ) => Promise<Methods[K]["reply"]["Type"]>;
} & { readonly onJobEvent: (listener: (event: JobEvent) => void) => () => void };

export const thumbnailUrl = (assetId: AssetId): string =>
  `magpie-media://thumbnail/${encodeURIComponent(assetId)}`;
