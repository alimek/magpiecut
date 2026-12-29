/**
 * Pure rules for whole-frame timeline math, snapping, overlap clamping,
 * ruler tick generation, and timecode formatting.
 */

export interface FrameSpan {
  readonly id: string;
  readonly track: string;
  readonly start: number;
  readonly end: number;
}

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
 * Clamp a proposed move of a span on its track to whole frames within [minFrame, maxFrame]
 * and without overlapping sibling spans on the same track when allowOverlap is false.
 */
export function clampSpanMove(
  span: FrameSpan,
  deltaFrames: number,
  siblings: ReadonlyArray<FrameSpan>,
  options: {
    readonly minFrame: number;
    readonly maxFrame: number;
    readonly allowOverlap?: boolean;
  },
): { readonly start: number; readonly end: number } {
  const duration = Math.max(1, Math.round(span.end - span.start));
  const rawStart = Math.round(span.start + deltaFrames);
  let start = Math.max(options.minFrame, Math.min(options.maxFrame - duration, rawStart));
  let end = start + duration;

  if (!options.allowOverlap) {
    const others = siblings
      .filter((item) => item.id !== span.id && item.track === span.track)
      .toSorted((a, b) => a.start - b.start);

    if (deltaFrames > 0) {
      const blocker = others.find((other) => other.start >= span.end && end > other.start);
      if (blocker) {
        end = blocker.start;
        start = end - duration;
      }
    } else if (deltaFrames < 0) {
      const blocker = others.findLast((other) => other.end <= span.start && start < other.end);
      if (blocker) {
        start = blocker.end;
        end = start + duration;
      }
    }
  }

  return { start, end };
}

/**
 * Clamp trimming the start edge of a span in whole frames, respecting minDuration,
 * track bounds, and non-overlapping neighbors.
 */
export function clampSpanTrimStart(
  span: FrameSpan,
  proposedStart: number,
  siblings: ReadonlyArray<FrameSpan>,
  options: {
    readonly minFrame: number;
    readonly minDuration: number;
    readonly allowOverlap?: boolean;
  },
): number {
  let minAllowed = options.minFrame;
  if (!options.allowOverlap) {
    const previous = siblings
      .filter((item) => item.id !== span.id && item.track === span.track && item.end <= span.start)
      .toSorted((a, b) => b.end - a.end)[0];
    if (previous) {
      minAllowed = Math.max(minAllowed, previous.end);
    }
  }

  const maxAllowed = span.end - Math.max(1, Math.round(options.minDuration));
  return snapFrame(proposedStart, minAllowed, maxAllowed);
}

/**
 * Clamp trimming the end edge of a span in whole frames, respecting minDuration,
 * track bounds, and non-overlapping neighbors.
 */
export function clampSpanTrimEnd(
  span: FrameSpan,
  proposedEnd: number,
  siblings: ReadonlyArray<FrameSpan>,
  options: {
    readonly maxFrame: number;
    readonly minDuration: number;
    readonly allowOverlap?: boolean;
  },
): number {
  let maxAllowed = options.maxFrame;
  if (!options.allowOverlap) {
    const next = siblings
      .filter((item) => item.id !== span.id && item.track === span.track && item.start >= span.end)
      .toSorted((a, b) => a.start - b.start)[0];
    if (next) {
      maxAllowed = Math.min(maxAllowed, next.start);
    }
  }

  const minAllowed = span.start + Math.max(1, Math.round(options.minDuration));
  return snapFrame(proposedEnd, minAllowed, maxAllowed);
}

/**
 * Format a whole frame number as MM:SS or MM:SS:FF at the given fps.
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

  // Pick a clean major interval in seconds so major labels are at least ~72px apart.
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
