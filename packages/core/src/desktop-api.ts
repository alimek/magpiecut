import {
  DescribingOptions,
  DescribingState,
  DescribedItem,
  FootageItem,
  LibraryCounts,
  LibraryEntry,
  LibraryHit,
  LibraryPage,
  LibraryQuery,
  LibrarySource,
  PhotosSource,
} from "./library.ts";
import { Thinking, Tool, ToolId, ToolRole, ToolChoice, Tools, ToolBlock } from "./tools.ts";
import {
  ModelServerError,
  ModelKeyAction,
  ApiKey,
  ModelName,
  ModelServer,
  ModelCheck,
  ServerStatus,
} from "./model.ts";
import { ChatEvent } from "./chat.ts";
import { CutEdit } from "./edit.ts";
import { Schema as S } from "effect";
import { Brief, ClipId, Cut, Project, ProjectId } from "./cut.ts";
import {
  Album,
  AlbumId,
  AssetDescription,
  AssetId,
  DescriptionQuality,
  FrameRate,
  ResolvedMedia,
} from "./media.ts";
import { NarrationUse, FilmUse } from "./voice-over.ts";
import { MusicSource } from "./music.ts";
import { Voice } from "./voice.ts";

const PhotosAccess = S.Literals(["granted", "limited", "denied", "notDetermined"]);
export type PhotosAccess = typeof PhotosAccess.Type;
const MicrophoneAccess = S.Literals(["granted", "denied", "notDetermined"]);
export type MicrophoneAccess = typeof MicrophoneAccess.Type;
/** What `MediaRecorder` has to make. macOS can't read its default, which is Opus. */
export const RECORDING_TYPE = "audio/mp4;codecs=mp4a.40.2";
/** Five minutes, the longest line, take about 7 MB. */
const RecordedBytes = S.Uint8Array.check(
  S.makeFilter((bytes) => bytes.byteLength > 0 && bytes.byteLength <= 32 * 1024 * 1024),
);
const ExportFormat = S.Literals(["mp4", "davinci", "finalcut"]);
export type ExportFormat = typeof ExportFormat.Type;
const installed = { installedVersion: S.String };
export const UpdateFailure = S.Literals([
  "Offline",
  "ReadOnly",
  "DamagedDownload",
  "NoRelease",
  "Unavailable",
]);
export type UpdateFailure = typeof UpdateFailure.Type;
export const UpdateState = S.Union([
  S.TaggedStruct("Idle", installed),
  S.TaggedStruct("Deferred", installed),
  S.TaggedStruct("Checking", installed),
  S.TaggedStruct("Current", installed),
  S.TaggedStruct("Downloading", {
    ...installed,
    version: S.String,
    percent: S.Int.check(S.isBetween({ minimum: 0, maximum: 100 })),
  }),
  S.TaggedStruct("Ready", { ...installed, version: S.String, notes: S.String }),
  S.TaggedStruct("Installing", installed),
  S.TaggedStruct("Failed", { ...installed, reason: UpdateFailure }),
]);
export type UpdateState = typeof UpdateState.Type;
const ToolGuide = S.Struct({ id: Tool, name: S.String, command: S.String, installUrl: S.String });

export const MusicError = S.Literals([
  "MusicSignedOut",
  "SoundMissing",
  "MusicKeyRefused",
  "MusicBilling",
  "MusicQuota",
  "MusicBlocked",
  "MusicOffline",
  "MusicTimeout",
  "MusicUnreadable",
]);
export type MusicError = typeof MusicError.Type;

