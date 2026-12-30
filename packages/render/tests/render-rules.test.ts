import { AssetId, ClipId, titlePlacement } from "@magpiecut/core";
import type { FrameRate, MusicClip, ResolvedMedia, VideoClip, VoiceClip } from "@magpiecut/core";
import { Effect } from "effect";
import { describe, expect, it } from "vite-plus/test";
import { resolveGeneratedMediaPath } from "../src/render/paths.ts";
import {
  DEFAULT_DUCKING_CONFIG,
  computeCutDurationFrames,
  computeMusicDuckingFactor,
  computeMusicVolumeAtFrame,
  dbToLinearGain,
  needsStillConversion,
  resolveVideoMomentAtFrame,
  titleMotion,
  shotGain,
  soundTrack,
  transitionAt,
} from "../src/rules.ts";

const pal: FrameRate = { denominator: 1, numerator: 25 };
const ntsc: FrameRate = { denominator: 1001, numerator: 30_000 };

const clipA = AssetId.make("clip-a");
const photoB = AssetId.make("photo-b");

const videoMedia: ResolvedMedia = {
  assetId: clipA,
  durationMs: 10_000,
  frameRate: { denominator: 1, numerator: 60 },
  hasAudio: true,
  height: 1080,
  path: "/project/media/clip-a.mov",
  width: 1920,
};

const stillMedia: ResolvedMedia = {
  assetId: photoB,
  hasAudio: false,
  height: 3000,
  path: "/project/media/photo-b.jpg",
  width: 2000,
};

const mediaMap = new Map<AssetId, ResolvedMedia>([
  [clipA, videoMedia],
  [photoB, stillMedia],
]);

describe("resolving which source moment is on screen at a frame", () => {
  const video: ReadonlyArray<VideoClip> = [
    {
      assetId: clipA,
      durationFrames: 50,
      id: ClipId.make("v1"),
      label: "Opening shot",
      sourceInMs: 2000,
      startFrame: 0,
    },
    {
      assetId: photoB,
      durationFrames: 40,
      id: ClipId.make("v2"),
      label: "Still photo",
      sourceInMs: 0,
      startFrame: 50,
    },
  ];

  it("maps a timeline frame into the video clip's source time using sourceInMs", () => {
    const start = resolveVideoMomentAtFrame({ video }, mediaMap, pal, 0);
    expect(start).toMatchObject({
      clipFrame: 0,
      kind: "video",
      sourceTimeMs: 2000,
      trimBeforeFrames: 50,
    });

    // 25 frames into a 25fps clip = +1000ms from sourceInMs (2000ms -> 3000ms).
    const mid = resolveVideoMomentAtFrame({ video }, mediaMap, pal, 25);
    expect(mid).toMatchObject({
      clipFrame: 25,
      kind: "video",
      sourceTimeMs: 3000,
      trimBeforeFrames: 50,
    });
  });

  it("samples consecutive high-rate frames and crossfades sound across the edit", () => {
    const slow = { ...video[0]!, speedPercent: 25, sourceInMs: 1001 };
    const film = { numerator: 30, denominator: 1 };
    const at = (frame: number) =>
      resolveVideoMomentAtFrame({ video: [slow] }, mediaMap, film, frame)?.sourceTimeMs;
    expect(at(0)).toBe(1001);
    expect(at(1)).toBeCloseTo(1001 + 1000 / 120);
    const transitionIn = { kind: "dissolve" as const, durationFrames: 9 };
    const shot = video[0]!;
    const next = { ...shot, transitionIn };
    for (let i = -4; i <= 4; i++) {
      const incoming = shotGain(next, i, undefined);
      expect(incoming + shotGain(shot, shot.durationFrames + i, transitionIn)).toBeCloseTo(1);
      expect(transitionAt(next, i).opacity).toBeCloseTo(incoming);
    }
    const sound = { gainDb: 6, muted: false, fadeInFrames: 5, fadeOutFrames: 5 };
    expect(shotGain({ ...slow, sound }, 0, undefined)).toBe(0);
    expect(shotGain({ ...slow, sound }, 4, undefined)).toBeCloseTo(2, 2);
    expect(shotGain({ ...slow, sound: { ...sound, muted: true } }, 4, undefined)).toBe(0);
    expect(shotGain({ ...slow, sound }, 49, undefined)).toBe(0);
  });

  it("silences Live Photos and shots at a changed speed until somebody sets their sound", () => {
    const shot = video[0]!;
    const live = { ...shot, livePart: "video" as const };
    const sound = { gainDb: 0, muted: false, fadeInFrames: 0, fadeOutFrames: 0 };
    expect(shotGain(shot, 10, undefined)).toBe(1);
    for (const quiet of [live, { ...shot, speedPercent: 50 }, { ...live, speedPercent: 50 }]) {
      expect(shotGain(quiet, 10, undefined)).toBe(0);
      expect(shotGain({ ...quiet, sound }, 10, undefined)).toBe(1);
    }
  });

  it("handles fractional NTSC frame rates accurately", () => {
    const moment = resolveVideoMomentAtFrame({ video }, mediaMap, ntsc, 30);
    expect(moment?.kind).toBe("video");
    expect(moment?.sourceTimeMs).toBeCloseTo(3001, 2);
    expect(moment?.trimBeforeFrames).toBe(60);
  });

  it("identifies still photos with sourceTimeMs 0", () => {
    const still = resolveVideoMomentAtFrame({ video }, mediaMap, pal, 60);
    expect(still).toMatchObject({
      clipFrame: 10,
      kind: "still",
      sourceTimeMs: 0,
      trimBeforeFrames: 0,
    });
  });

  it("returns undefined outside the cut's range", () => {
    expect(resolveVideoMomentAtFrame({ video }, mediaMap, pal, -1)).toBeUndefined();
    expect(resolveVideoMomentAtFrame({ video }, mediaMap, pal, 90)).toBeUndefined();
  });

  it("ends the film at the last video clip even when music runs longer", () => {
    const duration = computeCutDurationFrames({ video });
    expect(duration).toBe(90);
  });
});

