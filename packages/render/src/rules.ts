import { framesToMs, msToFrames } from "@magpiecut/core";
import type {
  AssetId,
  Cut,
  FrameRate,
  MusicClip,
  ResolvedMedia,
  VideoClip,
  VoiceClip,
} from "@magpiecut/core";

export type DuckingConfig = {
  /** Ramp duration before a voice clip starts, in seconds. */
  readonly attackSeconds: number;
  /** Attenuation applied to music while voice is active, in decibels (negative). */
  readonly duckGainDb: number;
  /** Ramp duration after a voice clip ends, in seconds. */
  readonly releaseSeconds: number;
};

export const DEFAULT_DUCKING_CONFIG: DuckingConfig = {
  attackSeconds: 0.25,
  duckGainDb: -14,
  releaseSeconds: 0.6,
};

export type ActiveVideoMoment = {
  readonly clip: VideoClip;
  readonly clipFrame: number;
  readonly kind: "still" | "video";
  readonly media: ResolvedMedia;
  readonly sourceTimeMs: number;
  readonly trimBeforeFrames: number;
};

export type CropLayout = {
  readonly cropAxis: "none" | "horizontal" | "vertical";
  readonly objectPositionX: number;
  readonly objectPositionY: number;
  readonly visibleFraction: number;
};

export type KenBurnsTransform = {
  readonly scale: number;
  readonly translateXPercent: number;
  readonly translateYPercent: number;
};

export const frameRateToFps = ({ denominator, numerator }: FrameRate): number =>
  numerator / denominator;

export const isStillMedia = (media: Pick<ResolvedMedia, "durationMs">): boolean =>
  media.durationMs === undefined;

export const computeCutDurationFrames = (
  cut: Pick<Cut, "video" | "titles" | "graphics" | "voice" | "music">,
): number => {
  let maxEnd = 0;
  for (const track of [cut.video, cut.titles, cut.graphics, cut.voice, cut.music]) {
    for (const clip of track) {
      const end = clip.startFrame + clip.durationFrames;
      if (end > maxEnd) {
        maxEnd = end;
      }
    }
  }
  return maxEnd;
};

/**
 * Resolves which video clip and exact source timestamp are on screen at `frame`.
 * Used by tests and by the composition so preview and rendered MP4 agree on every frame.
 */
export const resolveVideoMomentAtFrame = (
  cut: Pick<Cut, "video">,
  mediaById: ReadonlyMap<AssetId, ResolvedMedia>,
  frameRate: FrameRate,
  frame: number,
): ActiveVideoMoment | undefined => {
  if (frame < 0) {
    return undefined;
  }

  for (const clip of cut.video) {
    if (frame >= clip.startFrame && frame < clip.startFrame + clip.durationFrames) {
      const media = mediaById.get(clip.assetId);
      if (!media) {
        return undefined;
      }

      const clipFrame = frame - clip.startFrame;
      if (isStillMedia(media)) {
        return {
          clip,
          clipFrame,
          kind: "still",
          media,
          sourceTimeMs: 0,
          trimBeforeFrames: 0,
        };
      }

      const rawSourceTimeMs = clip.sourceInMs + framesToMs(clipFrame, frameRate);
      const sourceTimeMs =
        media.durationMs === undefined
          ? rawSourceTimeMs
          : Math.min(rawSourceTimeMs, media.durationMs);

      return {
        clip,
        clipFrame,
        kind: "video",
        media,
        sourceTimeMs,
        trimBeforeFrames: msToFrames(clip.sourceInMs, frameRate),
      };
    }
  }

  return undefined;
};

export const dbToLinearGain = (db: number): number => {
  if (!Number.isFinite(db)) {
    return 0;
  }
  return 10 ** (db / 20);
};

const smoothCosine = (t: number): number => {
  const clamped = Math.max(0, Math.min(1, t));
  return 0.5 - 0.5 * Math.cos(Math.PI * clamped);
};

/**
 * Returns the ducking multiplier in `[duckLinear, 1]` at `timelineFrame`.
 * Smoothly ramps down ahead of each voice clip and smoothly recovers afterward.
 * When voice clips sit close together, taking the minimum prevents volume pumping.
 */
export const computeMusicDuckingFactor = (
  timelineFrame: number,
  voiceClips: ReadonlyArray<Pick<VoiceClip, "startFrame" | "durationFrames">>,
  frameRate: FrameRate,
  config: DuckingConfig = DEFAULT_DUCKING_CONFIG,
): number => {
  if (voiceClips.length === 0) {
    return 1;
  }

  const fps = frameRateToFps(frameRate);
  const duckLinear = Math.min(1, dbToLinearGain(config.duckGainDb));
  const attackFrames = Math.max(1, Math.round(config.attackSeconds * fps));
  const releaseFrames = Math.max(1, Math.round(config.releaseSeconds * fps));

  let factor = 1;

  for (const voice of voiceClips) {
    const voiceStart = voice.startFrame;
    const voiceEnd = voice.startFrame + voice.durationFrames;
    const attackStart = voiceStart - attackFrames;
    const releaseEnd = voiceEnd + releaseFrames;

    let clipFactor = 1;
    if (timelineFrame >= voiceStart && timelineFrame < voiceEnd) {
      clipFactor = duckLinear;
    } else if (timelineFrame >= attackStart && timelineFrame < voiceStart) {
      const progress = (timelineFrame - attackStart) / attackFrames;
      clipFactor = 1 - (1 - duckLinear) * smoothCosine(progress);
    } else if (timelineFrame >= voiceEnd && timelineFrame < releaseEnd) {
      const progress = (timelineFrame - voiceEnd) / releaseFrames;
      clipFactor = duckLinear + (1 - duckLinear) * smoothCosine(progress);
    }

    if (clipFactor < factor) {
      factor = clipFactor;
    }
  }

  return factor;
};

