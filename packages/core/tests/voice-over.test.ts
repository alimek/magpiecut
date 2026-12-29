import { expect, it } from "vite-plus/test";
import { Result } from "effect";
import {
  AssetId,
  ClipId,
  correctVoiceLines,
  CutId,
  findVoiceProblems,
  linesToRecord,
  narrationUse,
  filmUse,
  OWN_VOICE_ID,
  placeVoice,
  recordedFrames,
} from "../src/index.ts";
import type { Cut, UseTerms, VoiceLine } from "../src/index.ts";

const frameRate = { denominator: 1, numerator: 25 };
const newVersion = {
  createdAt: "later",
  frameRate,
  id: CutId.make("second"),
  instruction: "Record",
  version: 2,
};

/** A line planned at one second each, recorded with the given length. */
const line = (id: string, startFrame: number, durationMs?: number, text = id): VoiceLine => ({
  durationFrames: 25,
  id: ClipId.make(id),
  ...(durationMs !== undefined && {
    recording: { durationMs, path: `${id}.wav`, voiceId: "ola" },
  }),
  startFrame,
  text,
});

const cut: Cut = {
  createdAt: "now",
  graphics: [],
  id: CutId.make("first"),
  instruction: "",
  music: [],
  scenes: [],
  titles: [],
  version: 1,
  video: [
    {
      assetId: AssetId.make("sea"),
      durationFrames: 200,
      id: ClipId.make("shot"),
      label: "Sea",
      sourceInMs: 0,
      startFrame: 0,
    },
  ],
  voice: [],
};
const starts = ({ voice }: Cut) => voice.map(({ startFrame }) => startFrame);

it("covers a whole recording with frames, also at 29.97 frames per second", () => {
  expect(recordedFrames({ durationMs: 1000 }, frameRate)).toBe(25);
  expect(recordedFrames({ durationMs: 1001 }, frameRate)).toBe(26);
  expect(recordedFrames({ durationMs: 1001 }, { denominator: 1001, numerator: 30_000 })).toBe(30);
});

it("uses real lengths and delays a line until the one before it has ended", () => {
  const before = structuredClone(cut);
  const next = placeVoice(
    cut,
    [line("a", 0, 2000), line("b", 30, 1000), line("c", 100, 1000)],
    newVersion,
  );

  expect(next.voice).toMatchObject([
    { durationFrames: 50, startFrame: 0 },
    { durationFrames: 25, startFrame: 50 },
    { durationFrames: 25, startFrame: 100 },
  ]);
  expect(next).toMatchObject({ id: "second", version: 2 });
  expect(findVoiceProblems(next, frameRate)).toEqual([]);
  expect(cut).toEqual(before);
});

it("says which lines the end of the film cuts off or leaves out", () => {
  const next = placeVoice(
    cut,
    [line("a", 0, 7000), line("b", 100, 2000), line("c", 150, 1000)],
    newVersion,
  );

  expect(findVoiceProblems(next, frameRate)).toEqual([
    { _tag: "VoiceLineCutOff", lineId: "b", missingFrames: 25 },
    { _tag: "VoiceLineLeftOut", lineId: "c", missingFrames: 25 },
  ]);
  expect(next.voice.at(-1)).toMatchObject({ durationFrames: 25, startFrame: 175 });
  expect(next.voiceScript).toHaveLength(3);
});

it("moves delayed lines back once the line before them is shorter", () => {
  const crowded = placeVoice(cut, [line("a", 0, 8000), line("b", 50, 1000)], newVersion);
  expect(starts(crowded)).toEqual([0]);

  const [, second] = crowded.voiceScript ?? [];
  const shorter = placeVoice(
    crowded,
    [line("a", 0, 1000), ...(second ? [second] : [])],
    newVersion,
  );
  expect(starts(shorter)).toEqual([0, 50]);
});

it("keeps a title with the line it starts with", () => {
  const title = {
    durationFrames: 25,
    id: ClipId.make("title"),
    startFrame: 30,
    style: "subtitle",
    text: "b",
  } as const;
  const script = [line("a", 0, 2000), line("b", 30, 1000)];
  const next = placeVoice({ ...cut, titles: [title] }, script, newVersion);
  expect(next.titles[0]?.startFrame).toBe(50);

  const back = placeVoice(next, [line("a", 0, 1000), line("b", 30, 1000)], newVersion);
  expect(back.titles[0]?.startFrame).toBe(30);
});