describe("title timing", () => {
  it("counts the fades from the first and last visible frames", () => {
    const clip = { style: "opening", durationFrames: 100 } as const;
    const opening = (frame: number) => titleMotion(clip, frame, 25);
    expect(opening(0)).toEqual({ opacity: 0, scale: 1.04 });
    expect(opening(10).opacity).toBeCloseTo(0.5);
    expect(opening(20)).toEqual({ opacity: 1, scale: 1 });
    expect(opening(84).opacity).toBe(1);
    expect(opening(99).opacity).toBe(0);
  });

  it("rounds a caption fade to whole frames and keeps the words still", () => {
    const caption = { style: "subtitle", durationFrames: 60 } as const;
    expect(titleMotion(caption, 3, 25).opacity).toBeCloseTo(0.5);
    expect(titleMotion(caption, 3, 25).scale).toBe(1);
    expect(titleMotion(caption, 6, 25).opacity).toBe(1);
    expect(titleMotion(caption, 56, 25).opacity).toBeCloseTo(0.5);
  });

  it("leaves at least half of a short title fully visible, down to one frame", () => {
    for (const durationFrames of [1, 2, 3, 4, 8, 15, 30]) {
      const clip = { style: "closing", durationFrames } as const;
      const frames = Array.from({ length: durationFrames }, (_, frame) =>
        titleMotion(clip, frame, 30),
      );
      expect(frames.filter(({ opacity }) => opacity === 1).length).toBeGreaterThanOrEqual(
        durationFrames / 2,
      );
    }
  });
});

