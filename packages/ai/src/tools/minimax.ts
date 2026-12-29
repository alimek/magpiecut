import type { Voice } from "@magpiecut/core";
import { speechSource } from "./audio.ts";

// M Plan keys and pay-as-you-go keys look alike to the app. No automatic use.
export const miniMaxVoices: ReadonlyArray<Voice> = [
  {
    name: "Expressive narrator",
    id: "minimax:English_expressive_narrator",
    language: "en",
    source: "minimax",
    quality: "standard",
    cost: { _tag: "PerUse" },
    use: { allows: "private", termsUrl: "https://platform.minimax.io/protocol/paid-agreement" },
  },
];
export const miniMaxSpeech = (command: string) =>
  speechSource("minimax", command, miniMaxVoices, (text, voice, output) => ({
    args: [
      "speech",
      "synthesize",
      "--model",
      "speech-2.8-hd",
      "--voice",
      voice,
      "--text-file",
      "-",
      "--format",
      "mp3",
      "--out",
      output,
      "--quiet",
    ],
    stdin: text,
  }));