it("records only the corrected line again, even when another says the same", () => {
  const script = [line("a", 0, 1000, "Look!"), line("b", 50, 1000, "Look!"), line("c", 100, 1000)];
  const corrected = Result.getOrThrow(
    correctVoiceLines(script, [
      { id: ClipId.make("b"), text: "Look at that!" },
      { id: ClipId.make("c"), text: "c" },
    ]),
  );

  expect(linesToRecord(corrected, "ola").map(({ id }) => id)).toEqual(["b"]);
  expect(corrected[0]).toBe(script[0]);
});

it("records everything again for another voice", () => {
  expect(linesToRecord([line("a", 0, 1000), line("b", 50)], "ewa")).toHaveLength(2);
});

const correct = (id: string, text: string) =>
  correctVoiceLines([line("a", 0)], [{ id: ClipId.make(id), text }]);

it("rejects a correction without text or for a line that isn't there", () => {
  expect(correct("a", " \n")).toMatchObject({ failure: { _tag: "EmptyVoiceLine" } });
  expect(correct("x", "Hi")).toMatchObject({ failure: { _tag: "UnknownVoiceLine" } });
});

/** The line `id`, spoken in a voice with these terms and placed in the film. */
const spoken = (id: string, startFrame: number, voiceId: string, use?: UseTerms): VoiceLine => ({
  ...line(id, startFrame),
  recording: { durationMs: 1000, path: `${id}.wav`, voiceId, ...(use && { use }) },
});
const film = (script: ReadonlyArray<VoiceLine>) => placeVoice(cut, script, newVersion);

it("keeps the lines the user has spoken when a voice records the rest", () => {
  const script = [spoken("mine", 0, OWN_VOICE_ID), spoken("old", 50, "ola"), line("new", 100)];
  expect(linesToRecord(script, "ewa").map(({ id }) => id)).toEqual(["old", "new"]);
});

it("allows a film only what its strictest line does", () => {
  const mine = spoken("mine", 0, OWN_VOICE_ID, { allows: "anything" });
  const cloud = spoken("cloud", 50, "cloud:1", { allows: "nonCommercial", credit: "Voice: Cloud" });
  expect(narrationUse(film([mine]))).toEqual({
    allows: "anything",
    credits: [],
    limitedLineIds: [],
  });
  expect(narrationUse(film([mine, cloud]))).toEqual({
    allows: "nonCommercial",
    credits: ["Voice: Cloud"],
    limitedLineIds: ["cloud"],
  });
  // A recording from before voices had terms.
  expect(narrationUse(film([mine, cloud, spoken("old", 100, "ola")]))).toMatchObject({
    allows: "private",
    limitedLineIds: ["cloud", "old"],
  });
});

it("doesn't count a line that the end of the film leaves out", () => {
  const script = [
    spoken("mine", 0, OWN_VOICE_ID, { allows: "anything" }),
    spoken("late", 200, "ola", { allows: "private" }),
  ];
  expect(narrationUse(film(script)).allows).toBe("anything");
});

it("reports picture credits alongside narration and treats old graphics as private", () => {
  const clip = {
    id: ClipId.make("bird"),
    label: "Bird",
    path: "bird.png",
    startFrame: 0,
    durationFrames: 25,
  };
  const recorded = placeVoice(cut, [line("a", 0, 1000)], newVersion);
  const credited = { ...clip, use: { allows: "nonCommercial" as const, credit: "Toy studio" } };
  expect(filmUse({ ...cut, graphics: [credited] })).toEqual({
    allows: "nonCommercial",
    credits: ["Toy studio"],
    limitedLineIds: [],
    limitedGraphicIds: ["bird"],
  });
  expect(filmUse({ ...recorded, graphics: [credited] })).toMatchObject({
    allows: "private",
    credits: ["Toy studio"],
    limitedLineIds: ["a"],
  });
  expect(filmUse({ ...cut, graphics: [clip] }).allows).toBe("private");
});
