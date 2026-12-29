import { writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, join } from "node:path";
import { Effect, Schema } from "effect";
import { InvalidAnswer, ToolFailed } from "../errors.ts";
import { runProcess } from "../process.ts";
import type { AiTool } from "../tool.ts";
import {
  collectPicture,
  copyPictures,
  decodeLines,
  failure,
  parseJson,
  picturePrompt,
  temporaryFolder,
} from "./shared.ts";

/** Checked against Codex 0.180.0. https://developers.openai.com/codex/cli/reference */
const LOCKED_DOWN = [
  "--ephemeral",
  // Leaves out the user's own settings and servers, but keeps the sign-in.
  "--ignore-user-config",
  "--ignore-rules",
  "--skip-git-repo-check",
  "--no-subagents",
  "--sandbox",
  "read-only",
  "--web-search",
  "disabled",
  // Refuse instead of waiting for somebody to approve.
  "--config",
  'approval_policy="never"',
];

const PICTURES = "image_generation";
/** The sandbox alone would still let commands read the user's files, so the tools go too. */
const DISABLED_FEATURES = [
  "apps",
  "browser_use",
  "computer_use",
  "hooks",
  "in_app_browser",
  "plugins",
  "shell_tool",
  "unified_exec",
  "view_image",
];

export const codexOptions = [
  ...LOCKED_DOWN.filter((option) => option.startsWith("--")),
  "--image",
  "--output-schema",
];
export const codexFeatures = [...DISABLED_FEATURES, PICTURES];

const Event = Schema.Union([
  Schema.Struct({ thread_id: Schema.String, type: Schema.Literal("thread.started") }),
  Schema.Struct({
    item: Schema.Struct({ text: Schema.String, type: Schema.Literal("agent_message") }),
    type: Schema.Literal("item.completed"),
  }),
  Schema.Struct({ type: Schema.Literal("turn.completed") }),
  Schema.Struct({
    error: Schema.Struct({ message: Schema.String }),
    type: Schema.Literal("turn.failed"),
  }),
  Schema.Struct({ message: Schema.String, type: Schema.Literal("error") }),
]);

const tool = "codex";

const run = Effect.fnUntraced(function* (options: {
  readonly args: ReadonlyArray<string>;
  readonly command: string;
  readonly cwd: string;
  readonly prompt: string;
  readonly timeoutMs: number;
}) {
  const result = yield* runProcess({
    args: [
      "exec",
      ...LOCKED_DOWN,
      ...DISABLED_FEATURES.flatMap((feature) => ["--disable", feature]),
      ...options.args,
      "--json",
      "-",
    ],
    command: options.command,
    cwd: options.cwd,
    stdin: options.prompt,
    timeoutMs: options.timeoutMs,
    tool,
  });
  const events = decodeLines(Event, result.stdout);
  if (!events.some((event) => event.type === "turn.completed")) {
    const failed = events.find((event) => event.type === "turn.failed");
    const error = events.findLast((event) => event.type === "error");
    return yield* failure(tool, result, failed?.error.message ?? error?.message);
  }
  return events;
});

export const askCodex = (command: string): AiTool["ask"] =>
  Effect.fnUntraced(function* ({ jsonSchema, model, pictures, prompt, timeoutMs }) {
    const folder = yield* temporaryFolder(tool);
    const copies = yield* copyPictures(tool, pictures, folder);
    const schemaPath = join(folder, "answer.schema.json");
    yield* Effect.tryPromise({
      catch: (error) => new ToolFailed({ message: String(error), tool }),
      try: () => writeFile(schemaPath, JSON.stringify(jsonSchema)),
    });
    const events = yield* run({
      args: [
        "--disable",
        PICTURES,
        "--output-schema",
        basename(schemaPath),
        ...copies.flatMap(({ path }) => ["--image", basename(path)]),
        ...(model === undefined ? [] : ["--model", model]),
      ],
      command,
      cwd: folder,
      prompt,
      timeoutMs,
    });
    const message = events.findLast((event) => event.type === "item.completed");
    if (!message) {
      return yield* new InvalidAnswer({ message: "The tool did not answer.", tool });
    }
    // Codex doesn't say which model it chose.
    return { answer: yield* parseJson(tool, message.item.text), model: model ?? tool };
  }, Effect.scoped);

export const makePictureWithCodex = (command: string, timeoutMs: number): AiTool["makePicture"] =>
  Effect.fnUntraced(function* (request) {
    const events = yield* run({
      args: ["--enable", PICTURES],
      command,
      cwd: yield* temporaryFolder(tool),
      prompt: picturePrompt(request),
      timeoutMs,
    });
    const thread = events.find((event) => event.type === "thread.started")?.thread_id;
    if (thread === undefined || !/^[\da-f-]+$/iu.test(thread)) {
      return yield* new InvalidAnswer({ message: "The tool did not name its conversation.", tool });
    }
    const home = process.env["CODEX_HOME"] ?? join(homedir(), ".codex");
    return yield* collectPicture(tool, join(home, "generated_images", thread), request.folder);
  }, Effect.scoped);
