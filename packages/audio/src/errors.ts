import { ClipId } from "@magpiecut/core";
import { Schema } from "effect";

/** The chosen voice was removed from this Mac. */
export class VoiceMissing extends Schema.TaggedError<VoiceMissing>()("VoiceMissing", {
  message: Schema.String,
}) {}

/** The text has nothing a voice can read, for example only spaces. */
export class NothingSpoken extends Schema.TaggedError<NothingSpoken>()("NothingSpoken", {
  message: Schema.String,
}) {}

/** The cut has no lines to speak. */
export class NoVoiceScript extends Schema.TaggedError<NoVoiceScript>()("NoVoiceScript", {
  message: Schema.String,
}) {}

/** This line can't be recorded as it is. Nothing was changed. */
export class VoiceLineRejected extends Schema.TaggedError<VoiceLineRejected>()(
  "VoiceLineRejected",
  {
    lineId: ClipId,
    message: Schema.String,
    reason: Schema.Literals(["empty", "nothingSpoken", "unknown"]),
  },
) {}

/** What the user recorded, or picked for a line, can't be read as their voice. */
export class VoiceFileUnusable extends Schema.TaggedError<VoiceFileUnusable>()(
  "VoiceFileUnusable",
  {
    message: Schema.String,
    reason: Schema.Literals(["tooLong", "unreadable", "unsupportedType"]),
  },
) {}

/** The file is gone, damaged, protected, or not music we can use. */
export class MusicUnusable extends Schema.TaggedError<MusicUnusable>()("MusicUnusable", {
  message: Schema.String,
  reason: Schema.Literals(["missing", "tooShort", "unreadable", "unsupportedType"]),
}) {}

/** The project folder cannot be written to, or the disk is full. */
export class WriteFailed extends Schema.TaggedError<WriteFailed>()("WriteFailed", {
  message: Schema.String,
}) {}

/** `magpie-audio` is not where the app said it would be. */
export class HelperMissing extends Schema.TaggedError<HelperMissing>()("HelperMissing", {
  message: Schema.String,
}) {}

/** The helper crashed or answered in a way we don't understand. This is a bug, not a user problem. */
export class HelperFailed extends Schema.TaggedError<HelperFailed>()("HelperFailed", {
  message: Schema.String,
}) {}
