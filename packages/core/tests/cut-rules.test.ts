import { describe, expect, it } from "vite-plus/test";
import { AssetId, ClipId, findCutProblems, fitToSource } from "../src/index.ts";
import type { FrameRate, MediaAsset, VideoClip } from "../src/index.ts";

const pal: FrameRate = { denominator: 1, numerator: 25 };
const ntsc: FrameRate = { denominator: 1001, numerator: 30_000 };
const road = AssetId.make("road");
const cabin = AssetId.make("cabin");

const asset = (id: AssetId, durationMs?: number): [AssetId, MediaAsset] => [
  id,
  {
    availability: "local",
    ...(durationMs === undefined ? null : { durationMs }),
    filename: `${id}.mov`,
    height: 2160,
    id,
    isFavorite: false,
    kind: durationMs === undefined ? "photo" : "video",
    source: { _tag: "Disk", path: `/footage/${id}.mov` },
    width: 3840,
  },
];

const clip = (
  assetId: AssetId,
  startFrame: number,
  durationFrames: number,
  sourceInMs = 0,
): VideoClip => ({
  assetId,
  durationFrames,
  id: ClipId.make(`${assetId}-${startFrame}`),
  label: assetId,
  sourceInMs,
  startFrame,
});

const footage = new Map([asset(road, 10_000), asset(cabin)]);

describe("checking a cut planned by AI", () => {
  it("accepts clips that follow each other and stay inside their sources", () => {
    const video = [clip(road, 0, 100, 2000), clip(cabin, 100, 500)];

    expect(findCutProblems({ video }, footage, pal)).toEqual([]);
  });

  it("rejects a film without any footage", () => {
    expect(findCutProblems({ video: [] }, footage, pal)).toEqual([{ _tag: "EmptyFilm" }]);
  });

  it("reports black gaps and overlapping clips, whatever order the AI listed them in", () => {
    const video = [clip(cabin, 90, 50), clip(road, 0, 100), clip(road, 150, 25)];

    expect(findCutProblems({ video }, footage, pal)).toEqual([
      { _tag: "OverlappingVideo", atFrame: 90 },
      { _tag: "GapInVideo", atFrame: 140 },
    ]);
  });

  it("rejects footage the user did not choose", () => {
    const invented = AssetId.make("invented");

    expect(findCutProblems({ video: [clip(invented, 0, 25)] }, footage, pal)).toEqual([
      { _tag: "UnknownAsset", assetId: invented },
    ]);
  });

  it("rejects a clip that runs past the end of its source", () => {
    expect(findCutProblems({ video: [clip(road, 0, 100, 8000)] }, footage, pal)).toEqual([
      { _tag: "PastEndOfSource", assetId: road, overrunMs: 2000 },
    ]);
  });

  it("allows less than one frame of rounding at the end of a source", () => {
    // 300 frames at 29.97 fps last 10 010 ms, which is 10 ms more than the source.
    expect(findCutProblems({ video: [clip(road, 0, 300)] }, footage, ntsc)).toEqual([]);
  });
});

it("reserves the odd transition frame after the cut and checks both source speeds", () => {
  const outgoing = { ...clip(road, 0, 25, 8000), speedPercent: 200 };
  const incoming = {
    ...clip(road, 25, 50, 10),
    speedPercent: 25,
    transitionIn: { kind: "dipWhite" as const, durationFrames: 5 },
  };
  expect(findCutProblems({ video: [outgoing, incoming] }, footage, pal)).toEqual([
    { _tag: "MissingHandle", id: outgoing.id, side: "after", missingMs: 240 },
    { _tag: "MissingHandle", id: incoming.id, side: "before", missingMs: 10 },
  ]);
  expect(
    findCutProblems(
      {
        video: [
          { ...outgoing, sourceInMs: 7760 },
          { ...incoming, sourceInMs: 20 },
        ],
      },
      footage,
      pal,
    ),
  ).toEqual([]);
});

it("keeps film fades and transitions apart even when both pictures are stills", () => {
  const first = clip(cabin, 0, 10);
  const last = {
    ...clip(cabin, 10, 10),
    transitionIn: { kind: "dipBlack" as const, durationFrames: 8 },
  };
  const video = [first, last];
  expect(findCutProblems({ video, fadeInFrames: 6, fadeOutFrames: 6 }, footage, pal)).toEqual([]);
  expect(findCutProblems({ video, fadeInFrames: 7, fadeOutFrames: 7 }, footage, pal)).toEqual([
    { _tag: "TransitionsOverlap", excessFrames: 1, id: first.id },
    { _tag: "TransitionsOverlap", excessFrames: 1, id: last.id },
  ]);
});

it("only the movie part of a Live Photo has a speed and sound", () => {
  const live = new Map([[road, { ...asset(road, 1000)[1], kind: "livePhoto" as const }]]);
  const shot = {
    ...clip(road, 0, 100),
    speedPercent: 25,
    sound: { gainDb: -9, muted: true, fadeInFrames: 0, fadeOutFrames: 0 },
  };
  expect(findCutProblems({ video: [{ ...shot, livePart: "photo" }] }, live, pal)).toEqual([
    { _tag: "StillHasSpeed", id: shot.id },
    { _tag: "StillHasSound", id: shot.id },
  ]);
  expect(findCutProblems({ video: [{ ...shot, livePart: "video" }] }, live, pal)).toEqual([]);
});

const moving = (durationFrames: number, sourceInMs = 0) => ({
  ...clip(road, 0, durationFrames, sourceInMs),
  livePart: "video" as const,
});

describe("fitting a moving Live Photo to its real length", () => {
  it("leaves a shot that fits alone", () => {
    const shot = moving(25, 500);

    expect(fitToSource(shot, undefined, pal, 1500, 7)).toEqual(shot);
  });

  it("starts earlier before it slows the shot down", () => {
    expect(fitToSource(moving(25, 1000), undefined, pal, 1500, 7)).toEqual(moving(25, 500));
    expect(fitToSource(moving(50, 1000), undefined, pal, 1500, 7)).toEqual({
      ...moving(50),
      speedPercent: 75,
    });
  });

  it("keeps footage for the transitions on both sides", () => {
    const transitionIn = { kind: "dissolve" as const, durationFrames: 10 };
    const first = clip(cabin, 0, 50);
    const shot = { ...moving(40, 200), startFrame: 50, transitionIn };
    const last = { ...clip(cabin, 90, 50), transitionIn };
    const fitted = fitToSource(shot, last, pal, 1500, 7);
    const sources = new Map([asset(road, 1500), asset(cabin)]);

    // 50 frames with both handles last 2 seconds, and the first 5 play before the cut.
    expect(fitted).toEqual({ ...shot, sourceInMs: 150, speedPercent: 75 });
    expect(findCutProblems({ video: [first, fitted, last] }, sources, pal)).toEqual([]);
  });

  it("gives up when even the slowest speed needs more than there is", () => {
    const shot = moving(1000);

    expect(fitToSource(shot, undefined, pal, 1500, 25)).toEqual(shot);
  });
});