export const DesktopError = S.Literals([
  "InvalidRequest",
  "InvalidEdit",
  "InvalidVideo",
  "MissingHandle",
  "VoiceMissing",
  "NothingSpoken",
  "VoiceLineRejected",
  "VoiceFileUnusable",
  "VoiceSourceFailed",
  "NoVoiceScript",
  "MusicUnusable",
  ...MusicError.literals,
  "Busy",
  "StorageFailed",
  "DamagedFile",
  "NewerFile",
  "MediaChanged",
  "ProjectMissing",
  "CutMissing",
  "ConsentRequired",
  "ToolMissing",
  "ToolFailed",
  "ToolTimedOut",
  ...ModelServerError.literals,
  "FootageNotDescribed",
  "NoPhotosAccess",
  "MediaGone",
  "NotOnThisMac",
  "DownloadFailed",
  "MediaUnreadable",
  "WriteFailed",
  "ExportFolderGone",
  "ExportFolderReadOnly",
  "HelperFailed",
  "HelperMissing",
  "BrowserFailed",
  "RenderFailed",
  "TimelineFailed",
  "Unexpected",
]);
export type DesktopError = typeof DesktopError.Type;
const job = {
  jobId: S.String,
  kind: S.Literals(["chat", "pictures", "export", "prepare", "voice", "music", "createMusic"]),
};
export type JobId = string;
export const JobEvent = S.Union([
  S.TaggedStruct("Progress", {
    ...job,
    stage: S.Literals([
      "drawing",
      "downloading",
      "recording",
      "music",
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
  S.TaggedStruct("Chat", { ...job, event: ChatEvent }),
  S.TaggedStruct("CutReady", {
    ...job,
    cut: Cut,
    changes: S.Array(S.String),
    /** The first saved version sets the frame rate. */
    frameRate: S.optionalKey(FrameRate),
    pictureSkipped: S.optionalKey(S.Struct({ tool: Tool, reason: ToolBlock })),
    voiceProblems: S.Array(
      S.Struct({
        _tag: S.Literals(["VoiceLineCutOff", "VoiceLineLeftOut"]),
        lineId: ClipId,
        missingFrames: S.Int,
      }),
    ),
  }),
  S.TaggedStruct("Exported", {
    ...job,
    folderId: S.String,
    folderPath: S.String,
    files: S.Array(S.String),
    narration: NarrationUse,
    use: FilmUse,
  }),
  S.TaggedStruct("Completed", job),
  S.TaggedStruct("Cancelled", job),
  S.TaggedStruct("Failed", {
    ...job,
    error: DesktopError,
    tool: S.optionalKey(Tool),
    lineId: S.optionalKey(ClipId),
    reason: S.optionalKey(
      S.Literals([
        "empty",
        "nothingSpoken",
        "unknown",
        "missing",
        "tooLong",
        "tooShort",
        "unreadable",
        "unsupportedType",
        "signedOut",
        "limitReached",
      ]),
    ),
    assetIds: S.optionalKey(S.Array(AssetId)),
    /** The files the person has to repair or leave out. */
    filenames: S.optionalKey(S.Array(S.String)),
  }),
]);
export type JobEvent = typeof JobEvent.Type;

const urls = S.Record(S.String, S.String);
/** Player input. Paths are opaque keys, and Live Photo parts get separate playback IDs. */
/** Footage of a film that was moved, deleted or changed. */
const LostFootage = S.Struct({ assetId: AssetId, filename: S.optionalKey(S.String) });
export type LostFootage = typeof LostFootage.Type;
export const Preview = S.Struct({
  /** Only in iCloud. */
  missingAssetIds: S.Array(AssetId),
  /** Their shots show an empty picture. */
  lost: S.Array(LostFootage),
  aspectRatio: Brief.fields.aspectRatio,
  cut: Cut,
  frameRate: FrameRate,
  height: S.Int,
  width: S.Int,
  media: S.Array(ResolvedMedia),
  /** `lost` is the picture for a shot that can't be played. */
  mediaUrls: S.Struct({ assets: urls, generated: urls, lost: S.String }),
});
export type Preview = typeof Preview.Type;

export const MenuAction = S.Union([
  S.Literals(["new-film", "settings", "export", "undo", "redo", "rename-film", "delete-film"]),
  S.Struct({ openFilm: ProjectId }),
]);
export type MenuAction = typeof MenuAction.Type;

export const ContextMenuItem = S.Struct({
  id: S.String,
  label: S.String,
  destructive: S.optionalKey(S.Boolean),
  disabled: S.optionalKey(S.Boolean),
});
export type ContextMenuItem = typeof ContextMenuItem.Type;

export const ConfirmOptions = S.Struct({
  title: S.String,
  message: S.String,
  confirmLabel: S.String,
  cancelLabel: S.String,
  destructive: S.optionalKey(S.Boolean),
});
export type ConfirmOptions = typeof ConfirmOptions.Type;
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

export const ExportOptions = S.Struct({
  downloadToken: S.optionalKey(S.String),
  formats: S.NonEmptyArray(ExportFormat),
  resolution: S.Literals(["1080p", "2160p"]),
  codec: S.Literals(["h264", "h265"]),
});
export type ExportOptions = typeof ExportOptions.Type;
export const ExportFolder = S.Struct({
  /** Text to show, such as "~/Movies/MagpieCut/Trip". The page can't choose a folder with it. */
  path: S.String,
  problem: S.optionalKey(S.Literals(["ExportFolderGone", "ExportFolderReadOnly"])),
});
export type ExportFolder = typeof ExportFolder.Type;
/** Subscribe before starting work. Every job ends with Completed, Cancelled or Failed.
 * Before first use explain that Codex and Antigravity keep generated pictures and
 * Antigravity keeps conversations. Only request Photos access after a user action.
 */
export const desktopMethods = {
  listSources: method([], S.Array(LibrarySource)),
  addPhotosSource: method([PhotosSource], S.Void),
  pickDiskSources: method([], S.Void),
  removeSource: method([S.String], S.Void),
  libraryCounts: method(
    [S.Struct({ sourceId: S.optionalKey(S.String), quality: S.optionalKey(DescriptionQuality) })],
    LibraryCounts,
  ),
  countMatches: method([LibraryQuery], S.Struct({ moments: S.Int, files: S.Int })),
  libraryVideo: method([AssetId], S.String),
  offerDownloads: method([DescriptionQuality], S.Struct({ token: S.String, count: S.Int })),
  acceptDownloads: method([S.String], S.Void),
  describeAgain: method([AssetId], S.Void),
  listLibrary: method([LibraryPage], S.Array(LibraryEntry)),
  search: method([LibraryQuery], S.Array(LibraryHit)),
  read: method([ids], S.Array(DescribedItem)),
  describingState: method([], DescribingState),
  pauseDescribing: method([], S.Void),
  resumeDescribing: method([DescribingOptions], S.Void),
  getModelServer: method([], S.NullOr(ServerStatus)),
  /** A new key crosses once, on Set. Only hasKey is returned. */
  configureModelServer: method([S.NullOr(ModelServer), ModelKeyAction], S.NullOr(ServerStatus)),
  listModels: method([], S.Array(ModelName)),
  cancelModelTest: method([], S.Void),
  checkModel: method([ModelName], ModelCheck),
  chooseModel: method(
    [S.Literals(["describe", "plan"]), Tool, S.NullOr(ModelName), S.NullOr(Thinking)],
    Tools,
  ),
  chooseTool: method([ToolRole, ToolChoice], Tools),
  editCut: method([ProjectId, version, CutEdit], Cut),
  prepareMedia: method([ProjectId, version], S.String),
  listVoices: method(
    [S.String],
    S.Struct({
      onlyBasic: S.Boolean,
      voices: S.Array(Voice),
    }),
  ),
  recordVoiceOver: method(
    [ProjectId, version, S.String, S.Array(S.Struct({ id: ClipId, text: S.String }))],
    S.String,
  ),
  /**
   * Gives a line the user's own recording, made with `RECORDING_TYPE`. A job like the voice-over.
   * The text is what the user has spoken, when it isn't the text of the line any more.
   */
  recordVoiceLine: method(
    [ProjectId, version, ClipId, RecordedBytes, S.NullOr(S.String)],
    S.String,
  ),
  /** Lets the user pick a file for a line. Null when they close the window. */
  importVoiceLine: method([ProjectId, version, ClipId, S.NullOr(S.String)], S.NullOr(S.String)),
  /** Changes what a line says and records nothing. A changed line loses its recording. */
  correctVoiceLine: method([ProjectId, version, ClipId, S.String], Cut),
  /** Takes the recording of a line away, so that a voice can speak it again. */
  removeRecording: method([ProjectId, version, ClipId], Cut),
  /** Never asks. macOS asks when the window starts recording for the first time. */
  microphoneAccess: method([], MicrophoneAccess),
  openMicrophoneSettings: method([], S.Void),
  hasSound: method([], S.Boolean),
  hasMusicKey: method([], S.Boolean),
  /** False means the key was saved but the model list could not confirm it. */
  saveMusicKey: method([ApiKey], S.Boolean),
  removeMusicKey: method([], S.Void),
  createMusic: method([ProjectId, version, MusicSource, S.NonEmptyString], S.String),
  pickMusic: method([ProjectId, version], S.NullOr(S.String)),
  removeMusic: method([ProjectId, version], Cut),
  getRecordingUrl: method([ProjectId, version, ClipId], S.String),
  getToolGuides: method([], S.Array(ToolGuide)),
  /** Opens a verified tool's official guide from the main process allow-list. */
  openToolGuide: method([S.Union([ToolId, S.Literal("lyria")])], S.Void),
  getUpdateState: method([], UpdateState),
  checkForUpdates: method([], UpdateState),
  /** Installs a ready update after the user clicked Restart and Install in the notice card. */
  installUpdate: method([], UpdateState),
  getTools: method([], Tools),
  photosAccess: method([], PhotosAccess),
  requestPhotosAccess: method([], PhotosAccess),
  openPhotosSettings: method([], S.Void),
  listAlbums: method([], S.Array(Album)),
  listAssets: method([AlbumId], S.Array(FootageItem)),
  getAssets: method([ids], S.Array(FootageItem)),
  listProjects: method(
    [],
    S.Struct({ projects: S.Array(Project), damagedCount: S.Int, newerCount: S.Int }),
  ),
  getProject: method([ProjectId], Project),
  createFilm: method(
    [S.NonEmptyString.check(S.isMaxLength(4000)), S.NullOr(S.NonEmptyString)],
    Project,
  ),
  renameFilm: method([ProjectId, S.NonEmptyString], Project),
  deleteFilm: method([ProjectId], S.Void),
  getDescriptions: method([ids], S.Array(AssetDescription)),
  chat: method(
    [ProjectId, S.NullOr(version), S.NonEmptyString.check(S.isMaxLength(4000)), Tool],
    S.String,
  ),
  makePicture: method(
    [
      ProjectId,
      version,
      Tool,
      S.NullOr(
        S.Struct({ shotId: ClipId, description: S.NonEmptyString.check(S.isMaxLength(1000)) }),
      ),
    ],
    S.String,
  ),
  getPreview: method([ProjectId, version], Preview),
  /**
   * How loud each music and voice file of a version is in every tenth of a second, from 0 to 100.
   * Keys are the paths in the cut. A file that can't be read is left out.
   */
  getSoundLevels: method([ProjectId, version], S.Record(S.String, S.Array(S.Int))),
  getExportInfo: method(
    [ProjectId, version],
    S.Struct({
      downloadToken: S.String,
      /** The resolution most of the film's footage has. */
      resolution: ExportOptions.fields.resolution,
      cloudItems: S.Int,
      usedItems: S.Int,
      truncatedVoiceIds: S.Array(ClipId),
      narration: NarrationUse,
      use: FilmUse,
    }),
  ),
  exportCut: method([ProjectId, version, ExportOptions], S.String),
  /** Where a film's exports go. */
  getExportFolder: method([ProjectId], ExportFolder),
  /** Opens the system's folder window. The choice holds for every later export. */
  chooseExportFolder: method([ProjectId], ExportFolder),
  showInFinder: method([S.String], S.Void),
  copyText: method([S.String], S.Void),
  cancelJob: method([S.String], S.Void),
  /** While true, closing the window or quitting first asks the page through `onCloseRequested`. */
  setUnsaved: method([S.Boolean], S.Void),
  /** True closes the window, or quits if the user was quitting. False keeps it open. */
  answerClose: method([S.Boolean], S.Void),
  getAppVersion: method([], S.String),
  setMenuState: method(
    [
      S.Struct({
        language: S.Literals(["en", "pl"]),
        canExport: S.Boolean,
        films: S.Array(S.Struct({ id: ProjectId, name: S.String })),
        activeFilm: S.NullOr(ProjectId),
        canChangeFilm: S.Boolean,
        textFocus: S.Boolean,
        canUndo: S.Boolean,
        canRedo: S.Boolean,
      }),
    ],
    S.Void,
  ),
  showContextMenu: method([S.Array(ContextMenuItem)], S.NullOr(S.String)),
  confirmAction: method([ConfirmOptions], S.Boolean),
};
type Methods = typeof desktopMethods;
export type DesktopApi = {
  readonly [K in keyof Methods]: (
    ...args: Methods[K]["args"]["Type"]
  ) => Promise<Methods[K]["reply"]["Type"]>;
} & {
  readonly onCloseRequested: (listener: () => void) => () => void;
  readonly onUpdateState: (listener: (event: UpdateState) => void) => () => void;
  /** Sources, progress or saved notes changed. Read the visible page again. */
  readonly onLibraryChanged: (listener: () => void) => () => void;
  readonly onToolsChanged: (listener: (tools: Tools) => void) => () => void;
  readonly onJobEvent: (listener: (event: JobEvent) => void) => () => void;
  readonly onMenuAction: (listener: (action: MenuAction) => void) => () => void;
};

export const thumbnailUrl = (assetId: AssetId): string =>
  `magpie-media://thumbnail/${encodeURIComponent(assetId)}`;
