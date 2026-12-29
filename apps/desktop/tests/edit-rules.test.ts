import { AssetId, ClipId, CutId, filmUse, macOSVoice } from "@magpiecut/core";
import type { Brief, Cut, UseTerms } from "@magpiecut/core";
import { Schema } from "effect";
import { describe, expect, it } from "vite-plus/test";
import { exportFileName } from "../src/main/film.ts";
import {
  buildExtendLastShotEdit,
  buildFramingEdit,
  computeChangedIds,
  describeCutContents,
  detectSystemLanguage,
  extractMusicKeywords,
  findCutVoiceProblems,
  findFilmLimit,
  findRegion,
  firstClearFrame,
  formatDurationMs,
  formatElapsedSeconds,
  pluralEn,
  pluralPl,
  plainReply,
  sortVoicesByQuality,
  translateVideoEdit,
  voiceLanguage,
} from "../src/renderer/rules/edit-rules.ts";

const asClip = Schema.decodeUnknownSync(ClipId);
const asAsset = Schema.decodeUnknownSync(AssetId);
const asCut = Schema.decodeUnknownSync(CutId);

const baseCut: Cut = {
  id: asCut("c1"),
  version: 1,
  createdAt: "2026-06-20T10:00:00Z",
  instruction: "First cut",
  scenes: [
    { id: asClip("sc1"), startFrame: 0, durationFrames: 100, name: "Intro", note: "Road" },
    { id: asClip("sc2"), startFrame: 100, durationFrames: 100, name: "End", note: "Camp" },
  ],
  video: [
    {
      id: asClip("v1"),
      startFrame: 0,
      durationFrames: 100,
      assetId: asAsset("a1"),
      label: "Road",
      sourceInMs: 0,
    },
    {
      id: asClip("v2"),
      startFrame: 100,
      durationFrames: 100,
      assetId: asAsset("a2"),
      label: "Camp",
      sourceInMs: 1000,
    },
  ],
  titles: [],
  graphics: [],
  voice: [
    {
      id: asClip("vo1"),
      startFrame: 150,
      durationFrames: 90,
      path: "voice/1.m4a",
      text: "Long closing line.",
    },
  ],
  music: [],
};

describe("pluralization and language detection", () => {
  it("handles Polish plural forms across 0, 1, few, teens, and 22+", () => {
    expect(pluralPl(0, "plik", "pliki", "plików")).toBe("plików");
    expect(pluralPl(1, "plik", "pliki", "plików")).toBe("plik");
    expect(pluralPl(2, "plik", "pliki", "plików")).toBe("pliki");
    expect(pluralPl(4, "plik", "pliki", "plików")).toBe("pliki");
    expect(pluralPl(5, "plik", "pliki", "plików")).toBe("plików");
    expect(pluralPl(12, "plik", "pliki", "plików")).toBe("plików");
    expect(pluralPl(14, "plik", "pliki", "plików")).toBe("plików");
    expect(pluralPl(22, "plik", "pliki", "plików")).toBe("pliki");
    expect(pluralPl(25, "plik", "pliki", "plików")).toBe("plików");
  });

  it("handles English plural forms", () => {
    expect(pluralEn(1, "file", "files")).toBe("file");
    expect(pluralEn(0, "file", "files")).toBe("files");
    expect(pluralEn(3, "file", "files")).toBe("files");
  });

  it("detects Polish or defaults to English", () => {
    expect(detectSystemLanguage(["pl-PL", "en-US"])).toBe("pl");
    expect(detectSystemLanguage(["en-GB", "pl"])).toBe("en");
    expect(detectSystemLanguage(["de-DE"])).toBe("en");
  });
});

