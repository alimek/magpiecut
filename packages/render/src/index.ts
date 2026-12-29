export {
  DEFAULT_DUCKING_CONFIG,
  computeCropLayout,
  computeCutDurationFrames,
  computeKenBurnsTransform,
  computeMusicDuckingFactor,
  computeMusicVolumeAtFrame,
  dbToLinearGain,
  frameRateToFps,
  isStillMedia,
  needsStillConversion,
  resolveVideoMomentAtFrame,
} from "./rules.ts";
export type { ActiveVideoMoment, CropLayout, DuckingConfig, KenBurnsTransform } from "./rules.ts";
export {
  InvalidCutError,
  MissingMediaError,
  RenderFailedError,
  StillConversionError,
  UnsafeMediaPathError,
} from "./types.ts";
export type {
  AspectRatio,
  CutPreviewHandle,
  FilmCompositionInput,
  HardwareAccelerationMode,
  MediaUrlMap,
  RenderCutRequest,
  RenderCutResult,
  RenderError,
  RenderProgress,
  RenderStage,
  VideoCodec,
} from "./types.ts";
export {
  FilmRenderer,
  FilmRendererLive,
  convertStillForWeb,
  makeFilmRenderer,
  renderCut,
  resolveGeneratedMediaPath,
} from "./render/index.ts";
export type { FilmRendererOptions, FilmRendererShape } from "./render/index.ts";

import { RenderInternals, ensureBrowser } from "@remotion/renderer";
import { Effect } from "effect";

export const ffprobePath = (binariesDirectory: string | null = null) =>
  RenderInternals.getExecutablePath({
    type: "ffprobe",
    indent: false,
    logLevel: "error",
    binariesDirectory,
  });

export const prepareBrowser = (report: (done: number, total: number) => void) =>
  Effect.tryPromise({
    try: async () => {
      const status = await ensureBrowser({
        logLevel: "error",
        onBrowserDownload: () => ({
          version: null,
          onProgress: ({ downloadedBytes, totalSizeInBytes }) =>
            report(downloadedBytes, totalSizeInBytes),
        }),
      });
      if (!("path" in status)) {
        throw new Error("Browser unavailable");
      }
      return status.path;
    },
    catch: () => "BrowserFailed" as const,
  });
