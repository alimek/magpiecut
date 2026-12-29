import { diffCuts, framesToMs } from "@magpiecut/core";
import type {
  Brief,
  ClipId,
  Cut,
  CutEdit,
  FrameRate,
  MusicBrief,
  VideoClip,
} from "@magpiecut/core";
import type { Language, VoiceProblem } from "../api/contract.ts";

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
export function findVoiceProblems(
  cut: Cut,
  reportedProblems?: ReadonlyArray<VoiceProblem>,
): ReadonlyArray<VoiceProblem> {
  const filmEnd = cutDurationFrames(cut);
  const byId = new Map<ClipId, VoiceProblem>();
  for (const problem of reportedProblems ?? []) {
    byId.set(problem.clipId, problem);
  }
  const lines = cut.voice.length > 0 ? cut.voice : (cut.voiceScript ?? []);
  for (const line of lines) {
    const end = line.startFrame + line.durationFrames;
    if (end > filmEnd && !byId.has(line.id)) {
      byId.set(line.id, {
        clipId: line.id,
        kind: "truncated",
        overrunFrames: end - filmEnd,
      });
    }
  }
  return [...byId.values()];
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

export interface TimelineVideoSpan {
  readonly id: string;
  readonly start: number;
  readonly end: number;
}

/**
 * Translate a drag or edge-trim on the video track into a single `CutEdit`
 * (`Move` when order changed, `Trim` when duration/start changed).
 */
export function translateVideoEdit(
  currentVideo: ReadonlyArray<VideoClip>,
  nextSpans: ReadonlyArray<TimelineVideoSpan>,
  frameRate: FrameRate,
): CutEdit | null {
  const before = currentVideo.toSorted((a, b) => a.startFrame - b.startFrame);
  const after = nextSpans.toSorted((a, b) => a.start - b.start);

  if (before.length !== after.length) {
    return null;
  }

  // Check if order changed (Move)
  for (let i = 0; i < before.length; i += 1) {
    const b = before[i];
    const a = after[i];
    if (b && a && b.id !== a.id) {
      // Find which clip moved the furthest from its original slot
      let movedId: ClipId | null = null;
      let targetIndex = -1;
      let maxDist = 0;
      for (let newIdx = 0; newIdx < after.length; newIdx += 1) {
        const span = after[newIdx];
        if (!span) {
          continue;
        }
        const oldIdx = before.findIndex((clip) => clip.id === span.id);
        const dist = Math.abs(newIdx - oldIdx);
        if (dist > maxDist) {
          maxDist = dist;
          movedId = before[oldIdx]?.id ?? null;
          targetIndex = newIdx;
        }
      }
      if (movedId !== null && targetIndex >= 0) {
        return { _tag: "Move", id: movedId, index: targetIndex };
      }
    }
  }

  // Otherwise check if any clip's duration or start edge changed (Trim)
  for (const clip of before) {
    const span = after.find((item) => item.id === clip.id);
    if (!span) {
      continue;
    }
    const nextDuration = Math.max(1, Math.round(span.end - span.start));
    const deltaStart = Math.round(span.start) - clip.startFrame;
    if (nextDuration !== clip.durationFrames || deltaStart !== 0) {
      const nextSourceInMs = Math.max(
        0,
        Math.round(clip.sourceInMs + framesToMs(deltaStart, frameRate)),
      );
      return {
        _tag: "Trim",
        id: clip.id,
        sourceInMs: nextSourceInMs,
        durationFrames: nextDuration,
      };
    }
  }

  return null;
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
