import { describe, expect, it } from "@effect/vitest";
import type { Moment } from "@magpiecut/core";
import { joinParts, phrases, videoParts } from "../src/moments.ts";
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

  it("keeps all samples and covers the tail when a model fits only two sheets", () => {
    expect(videoParts(21_100, "high", 4096)).toEqual([
      { startMs: 0, lengthMs: 10_000, intervalMs: 1000 },
      { startMs: 10_000, lengthMs: 10_000, intervalMs: 1000 },
      { startMs: 20_000, lengthMs: 1100, intervalMs: 1000 },
    ]);
    expect(videoParts(60_000, "quick", 4096)).toHaveLength(1);
  });

  it("Quick looks less often throughout the video", () => {
    expect(videoParts(70_000, "quick")).toEqual([
      { startMs: 0, lengthMs: 60_000, intervalMs: 5000 },
      { startMs: 60_000, lengthMs: 10_000, intervalMs: 5000 },
    ]);
  });
});

const word = (summary: string, startMs: number, endMs: number): Moment => ({
  ...moment("speech", startMs, endMs),
  summary,
});

describe("cutting speech into phrases", () => {
  it("uses the first start and last end, breaking at punctuation or a 600 ms pause", () => {
    expect(
      phrases([
        word("Listen.", 0, 350),
        word("Nothing", 350, 650),
        word("at", 650, 800),
        word("all!", 800, 1100),
        word("How", 1500, 1700),
        word("far?", 2299, 2600),
        word("About", 2800, 3200),
        word("there", 3800, 4200),
      ]),
    ).toEqual([
      word("Listen.", 0, 350),
      word("Nothing at all!", 350, 1100),
      word("How far?", 1500, 2600),
      word("About", 2800, 3200),
      word("there", 3800, 4200),
    ]);
  });

  it("breaks before the word that would take a phrase past ten seconds", () => {
    expect(
      phrases([word("One", 0, 5000), word("two", 5000, 10_000), word("three", 10_000, 10_500)]),
    ).toEqual([word("One two", 0, 10_000), word("three", 10_000, 10_500)]);
  });
});

const fit = (
  moments: ReadonlyArray<Moment>,
  lengthMs: number,
  changesMs: ReadonlyArray<number> = [],
) =>
  joinParts([{ startMs: 0, lengthMs, changesMs, description: description("road", { moments }) }])
    .moments;

describe("timing moments", () => {
  it("snaps to the closest picture or phrase edge, ignoring words inside the phrase", () => {
    expect(
      fit(
        [
          moment("scene", 0, 4000),
          moment("event", 900, 2050),
          moment("event", 2550, 3390),
          word("See", 1020, 2000),
          word("that?", 2000, 3100),
        ],
        4000,
        [750, 3300],
      ),
    ).toEqual([
      moment("scene", 0, 4000),
      moment("event", 1020, 2050),
      word("See that?", 1020, 3100),
      moment("event", 2550, 3300),
    ]);
  });

  it("leaves distant times alone and never collapses a brief event onto one edge", () => {
    const events = [moment("event", 100, 300), moment("event", 900, 1100)];
    expect(fit(events, 2000, [1000])).toEqual(events);
  });

  it("keeps local audio inside its part even when the last window runs long", () => {
    expect(fit([moment("sound", 4800, 5500), moment("speech", 5050, 5100)], 5000)).toEqual([
      moment("sound", 4800, 5000),
    ]);
  });

  it("keeps a word spanning the boundary once and snaps only to the whole phrase", () => {
    const first = description("road", {
      moments: [
        word("Nothing", 58_900, 59_800),
        word("at", 59_800, 60_200),
        word("all.", 60_200, 61_000),
        moment("event", 59_780, 59_900),
      ],
    });
    const second = description("road", {
      moments: [word("Nothing", -1100, -200), word("at", -200, 200), word("all.", 200, 1000)],
    });
    expect(
      joinParts([
        { startMs: 0, lengthMs: 60_000, changesMs: [], description: first },
        { startMs: 60_000, lengthMs: 20_000, changesMs: [], description: second },
      ]).moments,
    ).toEqual([word("Nothing at all.", 58_900, 61_000), moment("event", 59_780, 59_900)]);
  });

  it("does not repeat a word timed on opposite sides of the same cut", () => {
    const first = description("road", {
      moments: [word("The", 59_000, 59_580), word("woods", 59_760, 60_060)],
    });
    const second = description("road", {
      moments: [word("Woods,", -120, 120), word("at", 120, 260), word("night.", 260, 550)],
    });
    expect(
      joinParts([
        { startMs: 0, lengthMs: 60_000, changesMs: [], description: first },
        { startMs: 60_000, lengthMs: 20_000, changesMs: [], description: second },
      ]).moments,
    ).toEqual([word("The woods at night.", 59_000, 60_550)]);
  });

  it("joins continuous speech and matching scenes and sound windows across parts", () => {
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
        { startMs: 0, lengthMs: 60_000, changesMs: [], description: first },
        { startMs: 60_000, lengthMs: 5000, changesMs: [], description: second },
      ]),
    ).toMatchObject({
      summary: "Road Sky",
      details: "Wide\nBlue",
      readableText: true,
      inputQuality: "preview",
      moments: [
        moment("scene", 0, 65_000),
        moment("sound", 59_000, 61_250),
        word("speech speech", 59_800, 60_200),
        moment("event", 61_000, 62_500),
      ],
    });
  });
});
