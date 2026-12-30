import { Result, Schema as S } from "effect";
import { filmLengthFrames } from "./cut-rules.ts";
import type { NewVersion } from "./cut-rules.ts";
import { ClipId } from "./cut.ts";
import type { Cut, MusicClip } from "./cut.ts";
import type { FrameRate } from "./media.ts";

export const MusicSource = S.Literals(["chatgpt", "google"]);
export type MusicSource = typeof MusicSource.Type;

export function musicSource(
  sound: boolean,
  key: boolean,
  preferred: string | null,
): MusicSource | null {
  if (sound && (!key || preferred !== "google")) {
    return "chatgpt";
  }
  return key ? "google" : null;
}

/** A music file in the project folder. */
export type MusicTrack = Pick<MusicClip, "gainDb" | "path" | "title" | "use"> & {
  readonly durationMs: number;
};

/** Finished songs are mastered much louder than the voices of macOS. */
export const DEFAULT_MUSIC_GAIN_DB = -6;

/** Nobody should hear a song start for less than this before the film ends. */
const SHORTEST_PLAY_MS = 3000;

/**
 * Music ends with the film. A longer file stops there, and a shorter one repeats. When repeating
 * would only add a few notes, the film opens without music instead, and the song's own ending
 * closes the film.
 */
export const layMusic = (
  { durationMs, gainDb, path, title, use }: MusicTrack,
  filmFrames: number,
  { denominator, numerator }: FrameRate,
): ReadonlyArray<MusicClip> => {
  // Rounded down, so a repeat never waits for sound that isn't there.
  const wholeFrames = (ms: number) => Math.floor((ms * numerator) / (1000 * denominator));
  const songFrames = Math.max(1, wholeFrames(durationMs));
  const wholePlays = Math.floor(filmFrames / songFrames);
  const rest = filmFrames - wholePlays * songFrames;
  const opensQuietly = wholePlays > 0 && rest < wholeFrames(SHORTEST_PLAY_MS);
  const firstFrame = opensQuietly ? rest : 0;
  return Array.from({ length: wholePlays + (opensQuietly || rest === 0 ? 0 : 1) }, (_, index) => {
    const startFrame = firstFrame + index * songFrames;
    return {
      durationFrames: Math.min(songFrames, filmFrames - startFrame),
      gainDb,
      id: ClipId.make(`music-${index + 1}`),
      path,
      sourceDurationMs: durationMs,
      startFrame,
      title,
      ...(use && { use }),
    };
  });
};

/** The song a cut plays, to place it again after the film has changed length. */
export const musicOf = ({ music: [clip] }: Pick<Cut, "music">): MusicTrack | undefined =>
  clip?.sourceDurationMs === undefined
    ? undefined
    : {
        durationMs: clip.sourceDurationMs,
        gainDb: clip.gainDb,
        path: clip.path,
        title: clip.title,
        ...(clip.use && { use: clip.use }),
      };

/** Makes the version of a cut that plays this song, in place of any other music. */
export const placeMusic = (
  cut: Cut,
  track: MusicTrack,
  { frameRate, ...version }: NewVersion,
): Result.Result<Cut, { readonly _tag: "MusicTooShort" }> =>
  track.durationMs < SHORTEST_PLAY_MS
    ? Result.fail({ _tag: "MusicTooShort" })
    : Result.succeed({
        ...cut,
        ...version,
        music: layMusic(track, filmLengthFrames(cut), frameRate),
      });

/** A track that finishes in the background belongs to the newest edit, even on a branch. */
export function newestCut<T extends Pick<Cut, "version">>(cuts: ReadonlyArray<T>): T | undefined {
  return cuts.reduce<T | undefined>(
    (latest, cut) => (!latest || cut.version > latest.version ? cut : latest),
    undefined,
  );
}
