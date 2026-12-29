import type { FrameRate } from "@magpiecut/core";

// Keep both clocks exact until the final division, including the sum of an
// in-point on a source frame and an offset on a different sequence frame.
function seconds(n: bigint, d: bigint) {
  let a = n;
  let b = d;
  while (b !== 0n) {
    [a, b] = [b, a % b];
  }
  return d === a ? `${n / a}s` : `${n / a}/${d / a}s`;
}

export const frameTime = (frames: number, rate: FrameRate) =>
  seconds(BigInt(frames) * BigInt(rate.denominator), BigInt(rate.numerator));

export function sourceTime(ms: number, source: FrameRate, offset = 0, film = source) {
  const ticks = BigInt(source.numerator);
  const period = BigInt(source.denominator);
  const frame = (BigInt(ms) * ticks + 500n * period) / (1000n * period);
  const clock = BigInt(film.numerator);
  return seconds(
    frame * period * clock + BigInt(offset) * BigInt(film.denominator) * ticks,
    ticks * clock,
  );
}

// Speed changes start at the requested millisecond, including between film frames.
// Only elapsed time, never the trim, is multiplied by the playback speed.
export function retimedTime(
  ms: number,
  offset: number,
  film: FrameRate,
  speedPercent: number,
  conform = false,
) {
  const clock = BigInt(film.numerator) * (conform ? 25_025n : 1n);
  const elapsed = BigInt(offset) * BigInt(film.denominator) * (conform ? 24_000n : 1n);
  return seconds(BigInt(ms) * clock + elapsed * BigInt(speedPercent) * 10n, 1000n * clock);
}

// Resolve plays 23.976 footage frame-for-frame in a 25 fps sequence.
// Counter that automatic conform with a linear map on the sequence clock.
export function resolveConformDuration(frames: number, source: FrameRate, film: FrameRate) {
  if (
    source.numerator * 1001 !== 24_000 * source.denominator ||
    film.numerator !== 25 * film.denominator
  ) {
    return undefined;
  }
  return retimedTime(0, frames, film, 100, true);
}
