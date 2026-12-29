import { randomUUID } from "node:crypto";
import { rename } from "node:fs/promises";
import { join } from "node:path";
import { correctVoiceLines, findVoiceProblems, linesToRecord, placeVoice } from "@magpiecut/core";
import type { ClipId, Cut, NewVersion, VoiceCorrection, VoiceProblem } from "@magpiecut/core";
import { Effect } from "effect";
import { AudioProvider } from "./audio-provider.ts";
import { NoVoiceScript, VoiceLineRejected } from "./errors.ts";
import { makeWorkFolder, VOICE_FOLDER, writing } from "./project-folder.ts";

/** Each one is a process that uses a whole core. */
const LINES_AT_ONCE = 3;

export type VoiceOverOptions = {
  /** New texts for some lines. */
  readonly corrections?: ReadonlyArray<VoiceCorrection>;
  readonly cut: Cut;
  readonly newVersion: NewVersion;
  readonly onProgress?: (progress: { readonly done: number; readonly total: number }) => void;
  readonly projectFolder: string;
  readonly voiceId: string;
};

export type VoiceOver = {
  readonly cut: Cut;
  /** Lines that don't fit before the end of the film. */
  readonly problems: ReadonlyArray<VoiceProblem>;
  readonly recordedLineIds: ReadonlyArray<ClipId>;
};

/**
 * Records the lines that have no recording in this voice yet, except those the user has spoken, and
 * returns the version that plays them. Either every line is recorded or nothing is kept. Files of older versions stay.
 */
export const recordVoiceOver = Effect.fn("recordVoiceOver")(function* ({
  corrections = [],
  cut,
  newVersion,
  onProgress,
  projectFolder,
  voiceId,
}: VoiceOverOptions) {
  const provider = yield* AudioProvider;
  if (!cut.voiceScript?.length) {
    return yield* new NoVoiceScript({ message: "This film has no voice-over script." });
  }
  const script = yield* Effect.fromResult(correctVoiceLines(cut.voiceScript, corrections)).pipe(
    Effect.mapError(({ _tag, lineId }) =>
      _tag === "EmptyVoiceLine"
        ? new VoiceLineRejected({ lineId, message: "The line has no text.", reason: "empty" })
        : new VoiceLineRejected({
            lineId,
            message: "The line is not in this version.",
            reason: "unknown",
          }),
    ),
  );

  const lines = linesToRecord(script, voiceId);
  const folder = join(projectFolder, VOICE_FOLDER);
  const recordings = yield* Effect.scoped(
    Effect.gen(function* () {
      const workFolder = yield* makeWorkFolder(folder);
      let done = 0;
      onProgress?.({ done, total: lines.length });
      const spoken = yield* Effect.forEach(
        lines,
        Effect.fnUntraced(function* ({ id, text }) {
          const name = `${randomUUID()}.wav`;
          const { durationMs, use } = yield* provider
            .speak({ file: join(workFolder, name), text, voiceId })
            .pipe(
              Effect.catchTag("NothingSpoken", ({ message }) =>
                Effect.fail(
                  new VoiceLineRejected({ lineId: id, message, reason: "nothingSpoken" }),
                ),
              ),
            );
          done += 1;
          onProgress?.({ done, total: lines.length });
          return { durationMs, id, name, use };
        }),
        { concurrency: LINES_AT_ONCE },
      );
      for (const { name } of spoken) {
        yield* writing(() => rename(join(workFolder, name), join(folder, name)));
      }
      return new Map(
        spoken.map(({ durationMs, id, name, use }) => [
          id,
          { durationMs, path: `${VOICE_FOLDER}/${name}`, use, voiceId },
        ]),
      );
    }),
  );

  const placed = placeVoice(
    cut,
    script.map((line) => {
      const recording = recordings.get(line.id);
      return recording ? { ...line, recording } : line;
    }),
    newVersion,
  );
  return {
    cut: placed,
    problems: findVoiceProblems(placed, newVersion.frameRate),
    recordedLineIds: lines.map(({ id }) => id),
  } satisfies VoiceOver;
});
