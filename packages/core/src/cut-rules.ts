import { handles, playbackRate } from "./effects.ts";
import type { ClipId, Cut, VideoClip } from "./cut.ts";
import type { AssetId, FrameRate, MediaAsset } from "./media.ts";

export type CutProblem =
  | {
      readonly _tag: "MissingHandle";
      readonly id: ClipId;
      readonly side: "before" | "after";
      readonly missingMs: number;
    }
  | {
      readonly _tag: "TransitionsOverlap" | "SoundFadesOverlap";
      readonly excessFrames: number;
      readonly id: ClipId;
    }
  | {
      readonly _tag: "TransitionOnFirstShot" | "StillHasSound" | "StillHasSpeed";
      readonly id: ClipId;
    }
  | { readonly _tag: "EmptyFilm" }
  | { readonly _tag: "GapInVideo"; readonly atFrame: number }
  | { readonly _tag: "OverlappingVideo"; readonly atFrame: number }
  | { readonly _tag: "PastEndOfSource"; readonly assetId: AssetId; readonly overrunMs: number }
  | { readonly _tag: "UnknownAsset"; readonly assetId: AssetId };

export const framesToMs = (frames: number, { denominator, numerator }: FrameRate): number =>
  (frames * 1000 * denominator) / numerator;

export const msToFrames = (ms: number, { denominator, numerator }: FrameRate): number =>
  Math.round((ms * numerator) / (1000 * denominator));

export const sourceSpanMs = (
  clip: Pick<VideoClip, "durationFrames" | "speedPercent">,
  rate: FrameRate,
  frames = clip.durationFrames,
) => framesToMs(frames, rate) * playbackRate(clip);

/** The part of a moving source needed for playback, including both handles.
 * The actual length of a Live Photo movie may only be known at export. */
export function sourceRange(
  clip: VideoClip,
  next: VideoClip | undefined,
  rate: FrameRate,
  durationMs?: number,
) {
  const { before, after } = handles(clip, next);
  const { id, sourceInMs, durationFrames } = clip;
  const start = sourceInMs - sourceSpanMs(clip, rate, before);
  const stop = sourceInMs + sourceSpanMs(clip, rate, durationFrames + after);
  const problems: Array<CutProblem> = [];
  // Ignore floating point noise at a frame boundary.
  if (start < -0.000001) {
    problems.push({ _tag: "MissingHandle", id, side: "before", missingMs: Math.ceil(-start) });
  }
  if (durationMs !== undefined) {
    const overrunMs = sourceInMs + sourceSpanMs(clip, rate) - durationMs;
    // A nominal end may round up by less than one playback frame.
    if (overrunMs >= sourceSpanMs(clip, rate, 1)) {
      problems.push({
        _tag: "PastEndOfSource",
        assetId: clip.assetId,
        overrunMs: Math.round(overrunMs),
      });
    } else if (after && stop - durationMs > 0.000001) {
      problems.push({
        _tag: "MissingHandle",
        id,
        side: "after",
        missingMs: Math.ceil(stop - durationMs),
      });
    }
  }
  return { start, stop, problems };
}

/**
 * Photos never tells how long the moving part of a Live Photo is, so a cut can ask for more of it
 * than there is. Starts earlier and then plays slower until the shot and its handles fit.
 */
export function fitToSource(
  clip: VideoClip,
  next: VideoClip | undefined,
  rate: FrameRate,
  durationMs: number,
  slowestPercent: number,
): VideoClip {
  if (sourceRange(clip, next, rate, durationMs).problems.length === 0) {
    return clip;
  }
  const { before, after } = handles(clip, next);
  for (let speed = clip.speedPercent ?? 100; speed >= slowestPercent; speed -= 1) {
    const slower = { ...clip, speedPercent: speed };
    const earliest = Math.ceil(sourceSpanMs(slower, rate, before));
    const latest = Math.floor(durationMs - sourceSpanMs(slower, rate, clip.durationFrames + after));
    if (earliest <= latest) {
      const sourceInMs = Math.min(latest, Math.max(earliest, clip.sourceInMs));
      return speed === (clip.speedPercent ?? 100)
        ? { ...clip, sourceInMs }
        : { ...slower, sourceInMs };
    }
  }
  return clip;
}

/** A film ends with its last video clip, whatever the other tracks do. */
export const filmLengthFrames = ({ video }: Pick<Cut, "video">): number =>
  Math.max(0, ...video.map((clip) => clip.startFrame + clip.durationFrames));

/** What a new version needs besides the change itself. */
export type NewVersion = Pick<Cut, "createdAt" | "id" | "instruction" | "version"> & {
  readonly frameRate: FrameRate;
};

/**
 * Lists everything that would make a cut impossible to render. AI plans the cut, so nothing it
 * returns reaches the timeline before passing this check.
 */
export const findCutProblems = (
  cut: Pick<Cut, "video" | "fadeInFrames" | "fadeOutFrames">,
  assets: ReadonlyMap<AssetId, MediaAsset>,
  frameRate: FrameRate,
): ReadonlyArray<CutProblem> => {
  if (cut.video.length === 0) {
    return [{ _tag: "EmptyFilm" }];
  }

  const problems: Array<CutProblem> = [];
  const shots = cut.video.toSorted((a, b) => a.startFrame - b.startFrame);
  let expectedStart = 0;

  for (const [index, clip] of shots.entries()) {
    if (clip.startFrame > expectedStart) {
      problems.push({ _tag: "GapInVideo", atFrame: expectedStart });
    } else if (clip.startFrame < expectedStart) {
      problems.push({ _tag: "OverlappingVideo", atFrame: clip.startFrame });
    }
    expectedStart = Math.max(expectedStart, clip.startFrame + clip.durationFrames);

    const { id, sound, durationFrames } = clip;
    const next = shots[index + 1];
    const enter =
      index === 0
        ? (cut.fadeInFrames ?? 0)
        : Math.ceil((clip.transitionIn?.durationFrames ?? 0) / 2);
    const leave = next
      ? Math.floor((next.transitionIn?.durationFrames ?? 0) / 2)
      : (cut.fadeOutFrames ?? 0);
    if (index === 0 && clip.transitionIn) {
      problems.push({ _tag: "TransitionOnFirstShot", id });
    }
    if (enter + leave > durationFrames) {
      problems.push({
        _tag: "TransitionsOverlap",
        id,
        excessFrames: enter + leave - durationFrames,
      });
    }
    if (sound && sound.fadeInFrames + sound.fadeOutFrames > durationFrames) {
      problems.push({
        _tag: "SoundFadesOverlap",
        id,
        excessFrames: sound.fadeInFrames + sound.fadeOutFrames - durationFrames,
      });
    }
    const asset = assets.get(clip.assetId);
    if (!asset) {
      problems.push({ _tag: "UnknownAsset", assetId: clip.assetId });
      continue;
    }
    if (asset.kind === "photo" || clip.livePart === "photo") {
      if (clip.speedPercent !== undefined) {
        problems.push({ _tag: "StillHasSpeed", id });
      }
      if (sound) {
        problems.push({ _tag: "StillHasSound", id });
      }
      continue;
    }
    problems.push(...sourceRange(clip, next, frameRate, asset.durationMs).problems);
  }

  return problems;
};
