import { Schema } from "effect";

/** The user has not given MagpieCut access to Photos, or took it back. */
export class NoPhotosAccess extends Schema.TaggedError<NoPhotosAccess>()("NoPhotosAccess", {
  message: Schema.String,
}) {}

/** The album, item or file was deleted, moved, or left out of the user's limited selection. */
export class MediaGone extends Schema.TaggedError<MediaGone>()("MediaGone", {
  message: Schema.String,
}) {}

/** The data is only in iCloud and the caller did not allow a download. */
export class NotOnThisMac extends Schema.TaggedError<NotOnThisMac>()("NotOnThisMac", {
  message: Schema.String,
}) {}

/** iCloud did not deliver the data, for example because the Mac is offline. */
export class DownloadFailed extends Schema.TaggedError<DownloadFailed>()("DownloadFailed", {
  message: Schema.String,
}) {}

/** The file is damaged, of an unsupported type, or has no video to take frames from. */
export class MediaUnreadable extends Schema.TaggedError<MediaUnreadable>()("MediaUnreadable", {
  message: Schema.String,
}) {}

/** The target folder cannot be written to, or the disk is full. */
export class WriteFailed extends Schema.TaggedError<WriteFailed>()("WriteFailed", {
  message: Schema.String,
}) {}

/** A program this package runs is not where the app said it would be. */
export class HelperMissing extends Schema.TaggedError<HelperMissing>()("HelperMissing", {
  helper: Schema.Literals(["magpie-photos", "ffprobe"]),
  message: Schema.String,
}) {}

/** A helper crashed or answered in a way we don't understand. This is a bug, not a user problem. */
export class HelperFailed extends Schema.TaggedError<HelperFailed>()("HelperFailed", {
  message: Schema.String,
}) {}

export type MediaLibraryError =
  | DownloadFailed
  | HelperFailed
  | HelperMissing
  | MediaGone
  | MediaUnreadable
  | NoPhotosAccess
  | NotOnThisMac
  | WriteFailed;
