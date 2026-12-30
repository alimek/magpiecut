import { execFile } from "node:child_process";
import { dirname } from "node:path";
import { soundOf } from "@magpiecut/core";
import type { AssetId } from "@magpiecut/core";
import { RenderInternals } from "@remotion/renderer";
import { Effect, Schema } from "effect";
import { soundTrack } from "../rules.ts";
import { RenderFailedError } from "../types.ts";
import type { RenderCutRequest } from "../types.ts";

const Probe = Schema.fromJsonString(
  Schema.Struct({
    streams: Schema.Array(Schema.Struct({ codec_name: Schema.optionalKey(Schema.String) })),
  }),
);

const readTracks = (path: string, binariesDirectory: string | null) =>
  Effect.callback<string, Error>((resume) => {
    const ffprobe = RenderInternals.getExecutablePath({
      type: "ffprobe",
      indent: false,
      logLevel: "error",
      binariesDirectory,
    });
    const args = ["-v", "error", "-select_streams", "a", "-show_entries", "stream=codec_name"];
    const child = execFile(
      ffprobe,
      [...args, "-of", "json", path],
      { cwd: dirname(ffprobe) },
      (error, stdout) => resume(error ? Effect.fail(error) : Effect.succeed(stdout)),
    );
    return Effect.sync(() => child.kill());
  }).pipe(Effect.flatMap(Schema.decodeUnknownEffect(Probe)));

/**
 * New iPhones record spatial sound next to the ordinary one. The renderer can't read it but picks
 * it, as it has more channels, so each video that is heard gets the number of a readable track.
 */
export const findSoundTracks = (
  { cut, media }: Pick<RenderCutRequest, "cut" | "media">,
  binariesDirectory: string | null,
): Effect.Effect<Record<AssetId, number>, RenderFailedError> => {
  const heard = new Set(cut.video.flatMap((clip) => (soundOf(clip).muted ? [] : [clip.assetId])));
  return Effect.forEach(
    media.filter((item) => item.hasAudio && heard.has(item.assetId)),
    ({ assetId, path }) =>
      readTracks(path, binariesDirectory).pipe(
        Effect.map(({ streams }) => soundTrack(streams.map((stream) => stream.codec_name))),
        Effect.mapError(
          (cause) => new RenderFailedError({ assetId, cause, message: "Failed to read the sound" }),
        ),
        Effect.filterOrFail(
          (track) => track !== undefined,
          () => new RenderFailedError({ assetId, message: "No sound track can be read" }),
        ),
        Effect.map((track) => [assetId, track] as const),
      ),
    { concurrency: 4 },
  ).pipe(Effect.map((found) => Object.fromEntries(found)));
};
