import { Result, Schema } from "effect";
import { filmLengthFrames } from "./cut-rules.ts";
import type { NewVersion } from "./cut-rules.ts";
import { ClipId, OWN_VOICE_ID } from "./cut.ts";
import type { Cut, VoiceClip, VoiceLine, VoiceRecording } from "./cut.ts";
import type { FrameRate } from "./media.ts";
import { UseTerms } from "./voice.ts";

type Script = ReadonlyArray<VoiceLine>;

export type VoiceCorrection = Pick<VoiceLine, "id" | "text">;
export type VoiceCorrectionError =
  | { readonly _tag: "EmptyVoiceLine"; readonly lineId: ClipId }
  | { readonly _tag: "UnknownVoiceLine"; readonly lineId: ClipId };

/** A recorded line that the end of the film cuts off, or that has no time left at all. */
export type VoiceProblem = {
  readonly _tag: "VoiceLineCutOff" | "VoiceLineLeftOut";
  readonly lineId: ClipId;
  /** How much of the recording can't be heard. */
  readonly missingFrames: number;
};

/** Rounded up, so the last sound of a line is never lost. */
export const recordedFrames = (
  { durationMs }: Pick<VoiceRecording, "durationMs">,
  { denominator, numerator }: FrameRate,
): number => Math.max(1, Math.ceil((durationMs * numerator) / (1000 * denominator)));

/** Changes the text of some lines. A line whose text really changes loses its recording. */
export const correctVoiceLines = (
  script: Script,
  corrections: ReadonlyArray<VoiceCorrection>,
): Result.Result<Script, VoiceCorrectionError> => {
  const lines = new Map(script.map((line) => [line.id, line]));
  for (const { id, text } of corrections) {
    const line = lines.get(id);
    if (!line) {
      return Result.fail({ _tag: "UnknownVoiceLine", lineId: id });
    }
    if (text.trim() === "") {
      return Result.fail({ _tag: "EmptyVoiceLine", lineId: id });
    }
    if (text !== line.text) {
      const { recording: _outdated, ...rest } = line;
      lines.set(id, { ...rest, text });
    }
  }
  return Result.succeed([...lines.values()]);
};

/**
 * Another voice means recording everything again, so a film never changes its narrator halfway.
 * Lines the user has spoken stay: only they can record them again.
 */
export const linesToRecord = (script: Script, voiceId: string): Script =>
  script.filter(
    ({ recording }) => recording?.voiceId !== voiceId && recording?.voiceId !== OWN_VOICE_ID,
  );

/** Gives one line a recording, or takes it away. Nothing when the script has no such line. */
export const setRecording = (
  script: Script,
  lineId: ClipId,
  recording?: VoiceRecording,
): Script | undefined =>
  script.some(({ id }) => id === lineId)
    ? script.map((line) => {
        const { recording: _old, ...rest } = line;
        return line.id === lineId ? { ...rest, ...(recording && { recording }) } : line;
      })
    : undefined;

/** What the narration of a whole film allows: as much as its strictest line does. */
export const NarrationUse = Schema.Struct({
  allows: UseTerms.fields.allows,
  /** What has to be written next to the published film. */
  credits: Schema.Array(Schema.String),
  /** The lines that don't allow everything. Record them in another voice to lift the limit. */
  limitedLineIds: Schema.Array(ClipId),
});
export type NarrationUse = typeof NarrationUse.Type;

const STRICTEST_FIRST = ["private", "nonCommercial", "anything"] as const;

/** Looks only at the lines that play. A recording that doesn't say is for private use. */
export const narrationUse = ({
  voice,
  voiceScript = [],
}: Pick<Cut, "voice" | "voiceScript">): NarrationUse => {
  const terms = new Map(voiceScript.map(({ id, recording }) => [id, recording?.use]));
  const lines = voice.map(({ id }) => ({ id, use: terms.get(id) ?? { allows: "private" } }));
  return {
    allows:
      STRICTEST_FIRST.find((allows) => lines.some(({ use }) => use.allows === allows)) ??
      "anything",
    credits: [...new Set(lines.flatMap(({ use }) => ("credit" in use ? [use.credit] : [])))],
    limitedLineIds: lines.filter(({ use }) => use.allows !== "anything").map(({ id }) => id),
  };
};