describe("cut diffing, voice overflow, and timeline edit translation", () => {
  it("highlights changed clips and scenes without highlighting shifted-only items", () => {
    const revised: Cut = {
      ...baseCut,
      id: asCut("c2"),
      version: 2,
      video: [
        { ...baseCut.video[0]!, durationFrames: 80 },
        { ...baseCut.video[1]!, startFrame: 80 },
      ],
      scenes: [
        { ...baseCut.scenes[0]!, durationFrames: 80 },
        { ...baseCut.scenes[1]!, startFrame: 80 },
      ],
    };
    const result = computeChangedIds(baseCut, revised);
    expect(result.clipIds.has("v1")).toBe(true);
    expect(result.clipIds.has("v2")).toBe(false);
    expect(result.sceneIds.has("sc1")).toBe(true);
    expect(result.sceneIds.has("sc2")).toBe(false);
    expect(result.durationDeltaFrames).toBe(-20);
  });

  it("detects truncated voice lines and builds an extend-last-shot Trim edit", () => {
    const problems = findCutVoiceProblems(baseCut);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toEqual({
      _tag: "VoiceLineCutOff",
      lineId: "vo1",
      missingFrames: 40,
    });

    const edit = buildExtendLastShotEdit(baseCut, 40);
    expect(edit).toEqual({
      _tag: "Trim",
      id: "v2",
      sourceInMs: 1000,
      durationFrames: 140,
    });
  });

  it("moves the picked-up shot in either direction and removes it by ID", () => {
    const fps = { numerator: 25, denominator: 1 };
    for (const [id, index] of [
      ["v1", 1],
      ["v2", 0],
    ] as const) {
      expect(translateVideoEdit(baseCut.video, { action: "move", id, index }, fps)).toEqual({
        _tag: "Move",
        id,
        index,
      });
    }
    expect(translateVideoEdit(baseCut.video, { action: "remove", id: "v2" }, fps)).toEqual({
      _tag: "Remove",
      id: "v2",
    });
  });

  it("trims the source only at the left edge and skips unchanged edges", () => {
    const video = baseCut.video;
    const trim = (start: number, end: number) =>
      translateVideoEdit(
        video,
        { action: "trim", id: "v2", start, end },
        { numerator: 25, denominator: 1 },
      );
    expect(trim(100, 200)).toBeNull();
    expect(trim(100, 175)).toEqual({
      _tag: "Trim",
      id: "v2",
      sourceInMs: 1000,
      durationFrames: 75,
    });
    expect(trim(125, 200)).toEqual({
      _tag: "Trim",
      id: "v2",
      sourceInMs: 2000,
      durationFrames: 75,
    });
  });

  it("extracts music keywords from musicBrief or falls back to brief pace", () => {
    const brief: Brief = {
      prompt: "Trip",
      lengthSeconds: 60,
      aspectRatio: "16:9",
      pace: "calm",
      voiceLanguage: "en",
    };
    expect(
      extractMusicKeywords({ description: "Solo piano, warm strings", tempoBpm: 72 }, brief),
    ).toEqual(["Solo piano", "warm strings", "72 BPM"]);
    expect(extractMusicKeywords(undefined, brief)).toEqual([
      "ambient piano",
      "acoustic",
      "70–85 BPM",
    ]);
  });

  it("formats milliseconds as M:SS", () => {
    expect(formatDurationMs(72_000)).toBe("1:12");
    expect(formatDurationMs(9000)).toBe("0:09");
    expect(formatDurationMs(undefined)).toBe("0:00");
  });

  it("formats elapsed seconds as M:SS", () => {
    expect(formatElapsedSeconds(0)).toBe("0:00");
    expect(formatElapsedSeconds(9)).toBe("0:09");
    expect(formatElapsedSeconds(65)).toBe("1:05");
    expect(formatElapsedSeconds(-3)).toBe("0:00");
  });

  it("sorts voices by quality (premium -> enhanced -> standard) then name", () => {
    const sorted = sortVoicesByQuality([
      { id: "1", name: "Zofia", quality: "standard" },
      { id: "2", name: "Adam", quality: "enhanced" },
      { id: "3", name: "Ewa", quality: "premium" },
      { id: "4", name: "Anna", quality: "enhanced" },
    ]);
    expect(sorted.map((v) => v.name)).toEqual(["Ewa", "Adam", "Anna", "Zofia"]);
  });

  it("describes cut contents accurately", () => {
    expect(describeCutContents(baseCut)).toEqual({
      hasVoice: true,
      hasMusic: false,
      hasTitles: false,
      hasGraphics: false,
      hasUnrecordedScript: false,
    });
    const scriptedCut: Cut = {
      ...baseCut,
      voice: [],
      voiceScript: [{ id: asClip("s1"), startFrame: 0, durationFrames: 50, text: "Hello" }],
    };
    expect(describeCutContents(scriptedCut)).toEqual({
      hasVoice: false,
      hasMusic: false,
      hasTitles: false,
      hasGraphics: false,
      hasUnrecordedScript: true,
    });
  });

  it("names exported files after the film safely", () => {
    expect(exportFileName("Night check", 3, "mp4")).toBe("Night check v3.mp4");
    expect(exportFileName("Night check", 3, "davinci")).toBe("Night check v3 (DaVinci).fcpxml");
    expect(exportFileName("Night check", 3, "finalcut")).toBe("Night check v3 (Final Cut).fcpxml");
    expect(exportFileName("A/B:C", 1, "mp4")).toBe("A-B-C v1.mp4");
    expect(exportFileName("..hidden", 1, "mp4")).toBe("hidden v1.mp4");
    expect(exportFileName("   ", 2, "mp4")).toBe("Film v2.mp4");
  });
});

