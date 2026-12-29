import { diffCuts, sourceSpanMs, macOSVoice } from "@magpiecut/core";
import type {
  Brief,
  ClipId,
  Cut,
  CutEdit,
  FilmUse,
  FrameRate,
  JobEvent,
  MusicBrief,
  VideoClip,
} from "@magpiecut/core";

export type Language = "en" | "pl";
export type CutVoiceProblem = Extract<JobEvent, { _tag: "CutReady" }>["voiceProblems"][number];

/** Polish plural forms: 1 -> one, 2-4 (except 12-14) -> few, 0/5+ -> many. */
export function pluralPl(count: number, one: string, few: string, many: string): string {
  const abs = Math.abs(Math.trunc(count));
  if (abs === 1) {
    return one;
  }
  const mod10 = abs % 10;
  const mod100 = abs % 100;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    return few;
  }
  return many;
}

/** English plural helper. */
export function pluralEn(count: number, one: string, other: string): string {
  return Math.abs(count) === 1 ? one : other;
}

/** Pick initial UI language from browser/system locales: Polish if pl*, otherwise English. */
export function detectSystemLanguage(languages: ReadonlyArray<string>): Language {
  for (const lang of languages) {
    const normalized = lang.trim().toLowerCase();
    if (normalized === "pl" || normalized.startsWith("pl-")) {
      return "pl";
    }
    if (normalized === "en" || normalized.startsWith("en-")) {
      return "en";
    }
  }
  return "en";
}

export interface CutHighlightSet {
  readonly clipIds: ReadonlySet<string>;
  readonly sceneIds: ReadonlySet<string>;
  readonly durationDeltaFrames: number;
}

/**
 * Compute which clips and scenes changed compared to the previous version.
 * Only genuinely added or changed items highlight in orange; shifted-only items do not.
 */
export function computeChangedIds(
  previousCut: Cut | undefined,
  currentCut: Cut | undefined,
): CutHighlightSet {
  if (!previousCut || !currentCut || previousCut.id === currentCut.id) {
    return { clipIds: new Set(), sceneIds: new Set(), durationDeltaFrames: 0 };
  }
  const diff = diffCuts(previousCut, currentCut);
  const clipIds = new Set<string>();
  const sceneIds = new Set<string>();
  for (const change of diff.changes) {
    if (change._tag !== "Added" && change._tag !== "Changed") {
      continue;
    }
    if (change.track === "scenes") {
      sceneIds.add(change.after.id);
    } else {
      clipIds.add(change.after.id);
    }
  }
  return { clipIds, sceneIds, durationDeltaFrames: diff.durationDeltaFrames };
}

/** Total video duration of a cut in frames. */
export function cutDurationFrames(cut: Cut): number {
  return cut.video.reduce((end, clip) => Math.max(end, clip.startFrame + clip.durationFrames), 0);
}

/**
 * Find voice lines that run past the end of the film or were flagged by the backend.
 */
export function findCutVoiceProblems(
  cut: Cut,
  reportedProblems?: ReadonlyArray<CutVoiceProblem>,
): ReadonlyArray<CutVoiceProblem> {
  const filmEnd = cutDurationFrames(cut);
  const byId = new Map<ClipId, CutVoiceProblem>();
  for (const problem of reportedProblems ?? []) {
    byId.set(problem.lineId, problem);
  }
  const lines = cut.voice.length > 0 ? cut.voice : (cut.voiceScript ?? []);
  for (const line of lines) {
    const end = line.startFrame + line.durationFrames;
    if (end > filmEnd && !byId.has(line.id)) {
      byId.set(line.id, {
        _tag: "VoiceLineCutOff",
        lineId: line.id,
        missingFrames: end - filmEnd,
      });
    }
  }
  return [...byId.values()];
}

/**
 * The same shot with another framing. Null gives the choice back to the rules of the app. The
 * place, the length and the footage stay.
 */
export function buildFramingEdit(clip: VideoClip, framing: "fill" | "fit" | null): CutEdit {
  const { id, assetId, sourceInMs, label, livePart, subject, readableText } = clip;
  return {
    _tag: "Replace",
    id,
    source: {
      assetId,
      sourceInMs,
      label,
      ...(livePart && { livePart }),
      ...(subject && { subject }),
      ...(readableText !== undefined && { readableText }),
      ...(framing && { framing }),
    },
  };
}

