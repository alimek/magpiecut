import { describe, expect, it } from "@effect/vitest";
import type { Moment } from "@magpiecut/core";
import { fitMoments, joinParts, videoParts } from "../src/moments.ts";
import { description } from "./footage.ts";

const moment = (kind: NonNullable<Moment["kind"]>, startMs: number, endMs: number): Moment => ({
  kind,
  startMs,
  endMs,
  quality: "good",
  summary: kind,
});

describe("looking through a video", () => {
  it("covers the whole video in minute parts and includes the tail", () => {
    expect(videoParts(123_456, "automatic")).toEqual([
      { startMs: 0, lengthMs: 60_000, intervalMs: 1000 },
      { startMs: 60_000, lengthMs: 60_000, intervalMs: 1000 },
      { startMs: 120_000, lengthMs: 3456, intervalMs: 1000 },
    ]);
    expect(videoParts(3_600_000, "high")).toHaveLength(60);
    expect(videoParts(60_018, "automatic")).toEqual([
      { startMs: 0, lengthMs: 60_018, intervalMs: 1000 },
    ]);
  });

  it("Quick looks less often throughout the video", () => {
    expect(videoParts(70_000, "quick")).toEqual([
      { startMs: 0, lengthMs: 60_000, intervalMs: 5000 },
      { startMs: 60_000, lengthMs: 10_000, intervalMs: 5000 },
    ]);
  });
});

describe("timing moments", () => {
  it("chooses the closest picture or word edge and keeps overlaps and word times", () => {
    const speech = moment("speech", 1020, 1300);
    expect(
      fitMoments(
        [moment("scene", 0, 3000), moment("event", 900, 1450)],
        3000,
        [750, 1500],
        [speech],
      ),
    ).toEqual([moment("scene", 0, 3000), moment("event", 1020, 1500), speech]);
  });

  it("leaves distant times alone and never collapses a brief event onto one edge", () => {
    const events = [moment("event", 100, 300), moment("event", 900, 1100)];
    expect(fitMoments(events, 2000, [1000])).toEqual(events);
  });

  it("keeps local audio inside its part even when the last window runs long", () => {
    expect(
      fitMoments([], 5000, [], [moment("sound", 4800, 5500), moment("speech", 5050, 5100)]),
    ).toEqual([moment("sound", 4800, 5000)]);
  });

  it("joins matching scenes and sound windows across parts, keeping repeated words distinct", () => {
    const first = description("road", {
      summary: "Road",
      details: "Wide",
      readableText: true,
      moments: [
        moment("scene", 0, 60_000),
        moment("sound", 59_000, 60_000),
        moment("speech", 59_800, 60_000),
      ],
    });
    const second = description("road", {
      summary: "Sky",
      details: "Blue",
      inputQuality: "high",
      moments: [
        moment("scene", 0, 5000),
        moment("sound", 0, 1000),
        moment("speech", 0, 200),
        moment("sound", 250, 1250),
        moment("event", 1000, 2500),
      ],
    });
    expect(
      joinParts([
        { startMs: 0, description: first },
        { startMs: 60_000, description: second },
      ]),
    ).toMatchObject({
      summary: "Road Sky",
      details: "Wide\nBlue",
      readableText: true,
      inputQuality: "preview",
      moments: [
        moment("scene", 0, 65_000),
        moment("sound", 59_000, 61_250),
        moment("speech", 59_800, 60_000),
        moment("speech", 60_000, 60_200),
        moment("event", 61_000, 62_500),
      ],
    });
  });
});