describe("framing", () => {
  const clip = { ...baseCut.video[1]!, framing: "fit" as const };

  it("changes the framing and leaves the footage of the shot", () => {
    expect(buildFramingEdit(clip, "fill")).toEqual({
      _tag: "Replace",
      id: "v2",
      source: { assetId: "a2", framing: "fill", label: "Camp", sourceInMs: 1000 },
    });
  });

  it("gives the choice back to the app", () => {
    expect(buildFramingEdit(clip, null)).toEqual({
      _tag: "Replace",
      id: "v2",
      source: { assetId: "a2", label: "Camp", sourceInMs: 1000 },
    });
  });
});

it("reads the region of a voice, and nothing from a tag that isn't one", () => {
  expect(findRegion("en-GB")).toBe("GB");
  expect(findRegion("en")).toBeNull();
  expect(findRegion("not a language")).toBeNull();
});

const spoken = (id: string, use?: UseTerms) => ({
  id: asClip(id),
  startFrame: 0,
  durationFrames: 10,
  text: id,
  recording: { durationMs: 400, path: `${id}.wav`, voiceId: "v", ...(use ? { use } : null) },
});

const limitOf = (lines: Array<ReturnType<typeof spoken>>, graphics: Cut["graphics"] = []) => {
  const voice = lines.map(({ recording, ...clip }) => ({ ...clip, path: recording.path }));
  const cut = { graphics, voice, voiceScript: lines };
  return findFilmLimit(cut, filmUse(cut));
};

describe("what keeps a film from being published", () => {
  const free: UseTerms = { allows: "anything" };
  const nonCommercial: UseTerms = { allows: "nonCommercial" };

  it("finds nothing when everything may be published", () => {
    expect(limitOf([spoken("a", free)])).toBeNull();
  });

  it("names only what is as strict as the whole film", () => {
    const map = { durationFrames: 10, id: asClip("g"), label: "Map", path: "g.png", startFrame: 0 };
    expect(
      limitOf([spoken("a", nonCommercial), spoken("b", macOSVoice.use), spoken("c", free)], [map]),
    ).toEqual({
      allows: "private",
      everyLine: false,
      lineIds: ["b"],
      lines: [2],
      macOSVoice: true,
      pictures: ["Map"],
    });
  });

  it("doesn't blame macOS for a recording that doesn't say", () => {
    expect(limitOf([spoken("a"), spoken("b", macOSVoice.use)])).toMatchObject({
      everyLine: true,
      lines: [1, 2],
      macOSVoice: false,
    });
  });
});

describe("the language of the voice-over", () => {
  it("follows the film, and the app until the film has one", () => {
    expect(voiceLanguage("pl-PL", "en")).toBe("pl-PL");
    expect(voiceLanguage("none", "pl")).toBe("pl");
    expect(voiceLanguage(undefined, "en")).toBe("en");
  });
});

describe("the frame that shows a selected shot", () => {
  const [first, second] = baseCut.video;

  it("waits for the opening and for the transition into the shot", () => {
    if (!first || !second) {
      throw new Error("The film needs two shots");
    }
    const entering = {
      ...second,
      transitionIn: { kind: "dissolve" as const, durationFrames: 15 },
    };
    const cut = { fadeInFrames: 24, video: [first, entering] };
    expect(firstClearFrame(cut, first)).toBe(first.startFrame + 24);
    expect(firstClearFrame(cut, entering)).toBe(entering.startFrame + 8);
    expect(firstClearFrame(cut, second)).toBe(second.startFrame);
  });
});

it("shows a reply without its Markdown", () => {
  expect(plainReply("## Done\n- **Road** first\n* `Camp` last\n2 * 3 * 4")).toBe(
    "Done\n• Road first\n• Camp last\n2 * 3 * 4",
  );
});
