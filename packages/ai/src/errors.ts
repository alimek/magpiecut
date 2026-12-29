import { AssetId, ModelServerError, ToolId } from "@magpiecut/core";
import { Schema } from "effect";

export { ToolId };

/** The tool could not be started or stopped with an error, such as a missing sign-in or a used-up limit. */
export class ToolFailed extends Schema.TaggedError<ToolFailed>()("ToolFailed", {
  serverError: Schema.optionalKey(ModelServerError),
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
  missingHandle: Schema.optionalKey(Schema.Boolean),
}) {}

/** Capacity and an HTTP 429 on their own do not prove that the account is exhausted. */
export function toolFailureReason(message: string) {
  if (
    /not (?:logged|signed) in|authentication required|please (?:log|sign) in|OAuth session expired|this login reached its time limit and cannot be renewed/iu.test(
      message,
    )
  ) {
    return "signedOut" as const;
  }
  if (
    /(?:rate|usage) limit (?:reached|exceeded)|quota exceeded|out of credits|hit your usage limit|you have reached your (?:usage )?limit/iu.test(
      message,
    )
  ) {
    return "limitReached" as const;
  }
  return undefined;
}
