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

/** Separate film rights are required for music. No production caller until verified. */
export const elevenSound =
  (command: string) =>
  (kind: "music" | "effects", folder: string, prompt: string, durationMs: number) => {
    const music = kind === "music";
    if (
      !prompt.trim() ||
      !Number.isInteger(durationMs) ||
      durationMs < (music ? 3000 : 500) ||
      durationMs > (music ? 600_000 : 30_000)
    ) {
      return Effect.fail(
        new VoiceSourceFailed({ source: "elevenlabs", message: "Check the prompt and duration." }),
      );
    }
    const route = music ? ["music", "compose"] : ["text-to-sound-effects", "convert"];
    const body = music
      ? { model_id: "music_v2_5", prompt, music_length_ms: durationMs, force_instrumental: true }
      : { model_id: "eleven_text_to_sound_v3", text: prompt, duration_seconds: durationMs / 1000 };
    return generateAudio("elevenlabs", command, folder, (output) => ({
      args: [...route, "--json", "-", "--output", output],
      stdin: JSON.stringify(body),
    }));
  };
