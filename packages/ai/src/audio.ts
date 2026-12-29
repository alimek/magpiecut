import type { MusicBrief } from "@magpiecut/core";
import type { Effect } from "effect";

/** Makes speech or music. None of the supported command-line tools can, so there is no provider yet. */
export type AudioProvider<E = never> = {
  /** Saves a new file in `folder` and returns its name and length. */
  readonly makeMusic: (request: {
    readonly brief: MusicBrief;
    readonly durationMs: number;
    readonly folder: string;
  }) => Effect.Effect<GeneratedAudio, E>;
  readonly name: string;
  readonly speak: (request: {
    readonly folder: string;
    /** BCP 47 language tag. */
    readonly language: string;
    readonly text: string;
  }) => Effect.Effect<GeneratedAudio, E>;
};

export type GeneratedAudio = { readonly durationMs: number; readonly filename: string };
