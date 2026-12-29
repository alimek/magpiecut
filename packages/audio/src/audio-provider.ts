import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { Context, Effect, Layer } from "effect";
import { ChildProcessSpawner } from "effect/process";
import { HelperFailed } from "./errors.ts";
import type {
  HelperMissing,
  MusicUnusable,
  NothingSpoken,
  VoiceMissing,
  WriteFailed,
} from "./errors.ts";
import { makeHelper } from "./helper.ts";
import { chooseVoices } from "./voices.ts";
import type { VoiceChoice } from "./voices.ts";

export type ProviderError =
  | HelperFailed
  | HelperMissing
  | MusicUnusable
  | NothingSpoken
  | VoiceMissing
  | WriteFailed;

/** Where speech comes from, and what can read a music file. Music itself is never generated. */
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

    /** Records a text as a WAV file, without playing it. */
    readonly speak: (request: {
      readonly file: string;
      readonly text: string;
      readonly voiceId: string;
    }) => Effect.Effect<{ readonly durationMs: number }, ProviderError>;
  }
>()("@magpiecut/audio/AudioProvider") {
  /** The voices built into macOS, by way of `magpie-audio`. Works offline and needs no permission. */
  static readonly macOS = (config: {
    /** Absolute path of `magpie-audio`. */
    readonly helperPath: string;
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
        return AudioProvider.of({
          listVoices: (language) =>
            run("voice", ["voices"]).pipe(
              Effect.map((voices) =>
                chooseVoices(
                  voices.map(({ type: _type, ...voice }) => voice),
                  language,
                ),
              ),
            ),
          readMusic: ({ file, wavFile }) =>
            runForAudio(["music", "--path", file, "--wav", wavFile]),
          speak: ({ file, text, voiceId }) =>
            runForAudio(["speak", "--voice", voiceId, "--output", file], text),
        });
      }),
    ).pipe(Layer.provide(nodeServices));
}