/**
 * Build a `Trim` CutEdit that extends the last video shot enough to fit a truncated voice line.
 */
export function buildExtendLastShotEdit(cut: Cut, extraFrames: number): CutEdit | null {
  if (extraFrames <= 0 || cut.video.length === 0) {
    return null;
  }
  const sorted = cut.video.toSorted((a, b) => a.startFrame - b.startFrame);
  const last = sorted.at(-1);
  if (!last) {
    return null;
  }
  return {
    _tag: "Trim",
    id: last.id,
    sourceInMs: last.sourceInMs,
    durationFrames: last.durationFrames + extraFrames,
  };
}

export type VideoEdit =
  | { readonly action: "move"; readonly id: string; readonly index: number }
  | { readonly action: "remove"; readonly id: string }
  | { readonly action: "trim"; readonly id: string; readonly start: number; readonly end: number };

/** Use the picked-up shot, even when either neighbour could explain the same swap. */
export function translateVideoEdit(
  currentVideo: ReadonlyArray<VideoClip>,
  edit: VideoEdit,
  frameRate: FrameRate,
): CutEdit | null {
  const clip = currentVideo.find((item) => item.id === edit.id);
  if (!clip) {
    return null;
  }
  switch (edit.action) {
    case "move":
      return { _tag: "Move", id: clip.id, index: edit.index };
    case "remove":
      return { _tag: "Remove", id: clip.id };
    case "trim": {
      const delta = edit.start - clip.startFrame;
      const durationFrames = edit.end - edit.start;
      if (delta === 0 && durationFrames === clip.durationFrames) {
        return null;
      }
      return {
        _tag: "Trim",
        id: clip.id,
        sourceInMs: Math.max(0, Math.round(clip.sourceInMs + sourceSpanMs(clip, frameRate, delta))),
        durationFrames,
      };
    }
  }
}

/**
 * Extract concise music search keywords from the cut's musicBrief or film brief.
 */
export function extractMusicKeywords(
  musicBrief: MusicBrief | undefined,
  brief: Brief,
): ReadonlyArray<string> {
  const keywords: Array<string> = [];
  if (musicBrief) {
    const tokens = musicBrief.description
      .split(/[,.;:/]+/)
      .map((part) => part.trim())
      .filter((part) => part.length > 2);
    for (const token of tokens) {
      if (keywords.length < 4 && !keywords.includes(token)) {
        keywords.push(token);
      }
    }
    if (musicBrief.tempoBpm !== undefined) {
      keywords.push(`${musicBrief.tempoBpm} BPM`);
    }
  }
  if (keywords.length === 0) {
    if (brief.pace === "calm") {
      keywords.push("ambient piano", "acoustic", "70–85 BPM");
    } else if (brief.pace === "dynamic") {
      keywords.push("indie folk", "upbeat", "110–125 BPM");
    } else {
      keywords.push("rhythmic", "percussion", "120 BPM");
    }
  }
  return keywords;
}

