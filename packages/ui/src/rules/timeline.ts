/**
 * Pure rules used by Timeline for whole-frame snapping, pixel/frame conversion,
 * ruler tick spacing, zoom clamping, and timecode formatting.
 */

export interface RulerTick {
  readonly frame: number;
  readonly label: string | null;
  readonly minor: boolean;
}

/**
 * Snap a fractional frame value to the nearest whole frame within [min, max].
 */
export function snapFrame(value: number, min: number, max: number): number {
  const rounded = Math.round(value);
  return Math.max(min, Math.min(max, rounded));
}

/**
 * Convert a horizontal pixel offset to a whole frame index.
 */
export function pixelToFrame(
  px: number,
  pixelsPerFrame: number,
  minFrame: number,
  maxFrame: number,
): number {
  if (pixelsPerFrame <= 0) {
    return minFrame;
  }
  return snapFrame(px / pixelsPerFrame, minFrame, maxFrame);
}

/**
 * Convert a frame index to a pixel offset.
 */
export function frameToPixel(frame: number, pixelsPerFrame: number): number {
  return Math.max(0, frame) * Math.max(0, pixelsPerFrame);
}

/**
 * Format a whole frame number as M:SS or MM:SS:FF at the given fps.
 */
export function formatTimecode(frame: number, fps: number, includeFrames = false): string {
  const safeFps = Math.max(1, Math.round(fps));
  const clamped = Math.max(0, Math.round(frame));
  const totalSeconds = Math.floor(clamped / safeFps);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  const remainderFrames = clamped % safeFps;

  const base = `${minutes}:${String(seconds).padStart(2, "0")}`;
  if (!includeFrames) {
    return base;
  }
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}:${String(remainderFrames).padStart(2, "0")}`;
}

/**
 * Compute major and minor ruler ticks so labels never collide at any zoom level.
 */
export function computeRulerTicks(
  totalFrames: number,
  fps: number,
  pixelsPerFrame: number,
): ReadonlyArray<RulerTick> {
  const safeFps = Math.max(1, Math.round(fps));
  const pixelsPerSecond = safeFps * Math.max(0.05, pixelsPerFrame);

  const candidateSeconds = [1, 2, 5, 10, 15, 30, 60];
  const majorSeconds =
    candidateSeconds.find((seconds) => seconds * pixelsPerSecond >= 72) ??
    candidateSeconds.at(-1) ??
    10;
  const minorSeconds = majorSeconds >= 10 ? majorSeconds / 2 : majorSeconds;

  const majorStepFrames = majorSeconds * safeFps;
  const minorStepFrames = Math.max(1, Math.round(minorSeconds * safeFps));

  const ticks: Array<RulerTick> = [];
  for (let frame = 0; frame <= totalFrames; frame += minorStepFrames) {
    const isMajor = frame % majorStepFrames === 0;
    ticks.push({
      frame,
      label: isMajor ? formatTimecode(frame, safeFps, false) : null,
      minor: !isMajor,
    });
  }
  return ticks;
}

/**
 * Clamp zoom factor (pixels per frame) within usable timeline bounds.
 */
export function clampZoom(
  pixelsPerFrame: number,
  minPixelsPerFrame = 0.2,
  maxPixelsPerFrame = 12,
): number {
  return Math.max(minPixelsPerFrame, Math.min(maxPixelsPerFrame, pixelsPerFrame));
}

interface PlacedClip {
  readonly id: string;
  readonly start: number;
  readonly end: number;
}

/**
 * The clips of one track worth drawing: those between two frames and the ones in use. The nearest
 * clip on each side stays too, or Tab could not reach what is out of view.
 */
export function clipsToDraw<Clip extends PlacedClip>(
  clips: ReadonlyArray<Clip>,
  firstFrame: number,
  lastFrame: number,
  idsInUse: ReadonlyArray<string | null | undefined>,
): ReadonlyArray<Clip> {
  let previous: Clip | undefined;
  let next: Clip | undefined;
  for (const clip of clips) {
    if (clip.end <= firstFrame && (!previous || clip.start > previous.start)) {
      previous = clip;
    } else if (clip.start >= lastFrame && (!next || clip.start < next.start)) {
      next = clip;
    }
  }
  return clips.filter(
    (clip) =>
      (clip.end > firstFrame && clip.start < lastFrame) ||
      clip === previous ||
      clip === next ||
      idsInUse.includes(clip.id),
  );
}
