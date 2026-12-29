import type {
  Album,
  AlbumId,
  AssetDescription,
  AssetId,
  Brief,
  ClipId,
  Cut,
  CutEdit,
  FrameRate,
  MediaAsset,
  Project,
  ProjectId,
  ResolvedMedia,
} from "@magpiecut/core";

export type Language = "en" | "pl";
export type PhotosAccess = "granted" | "limited" | "denied" | "notDetermined";
export type DescriptionQuality = "automatic" | "high";
export type ExportFormat = "mp4" | "davinci" | "finalcut";
export type ExportResolution = "1080p" | "2160p";
export type ExportCodec = "h264" | "h265";
export type ToolId = "codex" | "claude" | "antigravity";
export type ToolRole = "describe" | "plan" | "pictures";

type ToolAssignment = { readonly tool: ToolId; readonly model: string } | null;

type InstalledTool = {
  readonly id: ToolId;
  readonly canAnswerAsJson: boolean;
  readonly canLookAtPictures: boolean;
  readonly canMakePictures: boolean;
};

export type Tools = {
  readonly installed: ReadonlyArray<InstalledTool>;
  readonly describe: ToolAssignment;
  readonly plan: ToolAssignment;
  readonly pictures: ToolId | null;
};

export type DesktopError =
  | "InvalidRequest"
  | "Busy"
  | "StorageFailed"
  | "DamagedFile"
  | "ProjectMissing"
  | "CutMissing"
  | "ToolMissing"
  | "ToolFailed"
  | "ToolTimedOut"
  | "FootageNotDescribed"
  | "CutNotPlanned"
  | "NoPhotosAccess"
  | "MediaGone"
  | "NotOnThisMac"
  | "DownloadFailed"
  | "MediaUnreadable"
  | "WriteFailed"
  | "HelperFailed"
  | "HelperMissing"
  | "BrowserFailed"
  | "RenderFailed"
  | "TimelineFailed"
  | "Unexpected";

export type Reply<T> =
  | { readonly _tag: "Ok"; readonly value: T }
  | { readonly _tag: "Error"; readonly error: DesktopError };

export type JobId = string;
export type JobKind = "describe" | "plan" | "revise" | "export" | "prepare" | "voice" | "music";
export type JobStage =
  | "describing"
  | "planning"
  | "copying"
  | "browser"
  | "preparing"
  | "rendering"
  | "encoding"
  | "muxing"
  | "timeline"
  | "recording";

export type VoiceProblem = {
  readonly clipId: ClipId;
  readonly kind: "truncated" | "overlapsNext";
  readonly overrunFrames: number;
};

export type JobEvent =
  | {
      readonly _tag: "Progress";
      readonly jobId: JobId;
      readonly kind: JobKind;
      readonly stage: JobStage;
      readonly done: number;
      readonly total: number;
    }
  | {
      readonly _tag: "Described";
      readonly jobId: JobId;
      readonly kind: JobKind;
      readonly description: AssetDescription;
    }
  | {
      readonly _tag: "CutReady";
      readonly jobId: JobId;
      readonly kind: JobKind;
      readonly cut: Cut;
      readonly changes: ReadonlyArray<string>;
      readonly voiceProblems?: ReadonlyArray<VoiceProblem>;
    }
  | {
      readonly _tag: "Exported";
      readonly jobId: JobId;
      readonly kind: JobKind;
      readonly folderId: string;
      readonly files: ReadonlyArray<string>;
    }
  | { readonly _tag: "Completed"; readonly jobId: JobId; readonly kind: JobKind }
  | { readonly _tag: "Cancelled"; readonly jobId: JobId; readonly kind: JobKind }
  | {
      readonly _tag: "Failed";
      readonly jobId: JobId;
      readonly kind: JobKind;
      readonly error: DesktopError;
    };

export type FootageItem = Omit<MediaAsset, "source"> & {
  readonly source: "Photos" | "Disk";
};

export type Preview = {
  readonly aspectRatio: Brief["aspectRatio"];
  readonly cut: Cut;
  readonly frameRate: FrameRate;
  readonly height: number;
  readonly width: number;
  readonly media: ReadonlyArray<ResolvedMedia>;
  readonly mediaUrls: {
    readonly assets: Readonly<Record<string, string>>;
    readonly generated: Readonly<Record<string, string>>;
  };
  readonly missingAssetIds?: ReadonlyArray<AssetId>;
};

export type ExportOptions = {
  readonly formats: ReadonlyArray<ExportFormat>;
  readonly resolution: ExportResolution;
  readonly codec: ExportCodec;
};

