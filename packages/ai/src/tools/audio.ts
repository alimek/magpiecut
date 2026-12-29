import { randomUUID } from "node:crypto";
import { lstat } from "node:fs/promises";
import { join } from "node:path";
import { VoiceSourceFailed } from "@magpiecut/core";
import type { Voice, VoiceSource } from "@magpiecut/core";
import { Effect } from "effect";
import { runProcess } from "../process.ts";
import { toolFailureReason } from "../errors.ts";
import { temporaryFolder } from "./shared.ts";

type Source = "minimax" | "elevenlabs";
type Invocation = { readonly args: ReadonlyArray<string>; readonly stdin?: string };

/** File output only. AudioProvider decodes, normalises and measures it before recording a line. */
export const generateAudio = Effect.fnUntraced(
  function* (
    source: Source,
    command: string,
    folder: string,
    invoke: (output: string) => Invocation,
  ) {
    const file = join(folder, `${randomUUID()}.mp3`);
    const result = yield* runProcess({
      ...invoke(file),
      command,
      cwd: yield* temporaryFolder(source),
      timeoutMs: 180_000,
      tool: source,
    });
    const stat = yield* Effect.tryPromise(() => lstat(file)).pipe(
      Effect.orElseSucceed(() => undefined),
    );
    if (result.exitCode !== 0 || !stat?.isFile() || !stat.size) {
      const reason = toolFailureReason(result.stderr);
      return yield* new VoiceSourceFailed({
        source,
        message: "The tool didn't write audio.",
        ...(reason && { reason }),
      });
    }
    return file;
  },
  Effect.scoped,
  Effect.mapError((error) =>
    error._tag === "VoiceSourceFailed"
      ? error
      : new VoiceSourceFailed({ source: error.tool, message: "Could not run the audio tool." }),
  ),
);

export function speechSource(
  source: Source,
  command: string,
  voices: ReadonlyArray<Voice>,
  invoke: (text: string, voice: string, output: string) => Invocation,
): VoiceSource {
  return {
    id: source,
    listVoices: (language) =>
      Effect.succeed(voices.filter((voice) => voice.language === language.split("-")[0])),
    speak: Effect.fnUntraced(function* ({ folder, text, voiceId }) {
      const voice = voices.find(({ id }) => id === voiceId);
      if (!voice || !text.trim()) {
        return yield* new VoiceSourceFailed({
          source,
          message: "Choose a listed voice and a line to read.",
        });
      }
      const file = yield* generateAudio(source, command, folder, (output) =>
        invoke(text, voice.id.slice(source.length + 1), output),
      );
      return { file, use: voice.use };
    }),
  };
}
