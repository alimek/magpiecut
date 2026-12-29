import { FootageNotDescribed, ToolFailed, ToolTimedOut } from "@magpiecut/ai";
import { AssetId } from "@magpiecut/core";
import type { LibraryEntry } from "@magpiecut/core";
import { describe, expect, it } from "vite-plus/test";
import { descriptionRun, recoverRun } from "../src/main/description-queue.ts";

const options = { tool: "claude", quality: "automatic", language: "en" } as const;
const a = AssetId.make("a"),
  b = AssetId.make("b"),
  c = AssetId.make("c");
const entry = (
  id: AssetId,
  status: LibraryEntry["status"] = "waiting",
  cloud = false,
): LibraryEntry => ({
  status,
  item: {
    id,
    source: "Photos",
    availability: cloud ? "cloudOnly" : "local",
    filename: id + ".jpg",
    kind: "photo",
    height: 480,
    width: 640,
    isFavorite: false,
  },
});

describe("a short library run", () => {
  it("fills both requests, skips blocked items, and keeps download consent separate from quality", () => {
    const others = Array.from({ length: 10 }, (_, i) => entry(AssetId.make(String(i))));
    const entries = [
      entry(a),
      entry(b, "cloud", true),
      entry(c, "waiting", true),
      entry(AssetId.make("broken"), "failed"),
      ...others,
    ];
    const automatic = descriptionRun(options, entries);
    expect(automatic.ids).toEqual([a, c, ...others.slice(0, 6).map((row) => row.item.id)]);
    expect(automatic.downloads).toEqual(new Set([c]));
    expect(automatic.options.quality).toBe("automatic");
    const high = descriptionRun({ ...options, quality: "high", language: "pl" }, entries);
    expect(high.ids).toEqual([a, c]);
    expect(high.options).toMatchObject({ quality: "high", language: "pl" });
    expect(high.downloads).toEqual(new Set([c]));
    const own = descriptionRun({ ...options, tool: "own" }, entries);
    expect(own.ids).toEqual([a, c]);
    expect(own.options.quality).toBe("automatic");
  });
  it("leaves room for only one other request when a video is in progress", () => {
    const video = (id: AssetId): LibraryEntry => ({
      status: "waiting",
      item: { ...entry(id).item, kind: "video", durationMs: 125_000 },
    });
    const stills = Array.from({ length: 5 }, (_, i) => entry(AssetId.make(String(i))));
    const quick = descriptionRun({ ...options, quality: "quick" }, [video(a), ...stills]);
    expect(quick.ids).toEqual([a, ...stills.slice(0, 4).map((row) => row.item.id)]);
    expect(descriptionRun(options, [entry(a), video(b), entry(c)]).ids).toEqual([a, b]);
    expect(descriptionRun(options, [video(a), video(b), video(c)]).ids).toEqual([a, b]);
  });
});

describe("an interrupted description run", () => {
  it("fails only the reported unfinished items", () => {
    const error = new FootageNotDescribed({
      message: "No frames",
      items: [
        { assetId: b, reason: "empty" },
        { assetId: c, reason: "empty" },
      ],
    });
    expect(recoverRun(error, [a, b], false, 0)).toEqual({
      failed: [b],
      retry: [],
      pause: null,
      consecutive: 0,
    });
  });
  it("isolates unfinished items after an unexplained error, then stops after three consecutive failures", () => {
    const error = new ToolFailed({ tool: "claude", message: "Unexpected exit" });
    const timeout = new ToolTimedOut({ tool: "claude", message: "Timed out" });
    expect(recoverRun(error, [b, c], false, 0)).toMatchObject({
      retry: [b, c],
      failed: [],
      pause: null,
    });
    expect(recoverRun(timeout, [a, b, c], false, 0)).toMatchObject({
      retry: [a, b, c],
      failed: [],
      pause: null,
    });
    const first = recoverRun(timeout, [a], true, 0);
    expect(first).toMatchObject({ failed: [a], retry: [], pause: null });
    const second = recoverRun(error, [b], true, first.consecutive);
    expect(second).toMatchObject({ failed: [b], retry: [], pause: null });
    expect(recoverRun(error, [c], true, second.consecutive)).toMatchObject({
      failed: [c],
      retry: [],
      pause: "failed",
    });
  });
  it("leaves all unfinished work waiting when the tool is unavailable", () => {
    for (const [message, pause] of [
      ["not signed in", "signedOut"],
      ["usage limit exceeded", "limitReached"],
      ["spawn claude ENOENT", "missing"],
    ] as const) {
      const error = new ToolFailed({ tool: "claude", message });
      expect(recoverRun(error, [a, b], false, 0)).toMatchObject({ failed: [], retry: [], pause });
      expect(recoverRun(error, [a], true, 2)).toMatchObject({ failed: [], retry: [], pause });
    }
  });
});
