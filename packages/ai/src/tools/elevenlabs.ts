import type { Voice } from "@magpiecut/core";
import { Effect } from "effect";
import { VoiceSourceFailed } from "@magpiecut/core";
import { generateAudio, speechSource } from "./audio.ts";

// Public stock voice from the CLI examples. Do not infer publication rights from a saved key.
export const elevenVoices: ReadonlyArray<Voice> = ["en", "pl"].map((language) => ({
  name: "George",
  id: "elevenlabs:JBFqnCBsd6RMkjVDRZzb",
  language,
  source: "elevenlabs",
  quality: "standard",
  cost: { _tag: "PerUse" },
  use: { allows: "private", termsUrl: "https://elevenlabs.io/terms-of-use" },
}));
export const elevenSpeech = (command: string) =>
  speechSource("elevenlabs", command, elevenVoices, (text, voice, output) => ({
    args: ["text-to-speech", "convert", "--voice-id", voice, "--json", "-", "--output", output],
    stdin: JSON.stringify({ model_id: "eleven_multilingual_v2", text }),
  }));

/** Effects stay disabled until verified. */
export const elevenSound =
  (command: string) => (folder: string, prompt: string, durationMs: number) => {
    if (
      !prompt.trim() ||
      !Number.isInteger(durationMs) ||
      durationMs < 500 ||
      durationMs > 30_000
    ) {
      return Effect.fail(
        new VoiceSourceFailed({ source: "elevenlabs", message: "Check the prompt and duration." }),
      );
    }
    const body = {
      model_id: "eleven_text_to_sound_v3",
      text: prompt,
      duration_seconds: durationMs / 1000,
    };
    return generateAudio("elevenlabs", command, folder, (output) => ({
      args: ["text-to-sound-effects", "convert", "--json", "-", "--output", output],
      stdin: JSON.stringify(body),
    }));
  };