export const FilmUse = Schema.Struct({
  ...NarrationUse.fields,
  limitedGraphicIds: Schema.Array(ClipId),
});
export type FilmUse = typeof FilmUse.Type;

/** As for narration, an older graphic without terms is private. Users supply rights for imported music. */
export function filmUse(
  cut: Pick<Cut, "graphics" | "voice" | "voiceScript"> & Partial<Pick<Cut, "music">>,
): FilmUse {
  const narration = narrationUse(cut);
  const music = cut.music?.[0]?.use;
  const pictures = cut.graphics.map(({ id, use }) => ({
    id,
    allows: use?.allows ?? "private",
    credit: use?.credit,
  }));
  return {
    ...narration,
    allows:
      STRICTEST_FIRST.find(
        (level) =>
          level === narration.allows ||
          level === music?.allows ||
          pictures.some((picture) => picture.allows === level),
      ) ?? "private",
    credits: [
      ...new Set([
        ...narration.credits,
        ...(music?.credit ? [music.credit] : []),
        ...pictures.flatMap(({ credit }) => (credit ? [credit] : [])),
      ]),
    ],
    limitedGraphicIds: pictures.filter(({ allows }) => allows !== "anything").map(({ id }) => id),
  };
}

/** Each line starts where it should, or as soon as the line before it has ended. */
const startTimes = (script: Script, frameRate: FrameRate) => {
  let free = 0;
  return script
    .toSorted((a, b) => a.startFrame - b.startFrame)
    .map((line) => {
      const durationFrames = line.recording
        ? recordedFrames(line.recording, frameRate)
        : line.durationFrames;
      const startFrame = Math.max(free, line.startFrame);
      free = startFrame + durationFrames;
      return { durationFrames, line, startFrame };
    });
};

/** Turns the recorded lines of a script into clips that don't overlap and end with the film. */
export const layVoice = (
  script: Script,
  filmFrames: number,
  frameRate: FrameRate,
): ReadonlyArray<VoiceClip> =>
  startTimes(script, frameRate).flatMap(({ durationFrames, line, startFrame }) =>
    line.recording && startFrame < filmFrames
      ? [
          {
            durationFrames: Math.min(durationFrames, filmFrames - startFrame),
            id: line.id,
            path: line.recording.path,
            startFrame,
            text: line.text,
          },
        ]
      : [],
  );

/** Works for any version, also after an edit has made the film shorter. */
export const findVoiceProblems = (
  { voice, voiceScript = [] }: Pick<Cut, "voice" | "voiceScript">,
  frameRate: FrameRate,
): ReadonlyArray<VoiceProblem> => {
  const clips = new Map(voice.map((clip) => [clip.id, clip]));
  return voiceScript.flatMap(({ id, recording }) => {
    const clip = clips.get(id);
    const missingFrames = recording
      ? recordedFrames(recording, frameRate) - (clip?.durationFrames ?? 0)
      : 0;
    return missingFrames > 0
      ? [{ _tag: clip ? "VoiceLineCutOff" : "VoiceLineLeftOut", lineId: id, missingFrames }]
      : [];
  });
};

/**
 * Makes the version of a cut that plays the recordings in `script`. Titles that start together
 * with a line stay with it. Use `findVoiceProblems` to see which lines don't fit.
 */
export const placeVoice = (
  cut: Cut,
  script: Script,
  { frameRate, ...version }: NewVersion,
): Cut => {
  const filmFrames = filmLengthFrames(cut);
  const before = new Map(cut.voice.map((clip) => [clip.id, clip.startFrame]));
  const times = startTimes(script, frameRate);
  const moves = new Map<number, number>();
  for (const { line, startFrame } of times) {
    const old = before.get(line.id) ?? line.startFrame;
    if (!moves.has(old)) {
      moves.set(old, startFrame);
    }
  }
  return {
    ...cut,
    ...version,
    titles: cut.titles.map((title) => {
      const startFrame = moves.get(title.startFrame) ?? title.startFrame;
      return startFrame < filmFrames
        ? {
            ...title,
            durationFrames: Math.min(title.durationFrames, filmFrames - startFrame),
            startFrame,
          }
        : title;
    }),
    voice: layVoice(script, filmFrames, frameRate),
    voiceScript: times.map(({ durationFrames, line }) => ({ ...line, durationFrames })),
  };
};
