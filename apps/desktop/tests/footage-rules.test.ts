import { AlbumId, AssetId, ClipId, CutId, ProjectId } from "@magpiecut/core";
import type { Project } from "@magpiecut/core";
import { describe, expect, it } from "vite-plus/test";
import { projectReferences } from "../src/main/storage.ts";
import {
  canConfirmPickerSelection,
  nextSelectionAfterRemove,
  pickerVisibleAlbumIds,
  removeAssetFromFilm,
  resolveInspectorSelection,
  shouldHandleDeleteShortcut,
} from "../src/renderer/rules/footage-rules.ts";

const a1 = AssetId.make("a1");
const a2 = AssetId.make("a2");
const a3 = AssetId.make("a3");
const alb1 = AlbumId.make("alb1");
const alb2 = AlbumId.make("alb2");
const alb3 = AlbumId.make("alb3");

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
  it("keeps existing cut versions intact and retains their source references", () => {
    const project = sampleProject();
    const { nextAssetIds, usedInVersions } = removeAssetFromFilm(project, a1);

    expect(nextAssetIds).toEqual([a2]);
    expect(usedInVersions).toEqual([1]);

    const updatedProject: Project = { ...project, assetIds: [...nextAssetIds] };
    // Existing cut is never modified and storage still keeps a1 in projectReferences so preview,
    // revision and export of version 1 keep working.
    expect(updatedProject.cuts[0]?.video[0]?.assetId).toBe(a1);
    expect(projectReferences(updatedProject)).toEqual([a2, a1]);
  });

  it("allows clearing the last asset even when an existing cut uses it", () => {
    const project = { ...sampleProject(), assetIds: [a1] };
    const { nextAssetIds, usedInVersions } = removeAssetFromFilm(project, a1);

    expect(nextAssetIds).toEqual([]);
    expect(usedInVersions).toEqual([1]);
    expect(projectReferences({ ...project, assetIds: [] })).toEqual([a1]);
  });

  it("reports no affected versions when the removed asset is unused", () => {
    const project = sampleProject();
    const { nextAssetIds, usedInVersions } = removeAssetFromFilm(project, a2);

    expect(nextAssetIds).toEqual([a1]);
    expect(usedInVersions).toEqual([]);
    expect(projectReferences({ ...project, assetIds: [...nextAssetIds] })).toEqual([a1]);
  });
});

describe("empty selection and picker albums", () => {
  it("allows confirming 0 selected when the film previously had footage", () => {
    expect(canConfirmPickerSelection(0, 0)).toBe(false);
    expect(canConfirmPickerSelection(0, 3)).toBe(true);
    expect(canConfirmPickerSelection(2, 0)).toBe(true);
  });

  it("shows chosen albums one under another and puts a browsed unselected album first", () => {
    expect(pickerVisibleAlbumIds([alb1, alb2, alb3], [alb3, alb1], null)).toEqual([alb1, alb3]);
    expect(pickerVisibleAlbumIds([alb1, alb2, alb3], [alb1, alb3], alb2)).toEqual([
      alb2,
      alb1,
      alb3,
    ]);
    expect(pickerVisibleAlbumIds([alb1, alb2, alb3], [alb1, alb3], alb3)).toEqual([alb1, alb3]);
    expect(pickerVisibleAlbumIds([alb1, alb2], [], alb2)).toEqual([alb2]);
    expect(pickerVisibleAlbumIds([alb1, alb2], [], null)).toEqual([]);
  });
});

describe("inspector selection and delete shortcut rules", () => {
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

  it("blocks Delete/Backspace inside editable fields and dialogs", () => {
    expect(shouldHandleDeleteShortcut("BUTTON", false, false)).toBe(true);
    expect(shouldHandleDeleteShortcut("DIV", false, false)).toBe(true);
    expect(shouldHandleDeleteShortcut("INPUT", false, false)).toBe(false);
    expect(shouldHandleDeleteShortcut("TEXTAREA", false, false)).toBe(false);
    expect(shouldHandleDeleteShortcut("DIV", true, false)).toBe(false);
    expect(shouldHandleDeleteShortcut("BUTTON", false, true)).toBe(false);
  });
});
