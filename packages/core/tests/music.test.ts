import { expect, it } from "vite-plus/test";
import { layMusic, musicSearchWords } from "../src/index.ts";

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

it("offers the telling words of a brief to search for", () => {
  expect(
    musicSearchWords({ description: "Warm, slow lo-fi guitar with a warm piano", tempoBpm: 80 }),
  ).toEqual(["warm", "slow", "lo-fi", "guitar", "piano", "80 bpm"]);
});
