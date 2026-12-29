import { AssetId, ClipId, CutId, ProjectId } from "@magpiecut/core";
import type { Project } from "@magpiecut/core";
import { describe, expect, it } from "vite-plus/test";
import { projectReferences } from "../src/main/storage.ts";

const a1 = AssetId.make("a1");
const a2 = AssetId.make("a2");

function sampleProject(): Project {
  return {
    schemaVersion: 1,
    id: ProjectId.make("p1"),
    name: "Trip",
    brief: { prompt: "Calm trip", aspectRatio: "16:9", pace: "calm", voiceLanguage: "en" },
    assetIds: [a1, a2],
    cuts: [
      {
        id: CutId.make("c1"),
        version: 1,
        instruction: "",
        createdAt: "2026-01-01T00:00:00.000Z",
        video: [
          {
            id: ClipId.make("v1"),
            assetId: a1,
            label: "Opening",
            startFrame: 0,
            durationFrames: 50,
            sourceInMs: 0,
          },
        ],
        titles: [],
        graphics: [],
        voice: [],
        music: [],
        scenes: [],
      },
    ],
    frameRate: { numerator: 25, denominator: 1 },
    width: 1920,
    height: 1080,
  };
}

describe("removing footage from a film", () => {
  it("keeps the source of an item that an earlier version uses", () => {
    const project = { ...sampleProject(), assetIds: [a2] };
    expect(projectReferences(project)).toEqual([a2, a1]);
  });
});
