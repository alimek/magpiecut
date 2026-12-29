import { basename } from "node:path";
import type { AssetId, FrameRate, MediaAsset, ResolvedMedia } from "@magpiecut/core";
import { Schema } from "effect";
import { assetIdOf } from "./asset-id.ts";
import type { PictureFile, VideoFile } from "./helper-messages.ts";

const Tags = Schema.Record(Schema.String, Schema.String);

const ProbeStream = Schema.Struct({
  avg_frame_rate: Schema.optionalKey(Schema.String),
  codec_type: Schema.optionalKey(Schema.String),
  disposition: Schema.optionalKey(Schema.Record(Schema.String, Schema.Int)),
  duration: Schema.optionalKey(Schema.FiniteFromString),
  height: Schema.optionalKey(Schema.Int),
  r_frame_rate: Schema.optionalKey(Schema.String),
  side_data_list: Schema.optionalKey(
    Schema.Array(Schema.Struct({ rotation: Schema.optionalKey(Schema.Finite) })),
  ),
  width: Schema.optionalKey(Schema.Int),
});

/** The parts of `ffprobe -show_format -show_streams -of json` that we use. */
export const ProbeOutput = Schema.fromJsonString(
  Schema.Struct({
    format: Schema.optionalKey(
      Schema.Struct({
        duration: Schema.optionalKey(Schema.FiniteFromString),
        tags: Schema.optionalKey(Tags),
      }),
    ),
    streams: Schema.optionalKey(Schema.Array(ProbeStream)),
  }),
);
type ProbeOutput = typeof ProbeOutput.Type;

/** The parts of `ffprobe -show_entries packet` that say how far a video can be read. */
export const PacketOutput = Schema.fromJsonString(
  Schema.Struct({
    packets: Schema.Array(
      Schema.Struct({
        duration_time: Schema.optionalKey(Schema.FiniteFromString),
        pts_time: Schema.optionalKey(Schema.FiniteFromString),
      }),
    ),
  }),
);

/** Less than this missing from the end of a shot is hard to notice. */
const UNNOTICED_MS = 500;

/** A copy that stopped halfway still lists all its frames. Only reading them shows they are gone. */
export const breaksOffBefore = (
  untilMs: number,
  { packets }: typeof PacketOutput.Type,
): boolean => {
  const readable = packets.map(
    ({ duration_time = 0, pts_time = 0 }) => (pts_time + duration_time) * 1000,
  );
  return Math.max(0, ...readable) < untilMs - UNNOTICED_MS;
};

type Facts = {
  readonly capturedAt?: string;
  readonly cameraTime?: string;
  readonly height: number;
  readonly location?: { readonly latitude: number; readonly longitude: number };
  readonly width: number;
};

export type PictureFacts = Facts & { readonly kind: "photo" };
export type VideoFacts = Facts & {
  readonly durationMs: number;
  readonly frameRate?: FrameRate;
  readonly hasAudio: boolean;
  readonly kind: "video";
};
export type FileFacts = PictureFacts | VideoFacts;

const parseRate = (text: string | undefined): FrameRate | undefined => {
  const [numerator = 0, denominator = 0] = (text ?? "").split("/").map(Number);
  return numerator > 0 && denominator > 0 ? { denominator, numerator } : undefined;
};

/**
 * Phones record at an uneven pace, so the average comes out as something like 29.98. ffprobe's other
 * number is the rate the camera aimed for, but it can be far off, so it only counts when close.
 */
const frameRateOf = (average?: FrameRate, nominal?: FrameRate): FrameRate | undefined => {
  if (average === undefined || nominal === undefined) {
    return average ?? nominal;
  }
  const ratio =
    (nominal.numerator * average.denominator) / (nominal.denominator * average.numerator);
  return Math.abs(ratio - 1) < 0.01 ? nominal : average;
};

const parseDate = (text: string | undefined): string | undefined => {
  // Cameras without a clock write the start of the QuickTime calendar, 1904, or of the Unix one.
  const date = new Date(text ?? "");
  return date.getTime() > 0 ? date.toISOString() : undefined;
};

