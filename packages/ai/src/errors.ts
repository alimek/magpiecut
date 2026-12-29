import { AssetId } from "@magpiecut/core";
import { Schema } from "effect";

export const ToolId = Schema.Literals(["claude", "codex", "antigravity"]);
export type ToolId = typeof ToolId.Type;

/** The tool could not be started or stopped with an error, such as a missing sign-in or a used-up limit. */
export class ToolFailed extends Schema.TaggedError<ToolFailed>()("ToolFailed", {
  message: Schema.String,
  tool: ToolId,
}) {}

export class ToolTimedOut extends Schema.TaggedError<ToolTimedOut>()("ToolTimedOut", {
  message: Schema.String,
  tool: ToolId,
}) {}

/** The tool answered, but not in the form we asked for. */
export class InvalidAnswer extends Schema.TaggedError<InvalidAnswer>()("InvalidAnswer", {
  message: Schema.String,
  tool: ToolId,
}) {}

/** Everything else was described and delivered. Only these items are missing. */
export class FootageNotDescribed extends Schema.TaggedError<FootageNotDescribed>()(
  "FootageNotDescribed",
  {
    items: Schema.Array(Schema.Struct({ assetId: AssetId, reason: Schema.String })),
    message: Schema.String,
  },
) {}

/** The plan still had these problems after every correction. */
export class CutNotPlanned extends Schema.TaggedError<CutNotPlanned>()("CutNotPlanned", {
  message: Schema.String,
  problems: Schema.Array(Schema.String),
}) {}