/**
 * Computes the final linear volume for a `MusicClip` at `timelineFrame`,
 * combining the clip's `gainDb`, smooth voice ducking, and subtle clip-edge fades.
 */
export const computeMusicVolumeAtFrame = (
  clip: Pick<MusicClip, "startFrame" | "durationFrames" | "gainDb">,
  timelineFrame: number,
  voiceClips: ReadonlyArray<Pick<VoiceClip, "startFrame" | "durationFrames">>,
  frameRate: FrameRate,
  config: DuckingConfig = DEFAULT_DUCKING_CONFIG,
): number => {
  const clipFrame = timelineFrame - clip.startFrame;
  if (clipFrame < 0 || clipFrame >= clip.durationFrames) {
    return 0;
  }

  const baseGain = dbToLinearGain(clip.gainDb);
  const duckFactor = computeMusicDuckingFactor(timelineFrame, voiceClips, frameRate, config);

  const fps = frameRateToFps(frameRate);
  const maxFadeFrames = Math.max(1, Math.round(0.35 * fps));
  const fadeFrames = Math.min(maxFadeFrames, Math.floor(clip.durationFrames / 4));

  let edgeFactor = 1;
  if (fadeFrames > 0) {
    if (clipFrame < fadeFrames) {
      edgeFactor = smoothCosine((clipFrame + 1) / (fadeFrames + 1));
    } else if (clipFrame >= clip.durationFrames - fadeFrames) {
      const remaining = clip.durationFrames - clipFrame;
      edgeFactor = smoothCosine(remaining / (fadeFrames + 1));
    }
  }

  return baseGain * duckFactor * edgeFactor;
};

/**
 * Computes a considered cover crop for placing a source into a 16:9, 9:16, or 1:1 canvas.
 * When cropping vertically (e.g. a portrait clip in 16:9 or 1:1), biases the focal point
 * toward the upper third so faces and heads are not cropped off.
 */
export const computeCropLayout = (
  sourceWidth: number,
  sourceHeight: number,
  targetWidth: number,
  targetHeight: number,
): CropLayout => {
  if (sourceWidth <= 0 || sourceHeight <= 0 || targetWidth <= 0 || targetHeight <= 0) {
    return {
      cropAxis: "none",
      objectPositionX: 0.5,
      objectPositionY: 0.5,
      visibleFraction: 1,
    };
  }

  const sourceAspect = sourceWidth / sourceHeight;
  const targetAspect = targetWidth / targetHeight;
  const aspectTolerance = 0.01;

  if (Math.abs(sourceAspect - targetAspect) / targetAspect <= aspectTolerance) {
    return {
      cropAxis: "none",
      objectPositionX: 0.5,
      objectPositionY: 0.5,
      visibleFraction: 1,
    };
  }

  if (sourceAspect < targetAspect) {
    // Source is taller than target: vertical crop. Bias toward upper third (0.35) proportionally.
    const visibleFraction = sourceAspect / targetAspect;
    const cropIntensity = Math.min(1, (1 - visibleFraction) / 0.45);
    const objectPositionY = 0.5 - 0.15 * cropIntensity;
    return {
      cropAxis: "vertical",
      objectPositionX: 0.5,
      objectPositionY,
      visibleFraction,
    };
  }

  // Source is wider than target: horizontal crop, centered.
  const visibleFraction = targetAspect / sourceAspect;
  return {
    cropAxis: "horizontal",
    objectPositionX: 0.5,
    objectPositionY: 0.5,
    visibleFraction,
  };
};

const hashString = (input: string): number => {
  let hash = 2_166_136_261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16_777_619);
  }
  return hash >>> 0;
};

/**
 * Deterministic, tasteful Ken Burns motion for still photos.
 * Scale stays >= 1.03 at all frames and pan stays strictly inside the overscan margin,
 * so black edges never appear.
 */
export const computeKenBurnsTransform = (
  clipId: string,
  clipFrame: number,
  durationFrames: number,
): KenBurnsTransform => {
  const hash = hashString(clipId);
  const progress =
    durationFrames <= 1 ? 0 : Math.max(0, Math.min(1, clipFrame / (durationFrames - 1)));
  const eased = smoothCosine(progress);

  const zoomIn = (hash & 1) === 0;
  const panDirection = (hash & 2) === 0 ? 1 : -1;

  const minScale = 1.03;
  const maxScale = 1.1;
  const scale = zoomIn
    ? minScale + (maxScale - minScale) * eased
    : maxScale - (maxScale - minScale) * eased;

  // Maximum safe pan in percent of element size is ((minScale - 1) / 2) * 100 = 1.5%.
  // Stay conservatively within 1.2% so edges never show even at minScale.
  const maxPanPercent = 1.2;
  const translateXPercent = panDirection * (-maxPanPercent + 2 * maxPanPercent * eased);
  const translateYPercent = -0.35 + 0.7 * eased;

  return {
    scale,
    translateXPercent,
    translateYPercent,
  };
};