/** Reads the decimal degrees in ISO 6709, such as `+68.0900+013.2300+005.000/`. */
const parsePlace = (text: string | undefined): Facts["location"] => {
  const match = /^(?<latitude>[+-]\d{1,2}(?:\.\d+)?)(?<longitude>[+-]\d{1,3}(?:\.\d+)?)/.exec(
    text ?? "",
  );
  return match?.groups === undefined
    ? undefined
    : {
        latitude: Number(match.groups["latitude"]),
        longitude: Number(match.groups["longitude"]),
      };
};

/** Undefined when the file has no video, or no length to cut from. */
export const videoFacts = ({ format, streams = [] }: ProbeOutput): VideoFacts | undefined => {
  const video = streams.find(
    // A song's cover also counts as video for ffprobe.
    (stream) => stream.codec_type === "video" && stream.disposition?.["attached_pic"] !== 1,
  );
  const durationMs = Math.round((video?.duration ?? format?.duration ?? 0) * 1000);
  if (video?.width === undefined || video.height === undefined || durationMs <= 0) {
    return undefined;
  }

  const tags = format?.tags ?? {};
  // Apple's own tag keeps the time zone and survives an export, unlike `creation_time`.
  const original = tags["com.apple.quicktime.creationdate"];
  const date = parseDate(original) ? original : tags["creation_time"];
  const capturedAt = parseDate(date);
  const cameraTime =
    capturedAt && date?.match(/^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2}:\d{2})(?:\.\d+)?$/u);
  const location = parsePlace(tags["com.apple.quicktime.location.ISO6709"] ?? tags["location"]);
  const frameRate = frameRateOf(parseRate(video.avg_frame_rate), parseRate(video.r_frame_rate));
  const rotation = video.side_data_list?.find((data) => data.rotation !== undefined)?.rotation ?? 0;
  const isTurned = Math.abs(rotation) % 180 === 90;

  return {
    ...(capturedAt === undefined ? null : { capturedAt }),
    ...(cameraTime && { cameraTime: cameraTime[1] + " " + cameraTime[2] }),
    durationMs,
    ...(frameRate === undefined ? null : { frameRate }),
    hasAudio: streams.some((stream) => stream.codec_type === "audio"),
    height: isTurned ? video.width : video.height,
    kind: "video",
    ...(location === undefined ? null : { location }),
    width: isTurned ? video.height : video.width,
  };
};

export const pictureFacts = (file: PictureFile): PictureFacts => ({
  ...(file.cameraTime && { cameraTime: file.cameraTime }),
  ...(file.capturedAt === undefined ? null : { capturedAt: file.capturedAt }),
  height: file.height,
  kind: "photo",
  ...(file.location === undefined ? null : { location: file.location }),
  width: file.width,
});

/** What macOS says about a video, for when ffprobe can't read it. */
export const macVideoFacts = ({ path: _path, type: _type, ...facts }: VideoFile): VideoFacts => ({
  ...facts,
  kind: "video",
});

export const diskFileToAsset = (path: string, facts: FileFacts): MediaAsset => {
  const source = { _tag: "Disk", path } as const;
  return {
    availability: "local",
    ...(facts.cameraTime && { cameraTime: facts.cameraTime }),
    ...(facts.capturedAt === undefined ? null : { capturedAt: facts.capturedAt }),
    ...(facts.kind === "photo" ? null : { durationMs: facts.durationMs }),
    filename: basename(path),
    height: facts.height,
    id: assetIdOf(source),
    isFavorite: false,
    kind: facts.kind,
    ...(facts.location === undefined ? null : { location: facts.location }),
    source,
    width: facts.width,
  };
};

export const toResolvedMedia = (
  assetId: AssetId,
  path: string,
  facts: FileFacts,
): ResolvedMedia => ({
  assetId,
  ...(facts.kind === "photo" ? null : { durationMs: facts.durationMs }),
  ...(facts.kind === "photo" || facts.frameRate === undefined
    ? null
    : { frameRate: facts.frameRate }),
  hasAudio: facts.kind === "video" && facts.hasAudio,
  height: facts.height,
  path,
  width: facts.width,
});
