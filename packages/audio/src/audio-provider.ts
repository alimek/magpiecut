import { macOSVoice } from "@magpiecut/core";
import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { mkdtemp } from "node:fs/promises";
import { dirname, join } from "node:path";
import type { UseTerms, VoiceSource, VoiceSourceFailed } from "@magpiecut/core";
import { Context, Effect, Layer } from "effect";
import { ChildProcessSpawner } from "effect/process";
import { HelperFailed, VoiceFileUnusable } from "./errors.ts";
import type {
  HelperMissing,
  MusicUnusable,
  NothingSpoken,
  VoiceMissing,
  WriteFailed,
} from "./errors.ts";
import { makeHelper } from "./helper.ts";
import { writing } from "./project-folder.ts";
import { chooseVoices } from "./voices.ts";
import type { VoiceChoice } from "./voices.ts";

export type ProviderError =
  | HelperFailed
  | HelperMissing
  | MusicUnusable
  | NothingSpoken
  | VoiceFileUnusable
  | VoiceMissing
  | VoiceSourceFailed
  | WriteFailed;

/** Where speech comes from, and what can read a music file. Generation belongs to the music provider in packages/ai. */
export class AudioProvider extends Context.Service<
  AudioProvider,
  {
    readonly listVoices: (language: string) => Effect.Effect<VoiceChoice, ProviderError>;

    /**
     * Reads a whole music file to check it and measure it. One that the preview can't play is also
     * written to `wavFile`.
     */
    readonly readMusic: (request: {
      readonly file: string;
      readonly wavFile: string;
    }) => Effect.Effect<
      { readonly converted: boolean; readonly durationMs: number },
      ProviderError
    >;

    /** How loud a file is in each tenth of a second, from 0 to 100, to draw it. */
    readonly readLevels: (file: string) => Effect.Effect<ReadonlyArray<number>, ProviderError>;

    /** Turns the user's own recording of a line into the same kind of WAV file as `speak` makes. */
    readonly readVoice: (request: {
      readonly file: string;
      readonly wavFile: string;
    }) => Effect.Effect<{ readonly durationMs: number }, ProviderError>;

    /** Records a text as a WAV file, without playing it. */
    readonly speak: (request: {
      readonly file: string;
      readonly text: string;
      readonly voiceId: string;
    }) => Effect.Effect<{ readonly durationMs: number; readonly use: UseTerms }, ProviderError>;
  }
>()("@magpiecut/audio/AudioProvider") {
  /**
   * The voices built into macOS, by way of `magpie-audio`, which work offline and need no
   * permission, and those of any other `sources`.
   */
  static readonly macOS = (config: {
    /** Absolute path of `magpie-audio`. */
    readonly helperPath: string;
    readonly sources?: ReadonlyArray<VoiceSource>;
  }): Layer.Layer<AudioProvider> =>
    Layer.effect(
      AudioProvider,
      Effect.gen(function* () {
        const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
        const run = makeHelper(spawner, config.helperPath);
        const runForAudio = Effect.fnUntraced(function* (
          args: ReadonlyArray<string>,
          stdin?: string,
        ) {
          const [audio] = yield* run("audio", args, stdin);
          return audio ?? (yield* new HelperFailed({ message: "magpie-audio returned no sound" }));
        });
        const sources = config.sources ?? [];
        const readVoice = ({
          file,
          wavFile,
        }: {
          readonly file: string;
          readonly wavFile: string;
        }) =>
          runForAudio(["own-voice", "--path", file, "--output", wavFile]).pipe(
            Effect.catchTag("MusicUnusable", ({ message }) =>
              Effect.fail(new VoiceFileUnusable({ message, reason: "unreadable" })),
            ),
          );
        return AudioProvider.of({
          listVoices: Effect.fnUntraced(function* (language) {
            const own = yield* run("voice", ["voices"]);
            // A tool that is signed out must not take the other voices away.
            const others = yield* Effect.forEach(
              sources,
              (source) => source.listVoices(language).pipe(Effect.orElseSucceed(() => [])),
              { concurrency: "unbounded" },
            );
            return chooseVoices(
              [
                ...own.map(({ type: _type, ...voice }) => ({ ...voice, ...macOSVoice })),
                ...others.flat(),
              ],
              language,
            );
          }),
          readMusic: ({ file, wavFile }) =>
            runForAudio(["music", "--path", file, "--wav", wavFile]),
          readLevels: Effect.fnUntraced(function* (file) {
            const [sound] = yield* run("levels", ["levels", "--path", file]);
            return (
              sound?.levels ??
              (yield* new HelperFailed({ message: "magpie-audio returned no levels" }))
            );
          }),
          readVoice,
          speak: Effect.fnUntraced(function* ({ file, text, voiceId }) {
            const source = sources.find(({ id }) => voiceId.startsWith(`${id}:`));
            if (!source) {
              const args = ["speak", "--voice", voiceId, "--output", file];
              const { durationMs } = yield* runForAudio(args, text);
              return { durationMs, use: macOSVoice.use };
            }
            // Beside the target, in a folder the caller removes.
            const folder = yield* writing(() => mkdtemp(join(dirname(file), "source-")));
            const spoken = yield* source.speak({ folder, text, voiceId });
            // Every service has its own loudness and silence, and a film should not jump.
            const { durationMs } = yield* readVoice({ file: spoken.file, wavFile: file });
            return { durationMs, use: spoken.use };
          }),
        });
      }),
    ).pipe(Layer.provide(nodeServices));
}
