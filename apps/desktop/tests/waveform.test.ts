import { expect, it } from "vite-plus/test";
import { clipWaveform } from "../src/renderer/rules/waveform.ts";

it("draws only the part of a song that plays, and keeps its quiet start quiet", () => {
  const song = [...Array.from({ length: 10 }, () => 20), ...Array.from({ length: 20 }, () => 80)];

  expect(clipWaveform(song, 1)).toEqual(Array.from({ length: 10 }, () => 0.25));
});
