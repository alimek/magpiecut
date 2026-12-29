import { ClipId, CutId } from "@magpiecut/core";
import type { Cut } from "@magpiecut/core";
import { Schema } from "effect";
import { describe, expect, it } from "vite-plus/test";
import { carryDrafts, changeDraft } from "../src/renderer/rules/voice-drafts.ts";
import type { VoiceDrafts } from "../src/renderer/rules/voice-drafts.ts";

const asClip = Schema.decodeUnknownSync(ClipId);
const asCut = Schema.decodeUnknownSync(CutId);
const [a, b] = [asClip("a"), asClip("b")];

const cutOf = (id: string, lines: Record<string, string>): Cut => ({
  id: asCut(id),
  version: 1,
  createdAt: "2026-06-20T10:00:00Z",
  instruction: "Made up",
  scenes: [],
  video: [],
  titles: [],
  graphics: [],
  voice: [],
  music: [],
  voiceScript: Object.entries(lines).map(([line, text]) => ({
    id: asClip(line),
    startFrame: 0,
    durationFrames: 10,
    text,
  })),
});

const first = cutOf("first", { a: "One", b: "Two" });
const none: VoiceDrafts = new Map();
const typed = changeDraft(changeDraft(none, first, a, "One more"), first, b, "Two more");

describe("words that aren't in the film yet", () => {
  it("belong to the version they were typed in", () => {
    expect(typed.get(first.id)).toEqual(
      new Map([
        [a, "One more"],
        [b, "Two more"],
      ]),
    );
    expect(typed.get(asCut("other"))).toBeUndefined();
  });

  it("are no change once they say what the line says", () => {
    const back = changeDraft(changeDraft(typed, first, a, "One"), first, b, "Two");
    expect(back.size).toBe(0);
  });

  it("go along to the next version, except the ones it has taken in", () => {
    const next = cutOf("next", { a: "One more", b: "Two" });
    const carried = carryDrafts(typed, first.id, next);
    expect(carried.get(next.id)).toEqual(new Map([[b, "Two more"]]));
    expect(carried.get(first.id)).toBeUndefined();
  });

  it("stay behind when the next version doesn't have the line", () => {
    const next = cutOf("next", { b: "Two" });
    const carried = carryDrafts(typed, first.id, next);
    expect(carried.get(first.id)).toEqual(new Map([[a, "One more"]]));
    expect(carried.get(next.id)).toEqual(new Map([[b, "Two more"]]));
  });
});
