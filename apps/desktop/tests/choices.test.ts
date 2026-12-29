import { ClipId, CutId, AssetId } from "@magpiecut/core";
import { describe, it, expect } from "vite-plus/test";
import { assignments } from "../src/main/ai";
import { prepareCut, safeName } from "../src/main/film";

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
      plan: { tool: "claude", model: "opus" },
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

it("honors role preferences while a compatible tool remains installed", () => {
  const capabilities = {
    name: "Tool",
    version: "1",
    canLookAtPictures: true,
    canAnswerAsJson: true,
    canMakePictures: false,
  };
  const claude = { ...capabilities, id: "claude" as const };
  const codex = { ...capabilities, id: "codex" as const, models: ["gpt-7-astra", "gpt-7-luna"] };
  const preference = { plan: "codex", describe: "codex" } as const;
  expect(assignments([claude, codex], preference)).toMatchObject({
    plan: { model: "gpt-7-astra" },
    describe: { model: "gpt-7-luna" },
  });
  expect(assignments([claude], preference).plan?.tool).toBe("claude");
  expect(assignments([{ ...codex, models: [] }]).plan?.model).toBe("default");
});

it("keeps the export inside one visible film folder", () => {
  expect(safeName("..")).toBe("Film");
  expect(safeName("../Trip:2026")).toBe("-Trip-2026");
  expect(safeName("Łódź")).toBe("Łódź");
});
