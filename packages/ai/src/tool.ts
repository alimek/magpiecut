import type { Brief } from "@magpiecut/core";
import { Effect, Schema } from "effect";
import { InvalidAnswer } from "./errors.ts";
import type { ToolFailed, ToolId, ToolTimedOut } from "./errors.ts";

export type ToolInfo = {
  readonly canAnswerAsJson: boolean;
  readonly canLookAtPictures: boolean;
  readonly canMakePictures: boolean;
  readonly id: ToolId;
  readonly name: string;
  readonly models?: ReadonlyArray<string>;
  /** All abilities are off when the installed version lacks an option we rely on for safety. */
  readonly version: string;
};

export type AskRequest = {
  readonly jsonSchema: object;
  /** One of the tool's own model names. The tool decides when it is missing. */
  readonly model?: string | undefined;
  /** Absolute paths of JPEG, PNG or WebP files, in the order the prompt talks about them. */
  readonly pictures: ReadonlyArray<string>;
  readonly prompt: string;
  readonly timeoutMs: number;
};

export type PictureRequest = {
  readonly aspectRatio: Brief["aspectRatio"];
  /** The picture is saved here under a new name. */
  readonly folder: string;
  readonly prompt: string;
};

/** An AI command-line tool on this computer. What it returns is untrusted until decoded. */
export type AiTool = {
  readonly ask: (
    request: AskRequest,
  ) => Effect.Effect<
    { readonly answer: unknown; readonly model: string },
    InvalidAnswer | ToolFailed | ToolTimedOut
  >;
  readonly info: ToolInfo;
  /** Returns the name of the new file inside `folder`. */
  readonly makePicture: (
    request: PictureRequest,
  ) => Effect.Effect<string, InvalidAnswer | ToolFailed | ToolTimedOut>;
};

export const askTool = Effect.fnUntraced(function* <A, I>(
  tool: AiTool,
  answer: Schema.Codec<A, I>,
  request: Omit<AskRequest, "jsonSchema">,
) {
  const { schema } = Schema.toJsonSchemaDocument(answer, { onExcessProperty: "error" });
  const result = yield* tool.ask({ ...request, jsonSchema: schema });
  const value = yield* Schema.decodeUnknownEffect(answer)(result.answer).pipe(
    Effect.mapError((error) => new InvalidAnswer({ message: error.message, tool: tool.info.id })),
  );
  return { model: result.model, value };
});
