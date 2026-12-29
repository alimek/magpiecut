import { Conversation } from "./chat.ts";
import { Schema } from "effect";
import { UseTerms } from "./voice.ts";
import { AssetId, FrameRate, Framing, pictureFields } from "./media.ts";

export const ClipId = Schema.String.pipe(Schema.brand("ClipId"));
export type ClipId = typeof ClipId.Type;

export const CutId = Schema.String.pipe(Schema.brand("CutId"));
export type CutId = typeof CutId.Type;

export const ProjectId = Schema.String.pipe(Schema.brand("ProjectId"));
export type ProjectId = typeof ProjectId.Type;

/** Every position on the timeline is a whole number of frames at the project frame rate. */
const placement = {
  durationFrames: Schema.Int.check(Schema.isGreaterThan(0)),
  id: ClipId,
  startFrame: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
};

export const FadeFrames = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0));
export const SpeedPercent = Schema.Int.check(Schema.isBetween({ minimum: 25, maximum: 400 }));
export const Transition = Schema.Struct({
  kind: Schema.Literals(["dissolve", "dipBlack", "dipWhite"]),
  durationFrames: Schema.Int.check(Schema.isGreaterThanOrEqualTo(2)),
});
const correction = Schema.Finite.check(Schema.isBetween({ minimum: -100, maximum: 100 }));
export const Colour = Schema.Union([
  Schema.Literals(["sunset", "cool", "mono"]),
  Schema.Struct({
    brightness: correction,
    contrast: correction,
    saturation: correction,
    warmth: correction,
  }),
]);
export const Movement = Schema.Literals(["push", "pull", "panLeft", "panRight", "static"]);
export const ShotSound = Schema.Struct({
  gainDb: Schema.Finite.check(Schema.isBetween({ minimum: -60, maximum: 12 })),
  muted: Schema.Boolean,
  fadeInFrames: FadeFrames,
  fadeOutFrames: FadeFrames,
});

export const VideoClip = Schema.Struct({
  ...placement,
  ...pictureFields,
  speedPercent: Schema.optionalKey(SpeedPercent),
  colour: Schema.optionalKey(Colour),
  movement: Schema.optionalKey(Movement),
  sound: Schema.optionalKey(ShotSound),
  /** Centred on the cut into this shot. */
  transitionIn: Schema.optionalKey(Transition),
  framing: Schema.optionalKey(Framing),
  assetId: AssetId,
  /** Required for Live Photo shots. Ordinary media only has one part. */
  livePart: Schema.optionalKey(Schema.Literals(["photo", "video"])),
  label: Schema.String,
  /** Where in the source the clip begins. Always 0 for still photos. */
  sourceInMs: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
});
export type VideoClip = typeof VideoClip.Type;

export const TitleClip = Schema.Struct({
  ...placement,
  style: Schema.Literals(["opening", "subtitle", "closing"]),
  text: Schema.String,
});
export type TitleClip = typeof TitleClip.Type;

/** Music, voice-over or a picture made by an AI tool. `path` is relative to the project folder. */
const generated = { path: Schema.String };

export const GraphicClip = Schema.Struct({
  ...placement,
  ...generated,
  label: Schema.String,
  use: Schema.optionalKey(UseTerms),
});
export type GraphicClip = typeof GraphicClip.Type;

export const VoiceClip = Schema.Struct({ ...placement, ...generated, text: Schema.String });
export type VoiceClip = typeof VoiceClip.Type;

export const MusicClip = Schema.Struct({
  ...placement,
  ...generated,
  gainDb: Schema.Finite,
  /** Length of the whole file. Lets the music be placed again when the film changes length. */
  sourceDurationMs: Schema.optionalKey(Schema.Int.check(Schema.isGreaterThan(0))),
  title: Schema.String,
});
export type MusicClip = typeof MusicClip.Type;

/** The `voiceId` of a line the user has spoken, or has a file for. */
export const OWN_VOICE_ID = "own";

