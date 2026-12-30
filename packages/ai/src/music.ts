import type { MusicError, UseTerms } from "@magpiecut/core";
import type { Effect } from "effect";

export interface MusicProvider {
  readonly use: UseTerms;
  readonly extension: "mp3" | "wav";
  readonly create: (description: string, seconds: number) => Effect.Effect<Uint8Array, MusicError>;
}
