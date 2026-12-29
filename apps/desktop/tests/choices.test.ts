import { ClipId, CutId, AssetId } from "@magpiecut/core";
import { describe, it, expect } from "vite-plus/test";
import { assignments } from "../src/main/ai";
import { prepareCut } from "../src/main/film";

describe("choosing local tools", () => {
  it("leaves roles unassigned on a Mac with no tools", () => {
    expect(assignments([])).toEqual({ installed: [], describe: null, plan: null, pictures: null });
  });
  it("uses a single tool only for its supported roles", () => {
    const tool = {
      id: "claude" as const,
      name: "Claude",
      version: "1",
      canLookAtPictures: true,
      canAnswerAsJson: true,
      canMakePictures: false,
    };
    expect(assignments([tool])).toMatchObject({
      describe: { tool: "claude", model: "haiku" },
      plan: { tool: "claude", model: "sonnet" },
      pictures: null,
    });
  });
});

it("keeps both parts of a Live Photo distinct and warns before trimming voice", () => {
  const shot = {
    id: ClipId.make("a"),
    startFrame: 0,
    durationFrames: 25,
    sourceInMs: 0,
    assetId: AssetId.make("live"),
    label: "Beach",
  };
  const voice = {
    id: ClipId.make("v"),
    path: "line.wav",
    text: "Last line",
    startFrame: 40,
    durationFrames: 20,
  };
  const prepared = prepareCut({
    id: CutId.make("film"),
    createdAt: "",
    version: 1,
    instruction: "",
    video: [
      { ...shot, livePart: "photo" },
      { ...shot, id: ClipId.make("b"), startFrame: 25, livePart: "video" },
    ],
    voice: [voice],
    titles: [],
    graphics: [],
    scenes: [],
    music: [],
  });
  expect(new Set(prepared.cut.video.map((clip) => clip.assetId)).size).toBe(2);
  expect(prepared.truncatedVoiceIds).toEqual([voice.id]);
  expect(prepared.cut.voice[0]?.durationFrames).toBe(10);
  expect(voice.durationFrames).toBe(20);
});
