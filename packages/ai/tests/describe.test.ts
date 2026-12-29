import { describe, expect, it } from "@effect/vitest";
import type { MediaAsset } from "@magpiecut/core";
import { Effect, Stream } from "effect";
import { captureTime } from "../src/describe.ts";
import { describeFootage, needsDescription } from "../src/index.ts";
import type { AiTool } from "../src/index.ts";
import { asset, description, scriptedTool } from "./footage.ts";

const entry = (item: string, changes: object = {}) => ({
  details: "",
  item,
  moments: [],
  summary: item,
  sure: true,
  subject: null,
  readableText: false,
  ...changes,
});

const moment = (startMs: number, endMs: number) => ({
  endMs,
  kind: "scene",
  quality: "good",
  startMs,
  summary: "",
});

const collect = (
  tool: AiTool,
  assets: ReadonlyArray<MediaAsset>,
  options: {
    readonly existing?: ReadonlyArray<ReturnType<typeof description>>;
    readonly unreadable?: string;
    readonly previewOnly?: string;
  } = {},
) => {
  const loaded: Array<string> = [];
  const results: Array<{ readonly id: string; readonly quality: string }> = [];
  return describeFootage(tool, {
    assets,
    existing: new Map(options.existing?.map((known) => [known.assetId, known])),
    loadFrames: ({ id }, quality) => {
      loaded.push(`${id} ${quality}`);
      return id === options.unreadable || (quality === "high" && id === options.previewOnly)
        ? Effect.fail("unreadable")
        : Effect.succeed({ frames: [{ atMs: 0, path: `/frames/${id}-${quality}.jpg` }] });
    },
    quality: "automatic",
  }).pipe(
    Stream.runForEach((result) =>
      Effect.sync(() => results.push({ id: result.assetId, quality: result.inputQuality })),
    ),
    Effect.match({
      onFailure: (error) => ({ error, loaded, results }),
      onSuccess: () => ({ error: undefined, loaded, results }),
    }),
  );
};

it("uses the capture place's clock across midnight and daylight saving, or labels UTC", () => {
  const winter = "2024-12-31T23:10:00Z";
  expect(captureTime(winter, "Asia/Bangkok")).toEqual({ local: "2025-01-01 06:10:00" });
  expect(captureTime(winter, "Europe/Warsaw")).toEqual({ local: "2025-01-01 00:10:00" });
  expect(captureTime("2024-06-30T23:10:00Z", "Europe/Warsaw")).toEqual({
    local: "2024-07-01 01:10:00",
  });
  expect(captureTime(winter)).toEqual({ utc: "2024-12-31T23:10:00.000Z" });
  expect(captureTime(winter, "Unknown")).toEqual(captureTime(winter));
  expect(captureTime()).toBeUndefined();
});

describe("choosing what to describe", () => {
  it("skips footage already described with the same prompt", () => {
    expect(needsDescription(description("road"), "automatic")).toBe(false);
  });

  it("describes footage that is new or was described with another prompt", () => {
    const { promptVersion: _, ...unversioned } = description("road");

    expect(needsDescription(undefined, "automatic")).toBe(true);
    expect(needsDescription(description("road", { promptVersion: 0 }), "automatic")).toBe(true);
    expect(needsDescription(unversioned, "automatic")).toBe(true);
  });

  it("renews old scenes and upgrades Quick only when a denser pass is requested", () => {
    const old = description("road", { promptVersion: 1, inputQuality: "high" });
    const quick = description("road", { inputQuality: "quick" });
    expect(needsDescription(old, "quick")).toBe(true);
    expect(needsDescription(quick, "quick")).toBe(false);
    expect(needsDescription(quick, "automatic")).toBe(true);
    expect(needsDescription(quick, "high")).toBe(true);
    expect(needsDescription(description("road"), "quick")).toBe(false);
  });

  it("describes a preview again when the user asks for high quality", () => {
    expect(needsDescription(description("road"), "high")).toBe(true);
    expect(needsDescription(description("road", { inputQuality: "high" }), "high")).toBe(false);
  });
});

