import { mkdir, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { Effect, Schema } from "effect";
import { InvalidAnswer, ToolFailed } from "../errors.ts";
import { modelArgs } from "../model-args.ts";
import { runProcess } from "../process.ts";
import type { AiTool } from "../tool.ts";
import {
  collectPicture,
  copyPictures,
  decodeLines,
  failure,
  pictureInput,
  temporaryFolder,
} from "./shared.ts";

/** Checked against Antigravity CLI 1.6.4. https://antigravity.google/docs/cli/headless/ */
export const antigravityOptions = [
  "agent",
  "disable-slash-commands",
  "input-format",
  "json-schema",
  "no-server",
  "sandbox",
  "settings",
].map((option) => `--${option}`);

const AGENT = "magpiecut";

/** Permissions can't turn off web search or subagents. An agent that lists its tools can. */
const agentFile = (tools: ReadonlyArray<string>) => `---
name: ${AGENT}
description: Answers one request from MagpieCut
tools:
${tools.map((name) => `  - ${name}`).join("\n")}
mainAgent: true
excludeDefaultComponents: true
inheritMcp: false
---
You answer one request from a film editing app.
`;

/** For this run only. These replace the user's own permission rules, which may be wider. */
const settings = (folder: string) => ({
  agentMode: "",
  allowNonWorkspaceAccess: false,
  enableTerminalSandbox: true,
  permissions: {
    allow: [`read_file(${folder})`],
    deny: ["write_file(*)", "command(*)", "read_url(*)", "execute_url(*)", "mcp(*)"],
  },
  sharedServer: "off",
  toolPermission: "request-review",
});

const Event = Schema.Union([
  Schema.Struct({
    event: Schema.Literal("init"),
    init: Schema.Struct({ model: Schema.String }),
  }),
  Schema.Struct({
    event: Schema.Literal("step_update"),
    step_update: Schema.Struct({
      state: Schema.Literal("ERROR"),
      tool_info: Schema.Struct({ error: Schema.Struct({ message: Schema.String }) }),
    }),
  }),
  Schema.Struct({
    event: Schema.Literal("result"),
    result: Schema.Struct({
      conversation_id: Schema.String,
      error: Schema.optionalKey(Schema.String),
      status: Schema.String,
      structured_output: Schema.optionalKey(Schema.Unknown),
    }),
  }),
]);

const tool = "antigravity";

const run = Effect.fnUntraced(function* (options: {
  readonly args: ReadonlyArray<string>;
  readonly command: string;
  readonly folder: string;
  readonly prompt: string;
  readonly timeoutMs: number;
  readonly tools: ReadonlyArray<string>;
}) {
  const agents = join(options.folder, ".agents/agents");
  yield* Effect.tryPromise({
    catch: (error) => new ToolFailed({ message: String(error), tool }),
    try: async () => {
      await mkdir(agents, { recursive: true });
      await writeFile(join(agents, `${AGENT}.md`), agentFile(options.tools));
    },
  });
  const result = yield* runProcess({
    args: [
      "--agent",
      AGENT,
      "--settings",
      JSON.stringify(settings(options.folder)),
      "--sandbox",
      "--no-server",
      "--disable-slash-commands",
      "--input-format",
      "stream-json",
      "--output-format",
      "stream-json",
      ...options.args,
    ],
    command: options.command,
    cwd: options.folder,
    stdin: `${JSON.stringify({ event: "user", message: { content: options.prompt } })}\n`,
    timeoutMs: options.timeoutMs,
    tool,
  });
  const events = decodeLines(Event, result.stdout);
  const results = events.filter((event) => event.event === "result");
  const answer = results.length === 1 ? results[0]?.result : undefined;
  // A failed tool step can still end the conversation with SUCCESS.
  // A later successful retry with a structured answer takes precedence.
  const failed = events.findLast((event) => event.event === "step_update");
  const reason = answer?.error || failed?.step_update.tool_info.error.message;
  if (
    result.exitCode !== 0 ||
    answer?.status !== "SUCCESS" ||
    ((options.tools.includes("generate_image") || answer.structured_output === undefined) && reason)
  ) {
    return yield* failure(tool, result, reason);
  }
  return { ...answer, model: events.find((event) => event.event === "init")?.init.model };
});

export const askAntigravity = (command: string): AiTool["ask"] =>
  Effect.fnUntraced(function* ({ jsonSchema, model, pictures, prompt, thinking, timeoutMs }) {
    const folder = yield* temporaryFolder(tool);
    const copies = yield* copyPictures(tool, pictures, folder);
    // read_file requires absolute paths. Only expose neutral copies in the temporary workspace.
    const list = copies.map(({ path }, index) => `${index + 1}. ${path}`).join("\n");
    const answer = yield* run({
      args: ["--json-schema", JSON.stringify(jsonSchema), ...modelArgs(tool, model, thinking)],
      command,
      folder,
      prompt:
        copies.length === 0
          ? prompt
          : `First open every one of these pictures with read_file:\n${list}\n\n${prompt}`,
      timeoutMs,
      tools: copies.length === 0 ? ["finish"] : ["read_file", "finish"],
    });
    if (answer.structured_output === undefined) {
      return yield* new InvalidAnswer({ message: "The answer was not JSON.", tool });
    }
    return { answer: answer.structured_output, model: answer.model ?? model ?? tool };
  }, Effect.scoped);

export const makePictureWithAntigravity = (
  command: string,
  timeoutMs: number,
): AiTool["makePicture"] =>
  Effect.fnUntraced(function* (request) {
    const input = yield* pictureInput(tool, request);
    const answer = yield* run({
      args: [],
      command,
      folder: input.folder,
      prompt: input.prompt,
      timeoutMs,
      tools: ["generate_image"],
    });
    return yield* collectPicture(
      tool,
      join(homedir(), ".gemini/antigravity-cli/brain"),
      answer.conversation_id,
      request,
    );
  }, Effect.scoped);

const Usage = Schema.fromJsonString(
  Schema.Struct({
    status: Schema.Literal("SUCCESS"),
    command: Schema.Struct({
      data: Schema.Struct({
        groups: Schema.Array(
          Schema.Struct({
            buckets: Schema.Array(
              Schema.Struct({ id: Schema.String, remaining_fraction: Schema.Finite }),
            ),
          }),
        ),
      }),
    }),
  }),
);
export function antigravityAccount(output: string) {
  const usage = Schema.decodeOption(Usage)(output);
  if (usage._tag === "None") {
    return /not (?:logged|signed) in|please (?:log|sign) in/iu.test(output)
      ? "signedOut"
      : "unknown";
  }
  const limits = usage.value.command.data.groups
    .flatMap(({ buckets }) => buckets)
    .filter(({ id }) => id.startsWith("gemini-"));
  if (!limits.length) {
    return "unknown";
  }
  return limits.some(({ remaining_fraction }) => remaining_fraction <= 0)
    ? "limitReached"
    : "subscription";
}
