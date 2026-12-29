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