export type ExportInfo = {
  readonly cloudItems: number;
  readonly usedItems: number;
  readonly truncatedVoiceIds: ReadonlyArray<ClipId>;
};

export type VoiceOption = {
  readonly id: string;
  readonly name: string;
  readonly language: string;
  readonly quality: "basic" | "enhanced" | "premium";
  readonly provider: "macos" | "elevenlabs";
};

export type VoiceCorrection = {
  readonly clipId: ClipId;
  readonly text: string;
};

/**
 * Renderer-side DesktopApi matching PR #22 (feat/desktop-process) plus the
 * documented upcoming additions (editCut, prepareMedia, exportCut options,
 * chooseTool, listVoices, recordVoiceOver, pickMusic, voiceProblems).
 */
export interface RendererDesktopApi {
  readonly getTools: () => Promise<Reply<Tools>>;
  readonly chooseTool: (role: ToolRole, toolId: ToolId | null) => Promise<Reply<Tools>>;
  readonly photosAccess: () => Promise<Reply<PhotosAccess>>;
  readonly requestPhotosAccess: () => Promise<Reply<PhotosAccess>>;
  readonly listAlbums: () => Promise<Reply<ReadonlyArray<Album>>>;
  readonly listAssets: (albumId: AlbumId) => Promise<Reply<ReadonlyArray<FootageItem>>>;
  readonly getAssets: (
    assetIds: ReadonlyArray<AssetId>,
  ) => Promise<Reply<ReadonlyArray<FootageItem>>>;
  readonly pickFilesFromDisk: () => Promise<
    Reply<{ readonly assets: ReadonlyArray<FootageItem>; readonly unusableCount: number }>
  >;
  readonly listProjects: () => Promise<
    Reply<{ readonly projects: ReadonlyArray<Project>; readonly damagedCount: number }>
  >;
  readonly getProject: (projectId: ProjectId) => Promise<Reply<Project>>;
  readonly createProject: (
    name: string,
    brief: Brief,
    assetIds: ReadonlyArray<AssetId>,
  ) => Promise<Reply<Project>>;
  readonly setFootage: (
    projectId: ProjectId,
    assetIds: ReadonlyArray<AssetId>,
  ) => Promise<Reply<Project>>;
  readonly getDescriptions: (
    assetIds: ReadonlyArray<AssetId>,
  ) => Promise<Reply<ReadonlyArray<AssetDescription>>>;
  readonly describe: (
    assetIds: ReadonlyArray<AssetId>,
    quality: DescriptionQuality,
    language: Language,
  ) => Promise<Reply<JobId>>;
  readonly planCut: (projectId: ProjectId) => Promise<Reply<JobId>>;
  readonly reviseCut: (
    projectId: ProjectId,
    version: number,
    instruction: string,
  ) => Promise<Reply<JobId>>;
  readonly editCut: (
    projectId: ProjectId,
    fromVersion: number,
    edit: CutEdit,
  ) => Promise<Reply<Cut>>;
  readonly prepareMedia: (projectId: ProjectId, version: number) => Promise<Reply<JobId>>;
  readonly getPreview: (projectId: ProjectId, version: number) => Promise<Reply<Preview>>;
  readonly getExportInfo: (projectId: ProjectId, version: number) => Promise<Reply<ExportInfo>>;
  readonly exportCut: (
    projectId: ProjectId,
    version: number,
    options: ExportOptions,
  ) => Promise<Reply<JobId>>;
  readonly listVoices: (
    language: string,
  ) => Promise<Reply<{ readonly voices: ReadonlyArray<VoiceOption>; readonly onlyBasic: boolean }>>;
  readonly recordVoiceOver: (
    projectId: ProjectId,
    fromVersion: number,
    voiceId: string,
    corrections: ReadonlyArray<VoiceCorrection>,
  ) => Promise<Reply<JobId>>;
  readonly pickMusic: (projectId: ProjectId, fromVersion: number) => Promise<Reply<JobId | null>>;
  readonly showInFinder: (folderId: string) => Promise<Reply<void>>;
  readonly cancelJob: (jobId: JobId) => Promise<Reply<void>>;
  readonly onJobEvent: (listener: (event: JobEvent) => void) => () => void;
}

declare global {
  interface Window {
    magpie?: Partial<RendererDesktopApi> & { readonly platform?: string };
  }
}

export function isFullDesktopApi(candidate: Window["magpie"]): candidate is RendererDesktopApi {
  return (
    candidate !== undefined &&
    typeof candidate.listProjects === "function" &&
    typeof candidate.getTools === "function" &&
    typeof candidate.onJobEvent === "function"
  );
}
