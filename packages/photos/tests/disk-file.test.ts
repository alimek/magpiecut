import { describe, expect, it } from "vite-plus/test";
import { breaksOffBefore, videoFacts } from "../src/disk-file.ts";

const stream = {
  avg_frame_rate: "30/1",
  codec_type: "video",
  duration: 4,
  height: 1080,
  r_frame_rate: "30/1",
  width: 1920,
};

describe("reading a video file from disk", () => {
  it("swaps width and height of a video filmed upright", () => {
    const upright = { ...stream, side_data_list: [{ rotation: -90 }] };

    expect(videoFacts({ streams: [upright] })).toMatchObject({ height: 1920, width: 1080 });
    expect(videoFacts({ streams: [stream] })).toMatchObject({ height: 1080, width: 1920 });
  });

  it("uses the intended frame rate when a phone recorded unevenly", () => {
    const uneven = { ...stream, avg_frame_rate: "71940/2399", r_frame_rate: "30/1" };

    expect(videoFacts({ streams: [uneven] })?.frameRate).toEqual({ denominator: 1, numerator: 30 });
  });

  it("uses the average frame rate when the intended one is far off", () => {
    const misleading = { ...stream, avg_frame_rate: "25/1", r_frame_rate: "600/1" };

    expect(videoFacts({ streams: [misleading] })?.frameRate).toEqual({
      denominator: 1,
      numerator: 25,
    });
  });

  it("does not take a song with a cover for a video", () => {
    const cover = { ...stream, disposition: { attached_pic: 1 } };

    expect(videoFacts({ streams: [{ codec_type: "audio" }, cover] })).toBeUndefined();
  });

  it("prefers the capture date the camera wrote, and ignores an unset clock", () => {
    const creationDate = "com.apple.quicktime.creationdate";
    const tags = {
      [creationDate]: "2026-05-01T12:00:00+0200",
      creation_time: "2026-06-09T08:00:00.000000Z",
    };
    const unset = { creation_time: "1904-01-01T00:00:00.000000Z" };

    expect(videoFacts({ format: { tags }, streams: [stream] })?.capturedAt).toBe(
      "2026-05-01T10:00:00.000Z",
    );
    expect(videoFacts({ format: { tags: unset }, streams: [stream] })).not.toHaveProperty(
      "capturedAt",
    );
  });

  it("keeps a camera clock without a time zone separate from an instant", () => {
    const tags = { "com.apple.quicktime.creationdate": "2026-03-02T07:15:00" };
    expect(videoFacts({ format: { tags }, streams: [stream] })?.cameraTime).toBe(
      "2026-03-02 07:15:00",
    );
  });

  it("reads the place, also south and west", () => {
    const tags = { "com.apple.quicktime.location.ISO6709": "-10.5000-020.2500+012.000/" };

    expect(videoFacts({ format: { tags }, streams: [stream] })?.location).toEqual({
      latitude: -10.5,
      longitude: -20.25,
    });
  });
});

const frames = (from: number, to: number) => ({
  packets: Array.from({ length: (to - from) * 25 }, (_, index) => ({
    duration_time: 0.04,
    pts_time: from + index * 0.04,
  })),
});

describe("finding a video that breaks off", () => {
  it("finds a shot that needs more than the file has", () => {
    expect(breaksOffBefore(5000, frames(0, 3))).toBe(true);
    expect(breaksOffBefore(5000, { packets: [] })).toBe(true);
    expect(breaksOffBefore(5000, frames(4, 5))).toBe(false);
  });

  it("allows for the last frames of a shot, which nobody would miss", () => {
    expect(breaksOffBefore(5300, frames(4, 5))).toBe(false);
  });

  it("knows that one frame of a still screen can last for seconds", () => {
    expect(breaksOffBefore(9000, { packets: [{ duration_time: 7, pts_time: 2 }] })).toBe(false);
  });
});
