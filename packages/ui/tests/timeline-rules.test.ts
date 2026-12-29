import { describe, expect, it } from "vite-plus/test";
import {
  clampSpanMove,
  clampSpanTrimEnd,
  clampSpanTrimStart,
  clampZoom,
  computeRulerTicks,
  formatTimecode,
  frameToPixel,
  pixelToFrame,
  snapFrame,
} from "../src/rules/timeline.ts";
import type { FrameSpan } from "../src/rules/timeline.ts";

describe("timeline rules", () => {
  it("snaps fractional frames to whole frames within bounds", () => {
    expect(snapFrame(12.4, 0, 100)).toBe(12);
    expect(snapFrame(12.5, 0, 100)).toBe(13);
    expect(snapFrame(-5.2, 0, 100)).toBe(0);
    expect(snapFrame(125.9, 0, 100)).toBe(100);
  });

  it("converts between pixels and whole frames consistently", () => {
    expect(pixelToFrame(100, 4, 0, 500)).toBe(25);
    expect(pixelToFrame(103, 4, 0, 500)).toBe(26);
    expect(pixelToFrame(101, 4, 0, 500)).toBe(25);
    expect(pixelToFrame(-40, 4, 0, 500)).toBe(0);
    expect(frameToPixel(25, 4)).toBe(100);
  });

  it("stops a moving clip at neighboring clips when overlap is disallowed", () => {
    const siblings: Array<FrameSpan> = [
      { id: "a", track: "video", start: 0, end: 50 },
      { id: "b", track: "video", start: 60, end: 110 },
      { id: "c", track: "video", start: 140, end: 200 },
      { id: "other", track: "music", start: 0, end: 200 },
    ];

    const movedRight = clampSpanMove(siblings[1]!, 40, siblings, {
      minFrame: 0,
      maxFrame: 300,
      allowOverlap: false,
    });
    expect(movedRight).toEqual({ start: 90, end: 140 });

    const movedLeft = clampSpanMove(siblings[1]!, -25, siblings, {
      minFrame: 0,
      maxFrame: 300,
      allowOverlap: false,
    });
    expect(movedLeft).toEqual({ start: 50, end: 100 });
  });

  it("clamps trimming start and end edges to whole frames, minimum duration, and neighbors", () => {
    const siblings: Array<FrameSpan> = [
      { id: "left", track: "video", start: 0, end: 40 },
      { id: "mid", track: "video", start: 60, end: 120 },
      { id: "right", track: "video", start: 150, end: 200 },
    ];

    // Cannot cross previous clip
    expect(
      clampSpanTrimStart(siblings[1]!, 20, siblings, {
        minFrame: 0,
        minDuration: 15,
        allowOverlap: false,
      }),
    ).toBe(40);

    // Cannot shrink below minDuration
    expect(
      clampSpanTrimStart(siblings[1]!, 115, siblings, {
        minFrame: 0,
        minDuration: 15,
        allowOverlap: false,
      }),
    ).toBe(105);

    // Cannot cross next clip
    expect(
      clampSpanTrimEnd(siblings[1]!, 170, siblings, {
        maxFrame: 300,
        minDuration: 15,
        allowOverlap: false,
      }),
    ).toBe(150);

    // Snaps fractional trim to whole frame
    expect(
      clampSpanTrimEnd(siblings[1]!, 132.6, siblings, {
        maxFrame: 300,
        minDuration: 15,
        allowOverlap: false,
      }),
    ).toBe(133);
  });

  it("formats timecodes accurately at 25fps and 30fps", () => {
    expect(formatTimecode(0, 25)).toBe("0:00");
    expect(formatTimecode(250, 25)).toBe("0:10");
    expect(formatTimecode(1500, 25)).toBe("1:00");
    expect(formatTimecode(1037, 25, true)).toBe("00:41:12");
    expect(formatTimecode(90, 30, true)).toBe("00:03:00");
  });

  it("spaces ruler ticks cleanly across zoom levels", () => {
    const zoomedOut = computeRulerTicks(2250, 25, 0.4);
    const majorOut = zoomedOut.filter((t) => !t.minor);
    expect(majorOut[0]).toEqual({ frame: 0, label: "0:00", minor: false });
    expect(majorOut[1]?.label).toBe("0:10");

    const zoomedIn = computeRulerTicks(500, 25, 4);
    const majorIn = zoomedIn.filter((t) => !t.minor);
    expect(majorIn[1]?.label).toBe("0:01");
  });

  it("clamps zoom factor to usable bounds", () => {
    expect(clampZoom(0.01)).toBe(0.2);
    expect(clampZoom(50)).toBe(12);
    expect(clampZoom(2.5)).toBe(2.5);
  });
});
