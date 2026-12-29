import { expect, it } from "vite-plus/test";
import { filmFrameRate } from "../src/media.ts";

it.each([
  { film: 30, videos: [] },
  { film: 30, videos: [29.98, 30, 25] },
  { film: 30, videos: [59.94, 240, 24] },
  { film: 25, videos: [50, 25, 30] },
  { film: 24, videos: [23.976, 48] },
  { film: 25, videos: [2, 1, 25] },
  { film: 30, videos: [25, 30] },
])("plays $videos at $film frames per second", ({ film, videos }) => {
  expect(filmFrameRate(videos)).toEqual({ denominator: 1, numerator: film });
});
