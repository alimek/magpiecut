import { Result } from "effect";
import { expect, it } from "vite-plus/test";
import {
  AssetId,
  ClipId,
  CutId,
  parentOf,
  validHistory,
  diffCuts,
  editCut,
  findCutProblems,
} from "../src/index.ts";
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
it("never guesses a parent for older files, and follows branches across version numbers", () => {
  const older = { ...cut, version: 2, id: CutId.make("old") };
  const branch = { ...cut, version: 3, parentVersion: 1, id: CutId.make("branch") };
  const history = [cut, older, branch];
  expect(validHistory(history)).toBe(true);
  expect(parentOf(history, older)).toBeUndefined();
  expect(parentOf(history, branch)).toBe(cut);
  expect(validHistory([older, branch])).toBe(false);
  expect(validHistory([cut, { ...branch, parentVersion: 3 }])).toBe(false);
  expect(validHistory([{ ...cut, parentVersion: 3 }, branch])).toBe(false);
});

function edit(operation: CutEdit) {
  const before = structuredClone(cut);
  const result = Result.getOrThrow(editCut(cut, operation, context));
  expect(cut).toEqual(before);
  expect(result).toMatchObject({
    version: 2,
    parentVersion: 1,
    id: context.id,
    createdAt: "today",
    instruction: "edit",
  });
  expect(findCutProblems(result, context.assets, context.frameRate)).toEqual([]);
  return result;
}
it("holds the same still when its left edge is trimmed", () => {
  const still = { ...cut, video: [{ ...shot, assetId: photo }] };
  const next = Result.getOrThrow(
    editCut(still, { _tag: "Trim", id: first, sourceInMs: 400, durationFrames: 15 }, context),
  );
  expect(next.video[0]).toMatchObject({ sourceInMs: 0, durationFrames: 15 });
});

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
it("inserts the last shot first without gaps and carries the displaced shots’ connections", () => {
  const last = ClipId.make("last");
  const source = {
    ...cut,
    video: [...cut.video.slice(0, 2), { ...shot, id: last, startFrame: 50, durationFrames: 15 }],
    voiceScript: [{ id: ClipId.make("script"), text: "Last", startFrame: 52, durationFrames: 8 }],
    music: cut.music.map((track) => ({ ...track, durationFrames: 65 })),
    scenes: [],
  };
  const moved = Result.getOrThrow(editCut(source, { _tag: "Move", id: last, index: 0 }, context));
  expect(moved.video.map((clip) => [clip.id, clip.startFrame, clip.durationFrames])).toEqual([
    [last, 0, 15],
    [first, 15, 25],
    [second, 40, 25],
  ]);
  expect(moved.voiceScript?.[0]?.startFrame).toBe(2);
  for (const track of [moved.voice, moved.graphics, moved.titles]) {
    expect(track[0]?.startFrame).toBe(45);
  }
  expect(moved.music).toEqual(source.music);
});
it("moves lines that are not spoken yet like recorded ones", () => {
  const line = { ...overlay, id: ClipId.make("line"), text: "Voice" };
  const next = Result.getOrThrow(
    editCut(
      { ...cut, voiceScript: [line] },
      { _tag: "Trim", id: first, sourceInMs: 0, durationFrames: 10 },
      context,
    ),
  );
  expect(next.voiceScript).toEqual([{ ...line, startFrame: 15 }]);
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

const line = (startFrame: number, durationFrames: number) => ({
  id: ClipId.make(`line-${startFrame}`),
  path: "line.wav",
  text: "A sentence.",
  startFrame,
  durationFrames,
});
const caption = (startFrame: number) => ({
  id: ClipId.make(`caption-${startFrame}`),
  style: "subtitle" as const,
  text: "Caption",
  startFrame,
  durationFrames: 10,
});

it("queues narration after a trim, moving matching titles but leaving graphics alone", () => {
  const next = Result.getOrThrow(
    editCut(
      { ...cut, voice: [line(0, 22), line(30, 10)] },
      { _tag: "Trim", id: first, sourceInMs: 0, durationFrames: 10 },
      context,
    ),
  );
  expect(next.voice.map((v) => v.startFrame)).toEqual([0, 22]);
  expect(next.titles[0]?.startFrame).toBe(22);
  expect(next.graphics[0]?.startFrame).toBe(15);
});
it("resolves existing overlaps in time order and propagates delays through the queue", () => {
  const next = Result.getOrThrow(
    editCut(
      {
        ...cut,
        voice: [line(20, 5), line(5, 15), line(10, 8)],
        titles: [caption(10), caption(20), caption(21)],
      },
      { _tag: "Move", id: first, index: 0 },
      context,
    ),
  );
  expect(next.voice.map((v) => v.startFrame)).toEqual([5, 20, 28]);
  expect(next.titles.map((t) => [t.id, t.startFrame])).toEqual([
    ["caption-10", 20],
    ["caption-21", 21],
    ["caption-20", 28],
  ]);
});
it("cuts a delayed line short at film end and drops a line and title with no time left", () => {
  const next = Result.getOrThrow(
    editCut(
      {
        ...cut,
        voice: [line(0, 46), line(50, 10), line(60, 5)],
        titles: [caption(50), caption(60)],
      },
      { _tag: "Remove", id: second },
      context,
    ),
  );
  expect(next.voice).toEqual([line(0, 46), { ...line(50, 10), startFrame: 46, durationFrames: 4 }]);
  expect(next.titles).toEqual([{ ...caption(50), startFrame: 46, durationFrames: 4 }]);
});
it("keeps input order for simultaneous lines and pairs their titles with the first", () => {
  const next = Result.getOrThrow(
    editCut(
      {
        ...cut,
        voice: [line(0, 15), line(10, 6), { ...line(10, 9), id: ClipId.make("other") }],
        titles: [caption(10)],
      },
      { _tag: "Move", id: first, index: 0 },
      context,
    ),
  );
  expect(next.voice.map((v) => [v.id, v.startFrame])).toEqual([
    ["line-0", 0],
    ["line-10", 15],
    ["other", 21],
  ]);
  expect(next.titles[0]?.startFrame).toBe(15);
});

it("retimes the same action, moving anchors with it without stretching narration or music", () => {
  const song = cut.music.map((item) => ({ ...item, sourceDurationMs: 5000 }));
  const next = Result.getOrThrow(
    editCut({ ...cut, music: song }, { _tag: "SetSpeed", id: second, speedPercent: 50 }, context),
  );
  expect(next.video.map((clip) => [clip.startFrame, clip.durationFrames])).toEqual([
    [0, 25],
    [25, 50],
    [75, 25],
  ]);
  expect(next.scenes.map((s) => s.durationFrames)).toEqual([75, 25]);
  expect(next.music[0]?.durationFrames).toBe(100);
  for (const track of [next.voice, next.titles, next.graphics]) {
    expect(track[0]).toMatchObject({ startFrame: 35, durationFrames: 10 });
  }
  expect(diffCuts(cut, next).durationDeltaFrames).toBe(25);
  const restored = Result.getOrThrow(
    editCut(
      next,
      { _tag: "SetSpeed", id: second, speedPercent: 100 },
      { ...context, id: CutId.make("restored") },
    ),
  );
  expect(restored.video).toEqual(cut.video);
  expect(restored.voice).toEqual(cut.voice);
});

it("refuses out-of-range speeds and a speed change that would cross the shot's sound fades", () => {
  for (const speedPercent of [24, 401]) {
    expect(editCut(cut, { _tag: "SetSpeed", id: first, speedPercent }, context)).toMatchObject({
      failure: { _tag: "InvalidEffect", effect: "SetSpeed" },
    });
  }
  const sound = { gainDb: 6, muted: false, fadeInFrames: 5, fadeOutFrames: 5 };
  const mixed = edit({ _tag: "SetSound", id: first, sound });
  expect(
    editCut(
      mixed,
      { _tag: "SetSpeed", id: first, speedPercent: 400 },
      { ...context, id: CutId.make("short") },
    ),
  ).toMatchObject({ failure: { problems: [{ _tag: "SoundFadesOverlap", id: first }] } });
});

it("keeps a transition on a pair, and drops it when the two shots are separated", () => {
  const transitionIn = { kind: "dissolve" as const, durationFrames: 10 };
  const operation = { _tag: "SetTransition" as const, id: second, transitionIn };
  expect(editCut(cut, operation, context)).toMatchObject({
    failure: { _tag: "MissingHandle", problems: [{ side: "before", id: second, missingMs: 200 }] },
  });
  const trimmed = edit({ _tag: "Trim", id: second, durationFrames: 25, sourceInMs: 200 });
  const joined = Result.getOrThrow(
    editCut(trimmed, operation, { ...context, id: CutId.make("joined") }),
  );
  expect(joined.video[1]?.transitionIn).toEqual(transitionIn);
  expect(joined.titles).toEqual(cut.titles);
  expect(diffCuts(trimmed, joined).durationDeltaFrames).toBe(0);
  const moved = Result.getOrThrow(editCut(joined, { _tag: "Move", id: first, index: 2 }, context));
  expect(moved.video[0]?.transitionIn).toBeUndefined();
});

it("keeps a look when reframing and allows it to be removed independently", () => {
  const tinted = edit({ _tag: "SetColour", id: first, colour: "cool" });
  const reframed = Result.getOrThrow(
    editCut(
      tinted,
      {
        _tag: "Replace",
        id: first,
        source: { assetId: movie, label: "shot", sourceInMs: 0, framing: "fill" },
      },
      { ...context, id: CutId.make("fill") },
    ),
  );
  expect(reframed.video[0]?.colour).toBe("cool");
  const clear = Result.getOrThrow(
    editCut(reframed, { _tag: "SetColour", id: first, colour: null }, context),
  );
  expect(clear.video[0]).toEqual({ ...shot, framing: "fill" });
});

it("changes the whole music bed without moving clips or changing the old mix", () => {
  const song = [
    ...cut.music,
    ...cut.music.map((clip) => ({ ...clip, id: ClipId.make("repeat"), startFrame: 45 })),
  ];
  const level = { _tag: "SetMusicLevel", gainDb: -18 } as const;
  const next = Result.getOrThrow(editCut({ ...cut, music: song }, level, context));
  expect(next.music).toEqual(song.map((clip) => ({ ...clip, gainDb: -18 })));
  expect(song[0]?.gainDb).not.toBe(-18);
  expect(Result.isFailure(editCut({ ...cut, music: [] }, level, context))).toBe(true);
  expect(Result.isFailure(editCut(cut, { ...level, gainDb: 1 }, context))).toBe(true);
});
