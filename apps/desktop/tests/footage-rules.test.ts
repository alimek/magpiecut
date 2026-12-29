import { AssetId, ClipId, CutId, ProjectId } from "@magpiecut/core";
import type { FootageItem, Project } from "@magpiecut/core";
import { describe, expect, it } from "vite-plus/test";
import { projectReferences } from "../src/main/storage.ts";
import {
  canConfirmPickerSelection,
  nextSelectionAfterRemove,
  resolveInspectorSelection,
  restoreRemovedAssets,
} from "../src/renderer/rules/footage-rules.ts";

const a1 = AssetId.make("a1");
const a2 = AssetId.make("a2");
const a3 = AssetId.make("a3");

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

describe("empty selection", () => {
  it("allows confirming 0 selected when the film previously had footage", () => {
    expect(canConfirmPickerSelection(0, 0)).toBe(false);
    expect(canConfirmPickerSelection(0, 3)).toBe(true);
    expect(canConfirmPickerSelection(2, 0)).toBe(true);
  });
});

describe("inspector selection", () => {
  it("keeps the selected clip when visible, falls back to the first match, or null when empty", () => {
    expect(resolveInspectorSelection([a1, a2, a3], a2)).toBe(a2);
    expect(resolveInspectorSelection([a2, a3], a1)).toBe(a2);
    expect(resolveInspectorSelection([], a1)).toBeNull();
    expect(resolveInspectorSelection([], null)).toBeNull();
  });

  it("moves selection to the next or previous visible item after removal", () => {
    expect(nextSelectionAfterRemove([a1, a2, a3], a1)).toBe(a2);
    expect(nextSelectionAfterRemove([a1, a2, a3], a2)).toBe(a3);
    expect(nextSelectionAfterRemove([a1, a2, a3], a3)).toBe(a2);
    expect(nextSelectionAfterRemove([a1], a1)).toBeNull();
  });
});

function makeItem(id: AssetId, filename: string): FootageItem {
  return {
    id,
    kind: "video",
    filename,
    width: 1920,
    height: 1080,
    durationMs: 12_000,
    source: "Disk",
    availability: "local",
    isFavorite: false,
  };
}

describe("undoing removed chosen files", () => {
  const item1 = makeItem(a1, "a.mov");
  const item2 = makeItem(a2, "b.mov");
  const item3 = makeItem(a3, "c.mov");

  it("restores a single removed file at its original position", () => {
    expect(restoreRemovedAssets([item1, item3], [{ index: 1, item: item2 }])).toEqual([
      item1,
      item2,
      item3,
    ]);
  });

  it("restores all removed files in order and skips duplicates already present", () => {
    expect(
      restoreRemovedAssets(
        [item2],
        [
          { index: 2, item: item3 },
          { index: 0, item: item1 },
          { index: 1, item: item2 },
        ],
      ),
    ).toEqual([item1, item2, item3]);
  });
});
