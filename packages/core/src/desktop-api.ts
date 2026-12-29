import type { Brief, Cut, Project, ProjectId } from "./cut.ts";
import type { Album, AlbumId, AssetDescription, AssetId, MediaAsset } from "./media.ts";

export type PhotosAccess = "granted" | "limited" | "denied" | "notDetermined";
export type DescriptionQuality = "automatic" | "high";
export type ExportFormat = "mp4" | "davinci" | "finalcut";

export type JobId = string;
export type JobEvent =
  | {
      readonly _tag: "Progress";
      readonly done: number;
      readonly jobId: JobId;
      readonly total: number;
    }
  | { readonly _tag: "Described"; readonly description: AssetDescription; readonly jobId: JobId }
  | { readonly _tag: "CutReady"; readonly cut: Cut; readonly jobId: JobId }
  | { readonly _tag: "Exported"; readonly folder: string; readonly jobId: JobId }
  | { readonly _tag: "Failed"; readonly jobId: JobId; readonly message: string };

/**
 * Everything the window may ask of the desktop process. Long work returns a job ID at once and
 * reports back through `onJobEvent`.
 */
export type DesktopApi = {
  readonly cancelJob: (jobId: JobId) => Promise<void>;
  readonly createProject: (
    name: string,
    brief: Brief,
    assetIds: ReadonlyArray<AssetId>,
  ) => Promise<Project>;
  readonly describe: (
    assetIds: ReadonlyArray<AssetId>,
    quality: DescriptionQuality,
  ) => Promise<JobId>;
  readonly exportCut: (
    projectId: ProjectId,
    version: number,
    formats: ReadonlyArray<ExportFormat>,
  ) => Promise<JobId>;
  readonly getDescriptions: (
    assetIds: ReadonlyArray<AssetId>,
  ) => Promise<ReadonlyArray<AssetDescription>>;
  readonly listAlbums: () => Promise<ReadonlyArray<Album>>;
  readonly listAssets: (albumId: AlbumId) => Promise<ReadonlyArray<MediaAsset>>;
  readonly listProjects: () => Promise<ReadonlyArray<Project>>;
  /** Returns a function that stops listening. */
  readonly onJobEvent: (listener: (event: JobEvent) => void) => () => void;
  readonly pickFilesFromDisk: () => Promise<ReadonlyArray<MediaAsset>>;
  readonly planCut: (projectId: ProjectId) => Promise<JobId>;
  readonly requestPhotosAccess: () => Promise<PhotosAccess>;
  readonly reviseCut: (
    projectId: ProjectId,
    fromVersion: number,
    instruction: string,
  ) => Promise<JobId>;
  readonly showInFinder: (path: string) => Promise<void>;
};

/** Thumbnails are served by the desktop process, so the window never sees a file path. */
export const thumbnailUrl = (assetId: AssetId): string =>
  `magpie-media://thumbnail/${encodeURIComponent(assetId)}`;
