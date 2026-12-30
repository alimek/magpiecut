import { sourceSpanMs, msToFrames, colourValues, soundOf } from "@magpiecut/core";
import type {
  AssetId,
  Cut,
  FrameRate,
  MusicClip,
  ResolvedMedia,
  TitleClip,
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

export const frameRateToFps = ({ denominator, numerator }: FrameRate): number =>
  numerator / denominator;

const CONVERTIBLE_STILL_EXTENSIONS = new Set([
  ".arw",
  ".cr2",
  ".cr3",
  ".dng",
  ".heic",
  ".heif",
  ".hif",
  ".nef",
  ".orf",
  ".pef",
  ".raf",
  ".raw",
  ".rw2",
  ".sr2",
  ".srw",
  ".tif",
  ".tiff",
]);

/**
 * Returns true when a still image path uses a format Chromium cannot decode directly
 * (HEIC/HEIF, TIFF, camera RAW) and must be converted before preview or render.
 */
export const needsStillConversion = (filePath: string): boolean => {
  const dot = filePath.lastIndexOf(".");
  if (dot < 0) {
    return false;
  }
  return CONVERTIBLE_STILL_EXTENSIONS.has(filePath.slice(dot).toLowerCase());
};

export const isStillMedia = (media: Pick<ResolvedMedia, "durationMs">): boolean =>
  media.durationMs === undefined;

/**
 * The film ends with its last video clip, matching timeline export (`packages/fcpxml`).
 * Non-video tracks running past this frame are trimmed to the film end.
 */
export const computeCutDurationFrames = (cut: Pick<Cut, "video">): number => {
  let maxEnd = 0;
  for (const clip of cut.video) {
    const end = clip.startFrame + clip.durationFrames;
    if (end > maxEnd) {
      maxEnd = end;
    }
  }
  return maxEnd;
};

/** The first sound track the renderer can read. It calls the codecs it doesn't know "unknown". */
export function soundTrack(codecs: ReadonlyArray<string | undefined>): number | undefined {
  const track = codecs.findIndex((codec) => codec !== undefined && codec !== "unknown");
  return track === -1 ? undefined : track;
}

/** Keep the existing trim for normal clips. Retime from the exact source
 * millisecond so a fast camera can supply every slow-motion frame. */
export function trimFrames(clip: VideoClip, rate: FrameRate) {
  return clip.speedPercent
    ? (clip.sourceInMs * frameRateToFps(rate)) / 1000
    : msToFrames(clip.sourceInMs, rate);
}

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

      const rawSourceTimeMs = clip.sourceInMs + sourceSpanMs(clip, frameRate, clipFrame);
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
        trimBeforeFrames: trimFrames(clip, frameRate),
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

/** Keep at least half the clip at full strength, even when trimmed at the end of the film. */
export function titleMotion(
  { style, durationFrames }: Pick<TitleClip, "style" | "durationFrames">,
  frame: number,
  fps: number,
) {
  const fade = (seconds: number, elapsed: number) => {
    const frames = Math.min(Math.round(seconds * fps), Math.floor(durationFrames / 4));
    return frames === 0 ? 1 : smoothCosine(elapsed / frames);
  };
  const caption = style === "subtitle";
  const enter = fade(caption ? 0.25 : 0.8, frame);
  const exit = fade(caption ? 0.25 : 0.6, durationFrames - 1 - frame);
  return {
    opacity: enter * exit,
    scale: style === "opening" ? 1 + 0.04 * (1 - enter) : 1,
  };
}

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
 * When `filmDurationFrames` is provided, music is clamped to the film end and fades out there.
 */
export const computeMusicVolumeAtFrame = (
  clip: Pick<MusicClip, "startFrame" | "durationFrames" | "gainDb">,
  timelineFrame: number,
  voiceClips: ReadonlyArray<Pick<VoiceClip, "startFrame" | "durationFrames">>,
  frameRate: FrameRate,
  config: DuckingConfig = DEFAULT_DUCKING_CONFIG,
  filmDurationFrames?: number,
): number => {
  const effectiveEnd =
    filmDurationFrames === undefined
      ? clip.startFrame + clip.durationFrames
      : Math.min(clip.startFrame + clip.durationFrames, filmDurationFrames);
  const effectiveDuration = effectiveEnd - clip.startFrame;
  const clipFrame = timelineFrame - clip.startFrame;
  if (effectiveDuration <= 0 || clipFrame < 0 || clipFrame >= effectiveDuration) {
    return 0;
  }

  const baseGain = dbToLinearGain(clip.gainDb);
  const duckFactor = computeMusicDuckingFactor(timelineFrame, voiceClips, frameRate, config);

  const fps = frameRateToFps(frameRate);
  const maxFadeFrames = Math.max(1, Math.round(0.35 * fps));
  const fadeFrames = Math.min(maxFadeFrames, Math.floor(effectiveDuration / 4));

  let edgeFactor = 1;
  if (fadeFrames > 0) {
    if (clipFrame < fadeFrames) {
      edgeFactor = smoothCosine((clipFrame + 1) / (fadeFrames + 1));
    } else if (clipFrame >= effectiveDuration - fadeFrames) {
      const remaining = effectiveDuration - clipFrame;
      edgeFactor = smoothCosine(remaining / (fadeFrames + 1));
    }
  }

  return baseGain * duckFactor * edgeFactor;
};

export function shotFilter(clip: VideoClip) {
  if (!clip.colour) {
    return undefined;
  }
  const { brightness, contrast, saturation, warmth } = colourValues(clip.colour);
  const filters = [
    `brightness(${100 + brightness}%)`,
    `contrast(${100 + contrast}%)`,
    `saturate(${100 + saturation}%)`,
  ];
  if (warmth) {
    filters.push(`url(#temperature-${warmth})`);
  }
  return filters.join(" ");
}

const ramp = (frame: number, frames: number) =>
  frames ? Math.min(1, Math.max(0, frame / Math.max(1, frames - 1))) : 1;

/** A dissolve needs just one varying opacity, on the top picture. A dip covers
 * the switch at the cut with a solid colour. Both crossfade source audio. */
export function transitionAt(clip: VideoClip, frame: number) {
  const transition = clip.transitionIn;
  if (!transition) {
    return { opacity: 1, cover: 0 };
  }
  const before = Math.floor(transition.durationFrames / 2);
  if (transition.kind === "dissolve") {
    return { opacity: ramp(frame + before, transition.durationFrames), cover: 0 };
  }
  const entering = frame >= 0;
  return {
    opacity: entering ? 1 : 0,
    cover: entering
      ? 1 - ramp(frame, transition.durationFrames - before)
      : (frame + before) / before,
  };
}

export function shotGain(clip: VideoClip, frame: number, outgoing: VideoClip["transitionIn"]) {
  const { durationFrames } = clip;
  const sound = soundOf(clip);
  if (sound.muted) {
    return 0;
  }
  const incoming = clip.transitionIn?.durationFrames ?? 0;
  const tail = outgoing?.durationFrames ?? 0;
  const remaining = durationFrames - 1 - frame;
  return (
    dbToLinearGain(sound.gainDb) *
    ramp(frame + Math.floor(incoming / 2), incoming) *
    ramp(remaining + Math.ceil(tail / 2), tail) *
    ramp(frame, sound.fadeInFrames) *
    ramp(remaining, sound.fadeOutFrames)
  );
}