describe("ducking music under voice", () => {
  const voice: ReadonlyArray<VoiceClip> = [
    {
      durationFrames: 50,
      id: ClipId.make("vo1"),
      path: "voice/line1.wav",
      startFrame: 50,
      text: "Hello world",
    },
  ];

  const musicClip: MusicClip = {
    durationFrames: 200,
    gainDb: -6,
    id: ClipId.make("m1"),
    path: "music/theme.mp3",
    startFrame: 0,
    title: "Theme",
  };

  it("keeps music at full level away from voice and drops it during voice", () => {
    const fullFactor = computeMusicDuckingFactor(10, voice, pal);
    const duckedFactor = computeMusicDuckingFactor(75, voice, pal);
    const expectedDuck = dbToLinearGain(DEFAULT_DUCKING_CONFIG.duckGainDb);

    expect(fullFactor).toBe(1);
    expect(duckedFactor).toBeCloseTo(expectedDuck, 6);

    const fullVol = computeMusicVolumeAtFrame(musicClip, 20, voice, pal);
    const duckedVol = computeMusicVolumeAtFrame(musicClip, 75, voice, pal);
    expect(fullVol).toBeCloseTo(dbToLinearGain(-6), 6);
    expect(duckedVol).toBeCloseTo(dbToLinearGain(-6 + DEFAULT_DUCKING_CONFIG.duckGainDb), 6);
  });

  it("ramps smoothly down before voice starts and smoothly back up after voice ends", () => {
    // At 25fps, attack is ~6 frames (frames 44..49), release is ~15 frames (frames 100..114).
    const attackSamples = [43, 45, 47, 49, 50].map((f) => computeMusicDuckingFactor(f, voice, pal));
    for (let i = 1; i < attackSamples.length; i += 1) {
      expect(attackSamples[i]).toBeLessThanOrEqual(attackSamples[i - 1]!);
    }
    expect(attackSamples[0]).toBe(1);
    expect(attackSamples.at(-1)).toBeCloseTo(dbToLinearGain(DEFAULT_DUCKING_CONFIG.duckGainDb), 6);

    const releaseSamples = [99, 102, 106, 110, 116].map((f) =>
      computeMusicDuckingFactor(f, voice, pal),
    );
    for (let i = 1; i < releaseSamples.length; i += 1) {
      expect(releaseSamples[i]).toBeGreaterThanOrEqual(releaseSamples[i - 1]!);
    }
    expect(releaseSamples.at(-1)).toBe(1);
  });

  it("avoids pumping back to full volume during a short gap between two voice clips", () => {
    const twoLines: ReadonlyArray<VoiceClip> = [
      {
        durationFrames: 30,
        id: ClipId.make("vo1"),
        path: "voice/1.wav",
        startFrame: 40,
        text: "First line",
      },
      {
        durationFrames: 30,
        id: ClipId.make("vo2"),
        path: "voice/2.wav",
        startFrame: 78,
        text: "Second line",
      },
    ];

    // Gap is only 8 frames (70..77), shorter than release + attack.
    for (let f = 70; f < 78; f += 1) {
      expect(computeMusicDuckingFactor(f, twoLines, pal)).toBeLessThan(0.9);
    }
  });

  it("fades music out smoothly at the film end when music runs past the last video clip", () => {
    const filmEnd = 100;
    const mid = computeMusicVolumeAtFrame(musicClip, 50, [], pal, DEFAULT_DUCKING_CONFIG, filmEnd);
    const fading = computeMusicVolumeAtFrame(
      musicClip,
      96,
      [],
      pal,
      DEFAULT_DUCKING_CONFIG,
      filmEnd,
    );
    const lastFrame = computeMusicVolumeAtFrame(
      musicClip,
      99,
      [],
      pal,
      DEFAULT_DUCKING_CONFIG,
      filmEnd,
    );
    const pastEnd = computeMusicVolumeAtFrame(
      musicClip,
      100,
      [],
      pal,
      DEFAULT_DUCKING_CONFIG,
      filmEnd,
    );

    expect(mid).toBeCloseTo(dbToLinearGain(-6), 6);
    expect(fading).toBeLessThan(mid);
    expect(fading).toBeGreaterThan(lastFrame);
    expect(lastFrame).toBeGreaterThan(0);
    expect(pastEnd).toBe(0);
  });
});

describe("detecting stills that need conversion for Chromium", () => {
  it("flags HEIC/HEIF, TIFF, and camera RAW files regardless of case", () => {
    for (const file of [
      "IMG_0001.HEIC",
      "photo.heif",
      "scan.tiff",
      "scan.TIF",
      "raw.DNG",
      "camera.cr3",
      "sony.ARW",
      "nikon.nef",
    ]) {
      expect(needsStillConversion(file)).toBe(true);
    }
  });

  it("leaves Chromium-native images and videos unconverted", () => {
    for (const file of ["photo.jpg", "photo.JPEG", "graphic.png", "still.webp", "clip.mov"]) {
      expect(needsStillConversion(file)).toBe(false);
    }
  });
});

it("plays the first sound track that can be read", () => {
  expect(soundTrack(["aac", "unknown"])).toBe(0);
  expect(soundTrack(["unknown", "aac"])).toBe(1);
  expect(soundTrack(["unknown"])).toBeUndefined();
});

it("places titles in the spare margin or away from a low subject", () => {
  expect(titlePlacement({ width: 1, height: 0.6, focusY: 0.9 })).toBe("bottom");
  expect(titlePlacement({ width: 0.4, height: 1, focusY: 0.5 })).toBe("side");
  expect(titlePlacement({ width: 1, height: 1, focusY: 0.8 })).toBe("top");
});

describe("resolving generated media paths safely inside a project folder", () => {
  it("resolves normal relative paths inside the project folder", () => {
    const resolved = Effect.runSync(resolveGeneratedMediaPath("/films/holiday", "voice/line1.wav"));
    expect(resolved).toBe("/films/holiday/voice/line1.wav");
  });

  it("rejects path traversal and absolute paths", () => {
    for (const badPath of ["../secret.wav", "/etc/passwd", "", "voice/../../outside.mp3"]) {
      const exit = Effect.runSyncExit(resolveGeneratedMediaPath("/films/holiday", badPath));
      expect(exit._tag).toBe("Failure");
    }
  });
});
