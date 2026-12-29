import { expect, it } from "vite-plus/test";
import { frameTime, resolveConformDuration, retimedTime, sourceTime } from "../src/time.ts";

it.each([
  [24, 1, "1/24s"],
  [25, 1, "1/25s"],
  [30, 1, "1/30s"],
  [48, 1, "1/48s"],
  [50, 1, "1/50s"],
  [60, 1, "1/60s"],
  [24_000, 1001, "1001/24000s"],
  [30_000, 1001, "1001/30000s"],
  [48_000, 1001, "1001/48000s"],
  [60_000, 1001, "1001/60000s"],
] as const)("keeps %i/%i exact on both clocks", (numerator, denominator, unit) => {
  const rate = { numerator, denominator };
  expect(frameTime(1, rate)).toBe(unit);
  expect(frameTime(numerator * 100, rate)).toBe(`${denominator * 100}s`);
  expect(sourceTime(Math.round((1000 * denominator) / numerator), rate)).toBe(unit);
  expect(sourceTime(0, rate)).toBe("0s");
});
it("rounds in-points to the nearest source frame, ties forward", () => {
  const source = { numerator: 25, denominator: 1 };
  expect(sourceTime(1019, source)).toBe("1s");
  expect(sourceTime(1020, source)).toBe("26/25s");
});
it("anchors on the source clock and advances by film frames", () => {
  const source = { numerator: 24_000, denominator: 1001 };
  const film = { numerator: 30_000, denominator: 1001 };
  expect(sourceTime(42, source, 1, film)).toBe("3003/40000s");
});

it("undoes Resolve's frame-for-frame conform only for 23.976 footage in a 25 fps film", () => {
  const film = { numerator: 25, denominator: 1 };
  const source = { numerator: 24_000, denominator: 1001 };
  expect(resolveConformDuration(25_025, source, film)).toBe("960s");
  expect(resolveConformDuration(35, source, film)).toBe("192/143s");
  expect(resolveConformDuration(35, film, film)).toBeUndefined();
  expect(resolveConformDuration(35, source, source)).toBeUndefined();
  expect(
    resolveConformDuration(35, { numerator: 30_000, denominator: 1001 }, film),
  ).toBeUndefined();
});

it("takes handles and arbitrary constant speeds from the original in-point without rounding each frame", () => {
  const film = { numerator: 30, denominator: 1 };
  expect(retimedTime(1010, -6, film, 25)).toBe("24/25s");
  expect(retimedTime(1010, 30, film, 133)).toBe("117/50s");
  expect(retimedTime(1000, 25, { numerator: 25, denominator: 1 }, 50, true)).toBe("1481/1001s");
});
