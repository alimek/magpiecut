import { Schema } from "effect";
import type { Effect } from "effect";

/** What may be done with a film that uses something somebody else's program or service has made. */
export const UseTerms = Schema.Struct({
  /**
   * `private`: to keep and to show privately, but not to publish.
   * `nonCommercial`: to publish, as long as nobody earns from it.
   * `anything`: to publish and to earn from.
   */
  allows: Schema.Literals(["private", "nonCommercial", "anything"]),
  /** What has to be written next to a published film, word for word. */
  credit: Schema.optionalKey(Schema.NonEmptyString),
  /** Where the terms can be read. */
  termsUrl: Schema.optionalKey(Schema.String),
});
export type UseTerms = typeof UseTerms.Type;

/** Who pays for speech. */
export const VoiceCost = Schema.Union([
  Schema.TaggedStruct("Free", {}),
  /** Part of a subscription the person already has. */
  Schema.TaggedStruct("Subscription", {}),
  /** Charged each time. Never picked without asking. */
  Schema.TaggedStruct("PerUse", {
    /** Missing when the service doesn't say. */
    per1000Characters: Schema.optionalKey(
      Schema.Struct({ amount: Schema.Finite, currency: Schema.String }),
    ),
  }),
]);
export type VoiceCost = typeof VoiceCost.Type;

export const Voice = Schema.Struct({
  cost: VoiceCost,
  /** Unique among all sources. Begins with the source and a colon, except for macOS voices. */
  id: Schema.String,
  /** BCP 47 language tag, such as `pl-PL`. */
  language: Schema.String,
  name: Schema.String,
  quality: Schema.Literals(["standard", "enhanced", "premium"]),
  /** `macos`, or the tool that speaks. */
  source: Schema.String,
  use: UseTerms,
});
export type Voice = typeof Voice.Type;

/** Apple's licence, section 2F: personal, non-commercial use, and no public sharing. */
const MACOS_USE: UseTerms = { allows: "private", termsUrl: "https://www.apple.com/legal/sla/" };
export const macOSVoice = { cost: { _tag: "Free" }, source: "macos", use: MACOS_USE } as const;

/** A source can't speak now. The film stays as it was. */
export class VoiceSourceFailed extends Schema.TaggedError<VoiceSourceFailed>()(
  "VoiceSourceFailed",
  {
    message: Schema.String,
    reason: Schema.optionalKey(Schema.Literals(["limitReached", "signedOut"])),
    source: Schema.String,
  },
) {}

/** A program or a service that speaks, beside macOS. */
export type VoiceSource = {
  readonly id: string;
  /** The voices that speak a language. It must cost nothing and send nothing about a film. */
  readonly listVoices: (language: string) => Effect.Effect<ReadonlyArray<Voice>, VoiceSourceFailed>;
  /**
   * Speaks a text into a new file inside `folder`, in any format macOS can read, and returns its
   * absolute path. `use` is what the account allows at this moment, so it stays with the recording.
   */
  readonly speak: (request: {
    readonly folder: string;
    readonly text: string;
    readonly voiceId: string;
  }) => Effect.Effect<{ readonly file: string; readonly use: UseTerms }, VoiceSourceFailed>;
};
