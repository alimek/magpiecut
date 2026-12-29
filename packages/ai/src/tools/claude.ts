import { readFile } from "node:fs/promises";
import { Effect, Schema } from "effect";
import { InvalidAnswer, ToolFailed } from "../errors.ts";
import { runProcess } from "../process.ts";
import type { AiTool } from "../tool.ts";
import { copyPictures, decodeLines, failure, temporaryFolder } from "./shared.ts";

/** Checked against Claude Code 2.1.358. https://code.claude.com/docs/en/headless */
const LOCKED_DOWN = [
  // No tools at all: it can't read or edit files, run commands or browse.
  "--tools",
  "",
  // Leaves out the user's own instructions, hooks, plugins and servers, but keeps the sign-in.
  "--safe-mode",
  "--strict-mcp-config",
  "--disable-slash-commands",
  "--no-chrome",
  "--no-session-persistence",
  "--permission-mode",
  "dontAsk",
];

export const claudeOptions = [
  ...LOCKED_DOWN.filter((option) => option.startsWith("--")),
  "--effort",
  "--input-format",
  "--json-schema",
  "--system-prompt",
];

const Event = Schema.Union([
  Schema.Struct({
    model: Schema.String,
    subtype: Schema.Literal("init"),
    type: Schema.Literal("system"),
  }),
  Schema.Struct({
    is_error: Schema.Boolean,
    result: Schema.optionalKey(Schema.String),
    structured_output: Schema.optionalKey(Schema.Unknown),
    type: Schema.Literal("result"),
  }),
]);

const tool = "claude";

export const askClaude = (command: string): AiTool["ask"] =>
  Effect.fnUntraced(function* ({ jsonSchema, model, pictures, prompt, thinking, timeoutMs }) {
    const folder = yield* temporaryFolder(tool);
    const copies = yield* copyPictures(tool, pictures, folder);
    // Without a number beside each picture the model can mix up which one is which.
    const images = yield* Effect.forEach(copies, ({ path, type }, index) =>
      Effect.tryPromise({
        catch: (error) => new ToolFailed({ message: String(error), tool }),
        try: async () => [
          { text: `Picture ${index + 1}:`, type: "text" },
          {
            source: {
              data: await readFile(path, "base64"),
              media_type: `image/${type}`,
              type: "base64",
            },
            type: "image",
          },
        ],
      }),
    );
    const result = yield* runProcess({
      args: [
        "--print",
        ...LOCKED_DOWN,
        "--input-format",
        "stream-json",
        "--output-format",
        "stream-json",
        "--verbose",
        "--json-schema",
        JSON.stringify(jsonSchema),
        "--system-prompt",
        "You answer one request from a film editing app.",
        ...(model === undefined ? [] : ["--model", model]),
        ...(thinking === undefined ? [] : ["--effort", thinking]),
      ],
      command,
      cwd: folder,
      stdin: `${JSON.stringify({
        message: { content: [...images.flat(), { text: prompt, type: "text" }], role: "user" },
        type: "user",
      })}\n`,
      timeoutMs,
      tool,
    });
    const events = decodeLines(Event, result.stdout);
    const answer = events.findLast((event) => event.type === "result");
    if (!answer || answer.is_error) {
      return yield* failure(tool, result, answer?.result);
    }
    if (answer.structured_output === undefined) {
      return yield* new InvalidAnswer({ message: "The answer was not JSON.", tool });
    }
    return {
      answer: answer.structured_output,
      model: events.find((event) => event.type === "system")?.model ?? model ?? tool,
    };
  }, Effect.scoped);

const Status = Schema.fromJsonString(
  Schema.Struct({
    loggedIn: Schema.Boolean,
    authMethod: Schema.optionalKey(Schema.String),
    apiProvider: Schema.optionalKey(Schema.String),
  }),
);
export function claudeAccount(output: string) {
  const status = Schema.decodeOption(Status)(output);
  if (status._tag === "None") {
    return "unknown";
  }
  if (!status.value.loggedIn) {
    return "signedOut";
  }
  return status.value.apiProvider === "firstParty" &&
    ["claude.ai", "oauth_token"].includes(status.value.authMethod ?? "")
    ? "subscription"
    : "perUse";
}
