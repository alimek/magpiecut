import { FootageNotDescribed, ToolFailed, ToolTimedOut } from "@magpiecut/ai";
import { AssetId } from "@magpiecut/core";
import type { LibraryEntry } from "@magpiecut/core";
import { describe, expect, it } from "vite-plus/test";
import { descriptionRequests, recoverRun } from "../src/main/description-queue.ts";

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

const video = (id: AssetId): LibraryEntry => ({
  status: "waiting",
  item: { ...entry(id).item, kind: "video", durationMs: 125_000 },
});
/** Answers like the library database: waiting items of one kind, after the last one taken. */
const queue = (entries: ReadonlyArray<LibraryEntry>) =>
  descriptionRequests((media, limit, afterId) =>
    entries
      .filter(
        ({ item, status }) =>
          status === "waiting" && (item.kind === "video") === (media === "video"),
      )
      .filter(({ item }) => afterId === undefined || item.id > afterId)
      .slice(0, limit),
  );
const ids = (letters: string) => Array.from(letters, (letter) => AssetId.make(letter));

describe("sharing out the library", () => {
  it("fills a request with photos even when videos lie between them", () => {
    const next = queue(
      ids("abcdefghijkl").map((id) => ("bdf".includes(id) ? video(id) : entry(id))),
    );
    expect(next(options)?.ids).toEqual(ids("b"));
    expect(next(options)?.ids).toEqual(ids("d"));
    expect(next(options)?.ids).toEqual(ids("f"));
    expect(next(options)?.ids).toEqual(ids("aceghijk"));
    expect(next(options)?.ids).toEqual(ids("l"));
    expect(next(options)).toBeUndefined();
  });

  it("starts another video beside the photos once one is finished", () => {
    const next = queue([
      ...ids("abcx").map(video),
      ...ids("defghijklmnopqrstuvw").map((id) => entry(id)),
    ]);
    const first = next(options);
    expect(next(options)?.ids).toEqual(ids("b"));
    expect(next(options)?.ids).toEqual(ids("c"));
    expect(next(options)?.ids).toHaveLength(8);
    first?.finish();
    expect(next(options)?.ids).toEqual(ids("x"));
  });

  it("sends fewer items at a time in high quality and to the user's own model", () => {
    const entries = ids("abcdefgh").map((id) => entry(id));
    expect(queue(entries)({ ...options, quality: "high" })?.ids).toHaveLength(4);
    expect(queue(entries)({ ...options, tool: "own" })?.ids).toEqual([a]);
  });

  it("downloads only the items approved for it", () => {
    const next = queue([entry(a), entry(b, "cloud", true), entry(c, "waiting", true)]);
    const request = next(options);
    expect(request?.ids).toEqual([a, c]);
    expect(request?.downloads).toEqual(new Set([c]));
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
