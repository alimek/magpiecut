import { Result } from "effect";
import { expect, it } from "vite-plus/test";
import { AssetId, ClipId, CutId, diffCuts, editCut, findCutProblems } from "../src/index.ts";
import type { Cut, CutEdit, EditContext, MediaAsset } from "../src/index.ts";

const movie = AssetId.make("movie");
const photo = AssetId.make("photo");
const asset: MediaAsset = {
  id: movie,
  kind: "video",
  availability: "local",
  filename: "movie.mov",
  height: 720,
  width: 1280,
  isFavorite: false,
  source: { _tag: "Disk", path: "movie.mov" },
};
const context: EditContext = {
  assets: new Map([
    [movie, { ...asset, durationMs: 2000 }],
    [photo, { ...asset, id: photo, kind: "photo" }],
  ]),
  frameRate: { numerator: 25, denominator: 1 },
  createdAt: "today",
  instruction: "edit",
  id: CutId.make("new"),
};
const first = ClipId.make("first");
const second = ClipId.make("second");
const scene = ClipId.make("scene");
const shot = {
  assetId: movie,
  id: first,
  startFrame: 0,
  durationFrames: 25,
  label: "shot",
  sourceInMs: 0,
};
const overlay = { startFrame: 30, durationFrames: 10 };
const cut: Cut = {
  id: CutId.make("original"),
  version: 1,
  createdAt: "yesterday",
  instruction: "make film",
  video: [
    shot,
    { ...shot, id: second, startFrame: 25 },
    { ...shot, id: ClipId.make("last"), startFrame: 50 },
  ],
  scenes: [
    { id: scene, startFrame: 0, durationFrames: 50, name: "A", note: "" },
    { id: ClipId.make("end"), startFrame: 50, durationFrames: 25, name: "B", note: "" },
  ],
  titles: [{ ...overlay, id: ClipId.make("title"), style: "opening", text: "Title" }],
  graphics: [{ ...overlay, id: ClipId.make("graphic"), path: "image.png", label: "graphic" }],
  voice: [{ ...overlay, id: ClipId.make("voice"), path: "voice.wav", text: "Voice" }],
  music: [
    {
      id: ClipId.make("music"),
      startFrame: 0,
      durationFrames: 75,
      title: "Music",
      gainDb: -5,
      path: "music.wav",
    },
  ],
};
function edit(operation: CutEdit) {
  const before = structuredClone(cut);
  const result = Result.getOrThrow(editCut(cut, operation, context));
  expect(cut).toEqual(before);
  expect(result).toMatchObject({
    version: 2,
    id: context.id,
    createdAt: "today",
    instruction: "edit",
  });
  expect(findCutProblems(result, context.assets, context.frameRate)).toEqual([]);
  return result;
}
it("trims and ripples following shots and their connections", () => {
  const next = edit({ _tag: "Trim", id: first, sourceInMs: 500, durationFrames: 10 });
  expect(next.video[0]?.sourceInMs).toBe(500);
  expect(next.titles[0]?.startFrame).toBe(15);
  expect(next.music[0]?.durationFrames).toBe(60);
  expect(next.scenes[1]?.startFrame).toBe(35);
});
it("moves connections with their host, leaving music and scene times in place", () => {
  const next = edit({ _tag: "Move", id: second, index: 0 });
  for (const track of [next.voice, next.graphics, next.titles]) {
    expect(track[0]?.startFrame).toBe(5);
  }
  expect(next.scenes).toEqual(cut.scenes);
  expect(next.music).toEqual(cut.music);
});
it("keeps scene boundaries on shot boundaries after moving unequal shots", () => {
  const shorter = edit({ _tag: "Trim", id: first, sourceInMs: 0, durationFrames: 10 });
  const moved = Result.getOrThrow(
    editCut(
      shorter,
      { _tag: "Move", id: first, index: 2 },
      { ...context, id: CutId.make("third") },
    ),
  );
  expect(moved.scenes.map((s) => [s.startFrame, s.durationFrames])).toEqual([
    [0, 50],
    [50, 10],
  ]);
});
it("removes orphaned connections", () => {
  expect(edit({ _tag: "Remove", id: second })).toMatchObject({
    voice: [],
    graphics: [],
    titles: [],
  });
});
it("replaces a source in place", () => {
  const next = edit({
    _tag: "Replace",
    id: first,
    source: { assetId: photo, sourceInMs: 0, label: "still" },
  });
  expect(next.video[0]).toEqual({ ...shot, assetId: photo, label: "still" });
});
it("inserts into the following scene without looping music", () => {
  const next = edit({ _tag: "Insert", index: 2, clip: { ...shot, id: ClipId.make("new") } });
  expect(next.scenes.map((s) => s.durationFrames)).toEqual([50, 50]);
  expect(next.music).toEqual(cut.music);
});
const resize = (durationFrames: number) => edit({ _tag: "ResizeScene", id: scene, durationFrames });
it("can remove whole shots from a scene or extend its last shot", () => {
  expect(resize(12).video.map((c) => c.durationFrames)).toEqual([12, 25]);
  expect(resize(70).video.map((c) => c.durationFrames)).toEqual([25, 45, 25]);
});
it("rejects invalid placements, duplicate IDs, missing shots, overruns and an empty film", () => {
  const invalid: Array<CutEdit> = [
    { _tag: "Trim", id: first, durationFrames: 1.5, sourceInMs: 0 },
    { _tag: "Trim", id: first, durationFrames: 25, sourceInMs: 1100 },
    { _tag: "Move", id: first, index: -1 },
    { _tag: "Insert", clip: shot, index: 0 },
    { _tag: "ResizeScene", id: scene, durationFrames: 76 },
    { _tag: "Remove", id: scene },
    { _tag: "Replace", id: first, source: { ...shot, assetId: AssetId.make("missing") } },
  ];
  for (const op of invalid) {
    expect(Result.isFailure(editCut(cut, op, context))).toBe(true);
  }
  expect(
    Result.isFailure(editCut({ ...cut, video: [shot] }, { _tag: "Remove", id: first }, context)),
  ).toBe(true);
});
it("distinguishes content edits from shifts, additions and removals by track and ID", () => {
  const next = edit({ _tag: "Remove", id: second });
  const difference = diffCuts(cut, {
    ...next,
    titles: [{ ...overlay, id: ClipId.make("added"), style: "subtitle", text: "New" }],
  });
  expect(difference.durationDeltaFrames).toBe(-25);
  expect(difference.changes).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ _tag: "Shifted", track: "video", after: next.video[1] }),
      expect.objectContaining({ _tag: "Changed", track: "scenes", before: cut.scenes[0] }),
      expect.objectContaining({ _tag: "Added", track: "titles" }),
      expect.objectContaining({ _tag: "Removed", track: "voice" }),
    ]),
  );
  expect(diffCuts(cut, structuredClone(cut)).changes).toEqual([]);
});
