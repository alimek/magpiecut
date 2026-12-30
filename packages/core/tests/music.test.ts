import { expect, it } from "vite-plus/test";
import { layMusic, musicSource, newestCut } from "../src/index.ts";

const frameRate = { denominator: 1, numerator: 25 };
const lay = (songSeconds: number, filmSeconds: number) =>
  layMusic(
    { durationMs: songSeconds * 1000, gainDb: -6, path: "music/song.mp3", title: "Song" },
    filmSeconds * 25,
    frameRate,
  ).map(({ durationFrames, startFrame }) => [startFrame / 25, durationFrames / 25]);

it("stops a longer song at the end of the film", () => {
  expect(lay(180, 60)).toEqual([[0, 60]]);
});

it("repeats a shorter song until the film ends", () => {
  expect(lay(25, 60)).toEqual([
    [0, 25],
    [25, 25],
    [50, 10],
  ]);
  expect(lay(30, 60)).toHaveLength(2);
});

it("opens without music rather than repeating a song for a few notes", () => {
  expect(lay(58, 60)).toEqual([[2, 58]]);
});

it("never plays past the end of the file", () => {
  const [clip] = layMusic({ durationMs: 10_039, gainDb: 0, path: "a", title: "a" }, 250, frameRate);
  expect(clip?.durationFrames).toBe(250);
});

it("places finished music on the latest edit even if the user branched from an older cut", () => {
  const started = { version: 2, parentVersion: 1 };
  const branch = { version: 3, parentVersion: 1 };
  expect(newestCut([branch, started])).toBe(branch);
  expect(newestCut([])).toBeUndefined();
});

it("prefers ChatGPT when both sources are available and honours an explicit choice", () => {
  expect(musicSource(true, true, null)).toBe("chatgpt");
  expect(musicSource(true, true, "google")).toBe("google");
  expect(musicSource(true, true, "chatgpt")).toBe("chatgpt");
  expect(musicSource(true, false, "google")).toBe("chatgpt");
  expect(musicSource(false, true, null)).toBe("google");
  expect(musicSource(false, false, "google")).toBeNull();
});
