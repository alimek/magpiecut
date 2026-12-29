import { Result } from "effect";
import { filmLengthFrames } from "./cut-rules.ts";
import type { NewVersion } from "./cut-rules.ts";
import { ClipId } from "./cut.ts";
import type { Cut, MusicBrief, MusicClip } from "./cut.ts";
import type { FrameRate } from "./media.ts";

/** A music file in the project folder. */
export type MusicTrack = Pick<MusicClip, "gainDb" | "path" | "title"> & {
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
  { durationMs, gainDb, path, title }: MusicTrack,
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

/** A brief is written in English or Polish, like the interface. */
const FILLER_WORDS = new Set(
  [
    "an and as at but by for from in into is it like of on or that the to very with without",
    "ale bez dla do jak lub na nad od oraz po pod przy się to ze",
  ].flatMap((words) => words.split(" ")),
);
const MAX_SEARCH_WORDS = 8;

/** Words to type into a music library, the most telling first, since a brief starts with those. */
export const musicSearchWords = ({ description, tempoBpm }: MusicBrief): ReadonlyArray<string> => {
  const words = description.toLowerCase().match(/[\p{L}\p{N}]+(?:[-'’][\p{L}\p{N}]+)*/gu) ?? [];
  const telling = [...new Set(words)].filter((word) => word.length > 1 && !FILLER_WORDS.has(word));
  return [
    ...telling.slice(0, MAX_SEARCH_WORDS),
    ...(tempoBpm === undefined ? [] : [`${tempoBpm} bpm`]),
  ];
};
