import { expect, it } from "vite-plus/test";
import { AssetId, ClipId, exportSize, footageResolution } from "../src/index.ts";

const wide = { height: 1080, width: 1920 };
const tall = { height: 1920, width: 1080 };
const square = { height: 1080, width: 1080 };

type Shot = readonly [seconds: number, width: number, height: number, livePart?: "photo" | "video"];
const resolution = (film: typeof wide, ...shots: ReadonlyArray<Shot>) => {
  const assets = new Map(
    shots.map(([, width, height], index) => [AssetId.make(`${index}`), { height, width }]),
  );
  const video = shots.map(([seconds, , , livePart], index) => ({
    assetId: AssetId.make(`${index}`),
    durationFrames: seconds * 25,
    id: ClipId.make(`${index}`),
    label: "",
    sourceInMs: 0,
    startFrame: 0,
    ...(livePart && { livePart }),
  }));
  return footageResolution({ video }, assets, film);
};

it("exports in 4K when 4K footage is on screen for more than half of the film", () => {
  const long = [6, 3840, 2160] as const;
  const short = [4, 1920, 1080] as const;
  expect(resolution(wide, long, short)).toBe("2160p");
  expect(resolution(wide, [4, 3840, 2160], [6, 1920, 1080])).toBe("1080p");
  expect(resolution(wide, [5, 3840, 2160], [5, 1920, 1080])).toBe("1080p");
  // Time counts, not the number of shots.
  expect(resolution(wide, long, [1, 1920, 1080], [1, 1920, 1080], [1, 1920, 1080])).toBe("2160p");
});

it("treats footage filmed upright like footage filmed sideways", () => {
  expect(resolution(tall, [5, 2160, 3840])).toBe("2160p");
  expect(resolution(tall, [5, 3840, 2160])).toBe("2160p");
  expect(resolution(wide, [5, 2160, 3840])).toBe("2160p");
  expect(resolution(tall, [5, 1080, 1920])).toBe("1080p");
});

it("needs only enough picture for the film's own shape", () => {
  expect(exportSize(square, "2160p")).toEqual({ height: 2160, width: 2160 });
  expect(resolution(square, [5, 2880, 2160])).toBe("2160p");
  expect(resolution(wide, [5, 2880, 2160])).toBe("1080p");
  expect(resolution(square, [5, 3840, 1600])).toBe("1080p");
});

it("counts the moving part of a Live Photo as smaller than its photo", () => {
  expect(resolution(wide, [5, 4032, 3024, "photo"])).toBe("2160p");
  expect(resolution(wide, [5, 4032, 3024, "video"])).toBe("1080p");
});
