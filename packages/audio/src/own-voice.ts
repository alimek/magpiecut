import { randomUUID } from "node:crypto";
import { rename, writeFile } from "node:fs/promises";
import { extname, join } from "node:path";
import { findVoiceProblems, OWN_VOICE_ID, placeVoice, setRecording } from "@magpiecut/core";
import type { ClipId, Cut, NewVersion } from "@magpiecut/core";
import { Effect } from "effect";
import { AudioProvider } from "./audio-provider.ts";
import { NoVoiceScript, VoiceFileUnusable, VoiceLineRejected } from "./errors.ts";
import { MUSIC_EXTENSIONS } from "./music.ts";
import { makeWorkFolder, VOICE_FOLDER, writing } from "./project-folder.ts";
import type { VoiceOver } from "./voice-over.ts";

/** For the window that picks the file. */
export const VOICE_EXTENSIONS = MUSIC_EXTENSIONS;
const accepted: ReadonlySet<string> = new Set(VOICE_EXTENSIONS.map((ending) => `.${ending}`));

export type OwnVoiceOptions = {
  readonly cut: Cut;
  readonly lineId: ClipId;
  readonly newVersion: NewVersion;
  readonly projectFolder: string;
  /** What the app has just recorded, or the absolute path of a file the user picked. */
  readonly take: string | Uint8Array;
};

/**
 * Gives one line the user's own voice and returns the version that plays it. The text stays as it
 * is. Files of older versions stay.
 */
export const addOwnVoice = Effect.fn("addOwnVoice")(function* ({
  cut,
  lineId,
  newVersion,
  projectFolder,
  take,
}: OwnVoiceOptions) {
  const provider = yield* AudioProvider;
  if (!cut.voiceScript?.length) {
    return yield* new NoVoiceScript({ message: "This film has no voice-over script." });
  }
  if (typeof take === "string" && !accepted.has(extname(take).toLowerCase())) {
    return yield* new VoiceFileUnusable({
      message: `A recording can be ${VOICE_EXTENSIONS.join(", ")}.`,
      reason: "unsupportedType",
    });
  }

  const name = `${randomUUID()}.wav`;
  const script = setRecording(cut.voiceScript, lineId);
  if (!script) {
    return yield* new VoiceLineRejected({
      lineId,
      message: "The line is not in this version.",
      reason: "unknown",
    });
  }
  const folder = join(projectFolder, VOICE_FOLDER);
  const durationMs = yield* Effect.scoped(
    Effect.gen(function* () {
      const workFolder = yield* makeWorkFolder(folder);
      const wavFile = join(workFolder, name);
      let file = join(workFolder, "take.mp4");
      if (typeof take === "string") {
        file = take;
      } else {
        yield* writing(() => writeFile(file, take));
      }
      const voice = yield* provider
        .readVoice({ file, wavFile })
        .pipe(
          Effect.catchTag("NothingSpoken", ({ message }) =>
            Effect.fail(new VoiceLineRejected({ lineId, message, reason: "nothingSpoken" })),
          ),
        );
      yield* writing(() => rename(wavFile, join(folder, name)));
      return voice.durationMs;
    }),
  );

  const recording = {
    durationMs,
    path: `${VOICE_FOLDER}/${name}`,
    use: { allows: "anything" as const },
    voiceId: OWN_VOICE_ID,
  };
  const placed = placeVoice(cut, setRecording(script, lineId, recording) ?? script, newVersion);
  return {
    cut: placed,
    problems: findVoiceProblems(placed, newVersion.frameRate),
    recordedLineIds: [lineId],
  } satisfies VoiceOver;
});