/** Format milliseconds as M:SS. */
export function formatDurationMs(ms: number | undefined): string {
  if (ms === undefined || ms < 0) {
    return "0:00";
  }
  const totalSeconds = Math.max(0, Math.round(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

/** Format frames as M:SS. */
export function formatFramesShort(frames: number, fps: number): string {
  const safeFps = Math.max(1, Math.round(fps));
  const totalSeconds = Math.max(0, Math.round(frames / safeFps));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

/** Format elapsed seconds as M:SS. */
export function formatElapsedSeconds(seconds: number): string {
  const clamped = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${minutes}:${String(secs).padStart(2, "0")}`;
}

export interface RevisionSuggestionTemplates {
  readonly shortenScene: (name: string) => string;
  readonly shorterOverall: string;
  readonly fasterPace: string;
  readonly slowerPace: string;
}

/**
 * Build revision suggestions grounded in this cut's actual scenes and duration.
 */
export function buildRevisionSuggestions(
  cut: Cut,
  fps: number,
  templates: RevisionSuggestionTemplates,
): ReadonlyArray<string> {
  const out: Array<string> = [];
  const totalSeconds = cutDurationFrames(cut) / Math.max(1, fps);
  const firstScene = cut.scenes[0];

  if (firstScene && firstScene.durationFrames / Math.max(1, fps) >= 8) {
    out.push(templates.shortenScene(firstScene.name));
  }
  if (totalSeconds >= 40) {
    out.push(templates.shorterOverall);
  }
  if (out.length < 2 && cut.video.length >= 3) {
    out.push(templates.fasterPace);
  }
  if (out.length < 2) {
    out.push(templates.slowerPace);
  }
  return out.slice(0, 2);
}

const VOICE_QUALITY_RANK: Record<string, number> = {
  premium: 0,
  enhanced: 1,
  standard: 2,
};

/** Sort voices so highest quality (premium -> enhanced -> standard) appear first. */
export function sortVoicesByQuality<T extends { readonly name: string; readonly quality: string }>(
  voices: ReadonlyArray<T>,
): ReadonlyArray<T> {
  return voices.toSorted((a, b) => {
    const rankA = VOICE_QUALITY_RANK[a.quality] ?? 9;
    const rankB = VOICE_QUALITY_RANK[b.quality] ?? 9;
    if (rankA !== rankB) {
      return rankA - rankB;
    }
    return a.name.localeCompare(b.name);
  });
}

export interface CutContents {
  readonly hasVoice: boolean;
  readonly hasMusic: boolean;
  readonly hasTitles: boolean;
  readonly hasGraphics: boolean;
  readonly hasUnrecordedScript: boolean;
}

/** Describe what tracks a cut actually contains so Export & Edit never promise absent tracks. */
export function describeCutContents(cut: Cut): CutContents {
  const hasVoice = cut.voice.length > 0;
  const hasMusic = cut.music.length > 0;
  const hasTitles = cut.titles.length > 0;
  const hasGraphics = cut.graphics.length > 0;
  const hasUnrecordedScript = Boolean(cut.voiceScript && cut.voiceScript.length > 0 && !hasVoice);
  return { hasVoice, hasMusic, hasTitles, hasGraphics, hasUnrecordedScript };
}

/** The region code of a language tag, such as `GB`. The tags come from macOS, so any text is safe. */
export function findRegion(languageTag: string): string | null {
  try {
    return new Intl.Locale(languageTag).region ?? null;
  } catch {
    return null;
  }
}

/** What keeps a film from being published, or from earning money. */
export interface FilmLimit {
  readonly allows: Exclude<FilmUse["allows"], "anything">;
  /** Places on the list of lines, from 1. Only the lines as strict as the whole film. */
  readonly lines: ReadonlyArray<number>;
  readonly lineIds: ReadonlyArray<ClipId>;
  readonly everyLine: boolean;
  readonly macOSVoice: boolean;
  /** Names of the pictures as strict as the whole film. */
  readonly pictures: ReadonlyArray<string>;
}

/** A line or a picture without terms counts as private, as in `filmUse`. */
export function findFilmLimit(
  cut: Pick<Cut, "graphics" | "voice" | "voiceScript">,
  { allows, limitedGraphicIds, limitedLineIds }: FilmUse,
): FilmLimit | null {
  if (allows === "anything") {
    return null;
  }
  const script = cut.voiceScript ?? [];
  const terms = new Map(script.map(({ id, recording }) => [id, recording?.use]));
  const order = (cut.voiceScript ?? cut.voice).map(({ id }) => id);
  const lineIds = limitedLineIds
    .filter((id) => (terms.get(id)?.allows ?? "private") === allows)
    .toSorted((a, b) => order.indexOf(a) - order.indexOf(b));
  return {
    allows,
    everyLine: lineIds.length > 1 && lineIds.length === order.length,
    lines: lineIds.map((id) => order.indexOf(id) + 1),
    lineIds,
    macOSVoice:
      lineIds.length > 0 &&
      lineIds.every((id) => terms.get(id)?.termsUrl === macOSVoice.use.termsUrl),
    pictures: cut.graphics.flatMap(({ id, label, use }) =>
      limitedGraphicIds.includes(id) && (use?.allows ?? "private") === allows ? [label] : [],
    ),
  };
}