/** A line as somebody, or a tool, has spoken it. `path` is relative to the project folder. */
export const VoiceRecording = Schema.Struct({
  durationMs: Schema.Int.check(Schema.isGreaterThan(0)),
  path: Schema.String,
  /** Without it the recording is for private use: nobody has said it may be published. */
  use: Schema.optionalKey(UseTerms),
  voiceId: Schema.String,
});
export type VoiceRecording = typeof VoiceRecording.Type;

/**
 * A line of the voice-over. `startFrame` is where it should start. Once it is recorded, a
 * `VoiceClip` with the same ID says where it really plays, which is later if the line before it
 * takes longer.
 */
export const VoiceLine = Schema.Struct({
  ...placement,
  recording: Schema.optionalKey(VoiceRecording),
  text: Schema.String,
});
export type VoiceLine = typeof VoiceLine.Type;

/** What the music should be like, for whoever picks or makes it. */
export const MusicBrief = Schema.Struct({
  description: Schema.String,
  tempoBpm: Schema.optionalKey(Schema.Int.check(Schema.isGreaterThan(0))),
});
export type MusicBrief = typeof MusicBrief.Type;

export const Scene = Schema.Struct({ ...placement, name: Schema.String, note: Schema.String });
export type Scene = typeof Scene.Type;

/** One version of the film. A correction creates a new cut and never changes an old one. */
export const Cut = Schema.Struct({
  createdAt: Schema.String,
  fadeInFrames: Schema.optionalKey(FadeFrames),
  fadeOutFrames: Schema.optionalKey(FadeFrames),
  graphics: Schema.Array(GraphicClip),
  id: CutId,
  /** Absent in older files. A fresh plan is a root, even if other versions exist. */
  parentVersion: Schema.optionalKey(Schema.NullOr(Schema.Int.check(Schema.isGreaterThan(0)))),
  manual: Schema.optionalKey(Schema.Boolean),
  /** What the user asked for to get this version. */
  instruction: Schema.String,
  music: Schema.Array(MusicClip),
  musicBrief: Schema.optionalKey(MusicBrief),
  scenes: Schema.Array(Scene),
  titles: Schema.Array(TitleClip),
  version: Schema.Int.check(Schema.isGreaterThan(0)),
  video: Schema.Array(VideoClip),
  voice: Schema.Array(VoiceClip),
  /** Every line of the voice-over, whether or not it has been spoken yet. */
  voiceScript: Schema.optionalKey(Schema.Array(VoiceLine)),
});
export type Cut = typeof Cut.Type;

/** Before parents were recorded a correction could already start at any version. */
export function parentOf(cuts: ReadonlyArray<Cut>, cut: Cut) {
  return cuts.find((candidate) => candidate.version === cut.parentVersion);
}

export function validHistory(cuts: ReadonlyArray<Cut>) {
  const versions = new Set(cuts.map((cut) => cut.version));
  return (
    versions.size === cuts.length &&
    new Set(cuts.map((cut) => cut.id)).size === cuts.length &&
    cuts.every(
      ({ parentVersion, version }) =>
        parentVersion === undefined ||
        parentVersion === null ||
        (parentVersion < version && versions.has(parentVersion)),
    )
  );
}

export const Brief = Schema.Struct({
  aspectRatio: Schema.Literals(["16:9", "9:16", "1:1"]),
  /** Left out when the film should be as long as the request and the footage need. */
  lengthSeconds: Schema.optionalKey(Schema.Int.check(Schema.isGreaterThan(0))),
  pace: Schema.Literals(["calm", "dynamic", "onBeat"]),
  prompt: Schema.String,
  /** BCP 47 language tag, or `none` for a film without a voice-over. */
  voiceLanguage: Schema.String,
});
export type Brief = typeof Brief.Type;

export const Project = Schema.Struct({
  conversation: Schema.optionalKey(Conversation),
  assetIds: Schema.Array(AssetId),
  brief: Brief,
  cuts: Schema.Array(Cut),
  changedAt: Schema.optionalKey(Schema.String),
  frameRate: FrameRate,
  height: Schema.Int.check(Schema.isGreaterThan(0)),
  id: ProjectId,
  name: Schema.String,
  schemaVersion: Schema.Literal(1),
  width: Schema.Int.check(Schema.isGreaterThan(0)),
});
export type Project = typeof Project.Type;