describe("describing footage", () => {
  it.effect("loads and sends only what has no description yet", () =>
    Effect.gen(function* () {
      const { tool } = scriptedTool([{ items: [entry("a1")] }]);
      const { loaded, results } = yield* collect(tool, [asset("road"), asset("cabin")], {
        existing: [description("road")],
      });

      expect(loaded).toEqual(["cabin preview"]);
      expect(results).toEqual([{ id: "cabin", quality: "preview" }]);
    }),
  );

  it.effect("asks for better frames only for the item the AI is unsure about", () =>
    Effect.gen(function* () {
      const { requests, tool } = scriptedTool([
        { items: [entry("a1"), entry("a2", { sure: false })] },
        { items: [entry("a1", { sure: false })] },
      ]);
      const { loaded, results } = yield* collect(tool, [asset("road"), asset("cabin")]);

      expect(loaded).toEqual(["road preview", "cabin preview", "cabin high"]);
      expect(requests).toHaveLength(2);
      expect(results).toEqual([
        { id: "road", quality: "preview" },
        { id: "cabin", quality: "high" },
      ]);
    }),
  );

  it.effect("keeps an uncertain preview when the better frames would need a download", () =>
    Effect.gen(function* () {
      const { tool } = scriptedTool([{ items: [entry("a1", { sure: false })] }]);
      const { results, error } = yield* collect(tool, [asset("cloud")], { previewOnly: "cloud" });
      expect(error).toBeUndefined();
      expect(results).toEqual([{ id: "cloud", quality: "preview" }]);
    }),
  );

  it.effect("doesn't ask again when this Mac has no larger picture", () =>
    Effect.gen(function* () {
      const { requests, tool } = scriptedTool([{ items: [entry("a1", { sure: false })] }]);
      const results = yield* describeFootage(tool, {
        assets: [asset("cloud")],
        existing: new Map(),
        loadFrames: () => Effect.succeed({ frames: [{ path: "/frames/cloud.jpg", width: 340 }] }),
        quality: "automatic",
      }).pipe(Stream.runCollect);

      expect(requests).toHaveLength(1);
      expect(results).toMatchObject([{ assetId: "cloud", inputQuality: "preview" }]);
    }),
  );

  it.effect("asks once more for items the AI left out, then reports them", () =>
    Effect.gen(function* () {
      const { requests, tool } = scriptedTool([{ items: [entry("a1")] }, { items: [] }]);
      const { error, results } = yield* collect(tool, [asset("road"), asset("cabin")]);

      expect(requests[1]?.pictures).toEqual(["/frames/cabin-preview.jpg"]);
      expect(results).toEqual([{ id: "road", quality: "preview" }]);
      expect(error).toMatchObject({
        _tag: "FootageNotDescribed",
        items: [{ assetId: "cabin" }],
      });
    }),
  );

  it.effect("finishes the other items when one can't be read", () =>
    Effect.gen(function* () {
      const { tool } = scriptedTool([{ items: [entry("a1")] }]);
      const { error, results } = yield* collect(tool, [asset("broken"), asset("cabin")], {
        unreadable: "broken",
      });

      expect(results).toEqual([{ id: "cabin", quality: "preview" }]);
      expect(error).toMatchObject({ items: [{ assetId: "broken" }] });
    }),
  );

  it.effect("keeps moments inside the video", () =>
    Effect.gen(function* () {
      const { tool } = scriptedTool([
        {
          items: [
            entry("a1", { moments: [moment(4000, 9000), moment(-5, 2000), moment(6000, 7000)] }),
          ],
        },
      ]);
      const [result] = yield* describeFootage(tool, {
        assets: [asset("road", 5000)],
        existing: new Map(),
        loadFrames: () => Effect.succeed({ frames: [{ atMs: 0, path: "/frames/road.jpg" }] }),
        quality: "automatic",
      }).pipe(Stream.runCollect);

      expect(result?.moments).toEqual([moment(0, 2000), moment(4000, 5000)]);
    }),
  );
});
