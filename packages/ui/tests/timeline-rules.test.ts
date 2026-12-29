import { describe, expect, it } from "vite-plus/test";
import {
  clampZoom,
  clipsToDraw,
  computeRulerTicks,
  formatTimecode,
  frameToPixel,
  pixelToFrame,
  snapFrame,
} from "../src/rules/timeline.ts";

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

  it("draws the clips in view, the ones in use and the nearest on each side", () => {
    const clips = [4, 0, 2, 1, 3, 6, 5].map((n) => ({
      end: n * 100 + 100,
      id: `shot-${n}`,
      start: n * 100,
    }));
    const drawn = (...inUse: Array<string | null>) =>
      clipsToDraw(clips, 250, 400, inUse).map((clip) => clip.id);

    expect(drawn(null)).toEqual(["shot-4", "shot-2", "shot-1", "shot-3"]);
    expect(drawn("shot-6")).toContain("shot-6");
  });
});
