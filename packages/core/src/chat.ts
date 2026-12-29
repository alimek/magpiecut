import { Schema as S } from "effect";
import { Colour, Movement, ShotSound, SpeedPercent, Transition } from "./effects.ts";
import { LibraryQuery } from "./library.ts";
import { AssetId, Framing } from "./media.ts";

const text = S.NonEmptyString.check(S.isMaxLength(4000));
const index = S.Int.check(S.isGreaterThanOrEqualTo(0));
const durationMs = S.Int.check(S.isBetween({ minimum: 1, maximum: 600_000 }));
const item = S.NonEmptyString.check(S.isMaxLength(80));
const range = { item, startMs: index, endMs: index };
const source = { item, startMs: index, label: text, framing: S.optionalKey(Framing) };

const fades = { fadeInMs: index, fadeOutMs: index };
const sound = S.Struct({
  gainDb: ShotSound.fields.gainDb,
  muted: ShotSound.fields.muted,
  ...fades,
});
const transition = S.Struct({ kind: Transition.fields.kind, durationMs });

export const FilmChange = S.Union([
  S.TaggedStruct("film", {
    title: S.optionalKey(S.NonEmptyString.check(S.isMaxLength(120))),
    aspectRatio: S.optionalKey(S.Literals(["16:9", "9:16", "1:1"])),
    voiceLanguage: S.optionalKey(S.NonEmptyString.check(S.isMaxLength(35))),
  }),
  S.TaggedStruct("add", { ...source, durationMs, index: S.optionalKey(index) }),
  S.TaggedStruct("move", { index, to: index }),
  S.TaggedStruct("trim", { index, startMs: index, durationMs }),
  S.TaggedStruct("replace", { index, ...source }),
  S.TaggedStruct("remove", { index }),
  S.TaggedStruct("speed", { index, speedPercent: S.NullOr(SpeedPercent) }),
  S.TaggedStruct("colour", { index, colour: S.NullOr(Colour) }),
  S.TaggedStruct("movement", { index, movement: S.NullOr(Movement) }),
  S.TaggedStruct("sound", { index, sound: S.NullOr(sound) }),
  S.TaggedStruct("transition", { index, transitionIn: S.NullOr(transition) }),
  S.TaggedStruct("fades", { fades: S.NullOr(S.Struct(fades)) }),
  S.TaggedStruct("titles", {
    titles: S.Array(
      S.Struct({
        text,
        style: S.Literals(["opening", "subtitle", "closing"]),
        startMs: index,
        durationMs,
      }),
    ).check(S.isMaxLength(300)),
  }),
  S.TaggedStruct("voice", {
    lines: S.Array(S.Struct({ text, startMs: index })).check(S.isMaxLength(300)),
  }),
  S.TaggedStruct("music", {
    brief: S.NullOr(
      S.Struct({
        description: text,
        tempoBpm: S.optionalKey(S.Int.check(S.isBetween({ minimum: 1, maximum: 1000 }))),
      }),
    ),
  }),
]);
export type FilmChange = typeof FilmChange.Type;
const answers = <A extends S.Constraint>(moment: A) =>
  S.Array(S.Struct({ label: text, moment: S.optionalKey(moment) })).check(S.isMaxLength(4));

const label = S.NonEmptyString.check(S.isMaxLength(120));
const shots = <A extends S.Constraint>(shot: A) =>
  S.Array(shot).check(S.isMinLength(1), S.isMaxLength(8));
const { kind, mediaKind, quality, from, until } = LibraryQuery.fields;

export const chatTools = {
  search_library: {
    description:
      "Search described moments by word prefixes. Empty query gives an overview. Page with offset. ISO capture dates from inclusive, until exclusive.",
    input: S.Struct({
      query: S.String.check(S.isMaxLength(500)),
      kind,
      mediaKind,
      quality,
      from,
      until,
      offset: S.optionalKey(index),
    }),
  },
  read_footage: {
    description: "Read full descriptions, dimensions and timed moments by item reference.",
    input: S.Struct({ ids: S.Array(item).check(S.isMinLength(1), S.isMaxLength(8)) }),
  },
  look_at: {
    description:
      "See small frames between startMs and endMs in a video. For a photo use zero for both.",
    input: S.Struct(range),
  },
  read_film: {
    description:
      "Read the current draft with zero-based shot indices and times in milliseconds, 50 shots per page from offset.",
    input: S.Struct({ offset: S.optionalKey(index) }),
  },
  edit_film: {
    description:
      'Apply all changes together, in order. Use _tag. Shot indices start at zero and update after each change. add appends unless index supplied. Shot startMs is in the source, durationMs is on screen. replace keeps duration. Speed keeps the source action and shifts later shots. Effects use milliseconds. Set an effect to null to clear it. Use effects sparingly, prefer high frame rates for slow motion and avoid movement over important text. A transition into a shot needs spare footage on both sides of the cut. titles, voice and music replace their whole tracks, timed from film start. Example: {"_tag":"titles","titles":[{"text":"Blue","style":"opening","startMs":0,"durationMs":1000}]}.',
    input: S.Struct({ changes: S.Array(FilmChange).check(S.isMinLength(1), S.isMaxLength(300)) }),
  },
  show_moments: {
    description: "Show up to eight labelled moments in the conversation without changing the film.",
    input: S.Struct({ shots: shots(S.Struct({ ...range, label })) }),
  },
  ask_user: {
    description:
      "End the turn with one question before editing. Offer up to four answers with optional footage ranges.",
    input: S.Struct({ question: text, answers: answers(S.Struct(range)) }),
  },
};

export const ChatQuestion = S.Struct({
  question: text,
  answers: answers(S.Struct({ assetId: AssetId, startMs: index, endMs: index })),
});
export type ChatQuestion = typeof ChatQuestion.Type;
const steps = [
  S.TaggedStruct("Search", { query: S.String, moments: index, files: index }),
  S.TaggedStruct("Read", { assetIds: S.Array(AssetId) }),
  S.TaggedStruct("Look", { assetId: AssetId, startMs: index, endMs: index }),
  S.TaggedStruct("Edited", { changes: S.Array(FilmChange) }),
  S.TaggedStruct("Shots", {
    shots: shots(S.Struct({ assetId: AssetId, startMs: index, endMs: index, label })),
  }),
] as const;
export const ChatStep = S.Union(steps);
export type ChatStep = typeof ChatStep.Type;
export const Conversation = S.Array(
  S.Struct({
    steps: S.optionalKey(S.Array(ChatStep)),
    durationMs: S.optionalKey(index),
    request: text,
    reply: S.String,
    from: S.NullOr(index),
    version: S.optionalKey(index),
    question: S.optionalKey(ChatQuestion),
  }),
);
export type Conversation = typeof Conversation.Type;

export const ChatEvent = S.Union([
  ...steps,
  S.TaggedStruct("Text", { text: S.String }),
  S.TaggedStruct("Question", { question: ChatQuestion }),
]);
export type ChatEvent = typeof ChatEvent.Type;
