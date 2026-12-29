import type { ChatDriver } from "./chat/turn.ts";
import type {
  Brief,
  Thinking,
  ToolOption,
  VoiceCost,
  ToolBlock,
  UseTerms,
  VoiceSource,
} from "@magpiecut/core";
import { Effect, Schema } from "effect";
import { InvalidAnswer } from "./errors.ts";
import type { ToolFailed, ToolId, ToolTimedOut } from "./errors.ts";

export type ToolInfo = {
  readonly account: ToolOption["account"];
  readonly cost: VoiceCost;
  readonly blocked: ToolBlock | null;
  readonly voices?: ToolOption["voices"];
  readonly use?: UseTerms;
  readonly canAnswerAsJson: boolean;
  readonly canLookAtPictures: boolean;
  readonly canMakePictures: boolean;
  readonly id: ToolId;
  readonly name: string;
  readonly models?: ToolOption["models"];
  /** All abilities are off when the installed version lacks an option we rely on for safety. */
  readonly version: string;
};

export type AskRequest = {
  readonly jsonSchema: object;
  /** One of the tool's own model names. The tool decides when it is missing. */
  readonly model?: string | undefined;
  /** How long to think first. The tool decides when it is missing. */
  readonly thinking?: Thinking;
  /** Absolute paths of JPEG, PNG or WebP files, in the order the prompt talks about them. */
  readonly pictures: ReadonlyArray<string>;
  readonly prompt: string;
  readonly timeoutMs: number;
};

export type PictureRequest = {
  readonly aspectRatio: Brief["aspectRatio"];
  /** The picture is saved here under a new name. */
  readonly folder: string;
  /** A local picture explicitly supplied by the caller, never a path from the model. */
  readonly reference?: string;
  readonly transparent?: boolean;
  readonly prompt: string;
};

/** An AI command-line tool on this computer. What it returns is untrusted until decoded. */
export type AiTool = {
  readonly chat?: ChatDriver;
  readonly contextTokens?: number;
  readonly ask: (
    request: AskRequest,
  ) => Effect.Effect<
    { readonly answer: unknown; readonly model: string },
    InvalidAnswer | ToolFailed | ToolTimedOut
  >;
  readonly info: ToolInfo;
  readonly speech?: VoiceSource;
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
