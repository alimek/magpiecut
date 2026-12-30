import type { Brief, Cut, FrameRate, ResolvedMedia } from "@magpiecut/core";
import { Data } from "effect";

export type AspectRatio = Brief["aspectRatio"];

/**
 * URLs for every media file referenced by a cut.
 * - `assets` maps `AssetId` to a playable URL.
 * - `generated` maps each generated clip's `path` (graphic, voice, music) to a playable URL.
 * - `lost` is a picture for a video that can't be played. Without it that video is an error, so an
 *   export never hides one.
 */
export type MediaUrlMap = {
  readonly assets: Readonly<Record<string, string>>;
  readonly generated: Readonly<Record<string, string>>;
  readonly lost?: string;
};

/** Pure serializable data passed into the film composition for both preview and MP4 render. */
export type FilmCompositionInput = {
  readonly aspectRatio: AspectRatio;
  readonly cut: Cut;
  readonly frameRate: FrameRate;
  readonly height: number;
  readonly media: ReadonlyArray<ResolvedMedia>;
  readonly mediaUrls: MediaUrlMap;
  /** Which of its sound tracks each video plays in an export. */
  readonly soundTracks?: Readonly<Record<string, number>>;
  readonly width: number;
};

export type RenderStage = "preparing" | "rendering" | "encoding" | "muxing";

export type RenderProgress = {
  readonly encodedFrames: number;
  readonly progress: number;
  readonly renderedFrames: number;
  readonly stage: RenderStage;
  readonly totalFrames: number;
};

export type HardwareAccelerationMode = "if-possible" | "disable" | "required";

export type VideoCodec = "h264" | "h265";

export type RenderCutRequest = {
  readonly aspectRatio: AspectRatio;
  readonly codec?: VideoCodec;
  readonly cut: Cut;
  readonly frameRate: FrameRate;
  readonly hardwareAcceleration?: HardwareAccelerationMode;
  readonly height: number;
  readonly media: ReadonlyArray<ResolvedMedia>;
  readonly onProgress?: (progress: RenderProgress) => void;
  readonly outputPath: string;
  readonly projectDir: string;
  readonly width: number;
};

export type RenderCutResult = {
  readonly durationFrames: number;
  readonly height: number;
  readonly outputPath: string;
  readonly width: number;
};

export class InvalidCutError extends Data.TaggedError("InvalidCutError")<{
  readonly reason: string;
}> {}

export class MissingMediaError extends Data.TaggedError("MissingMediaError")<{
  readonly key: string;
  readonly path: string;
}> {}

export class UnsafeMediaPathError extends Data.TaggedError("UnsafeMediaPathError")<{
  readonly path: string;
}> {}

export class StillConversionError extends Data.TaggedError("StillConversionError")<{
  readonly assetId: string;
  readonly cause?: unknown;
  readonly message: string;
  readonly path: string;
}> {}

export class RenderFailedError extends Data.TaggedError("RenderFailedError")<{
  /** The footage that could not be read, when the error is about one file. */
  readonly assetId?: string;
  readonly cause?: unknown;
  readonly message: string;
}> {}

export type RenderError =
  | InvalidCutError
  | MissingMediaError
  | StillConversionError
  | UnsafeMediaPathError
  | RenderFailedError;

/** Imperative controls exposed by the preview player without leaking Remotion types. */
export type CutPreviewHandle = {
  readonly getCurrentFrame: () => number;
  readonly isPlaying: () => boolean;
  readonly pause: () => void;
  readonly play: () => void;
  readonly seekTo: (frame: number) => void;
  readonly toggle: () => void;
};
