import { readFile } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { Schema, Effect } from "effect";
import { ToolFailed } from "./errors.ts";
import type { ToolId } from "./errors.ts";
import { findExecutable, runProcess } from "./process.ts";
import type { AiTool } from "./tool.ts";
import {
  antigravityOptions,
  askAntigravity,
  makePictureWithAntigravity,
} from "./tools/antigravity.ts";
import { askClaude, claudeOptions } from "./tools/claude.ts";
import { askCodex, codexFeatures, codexOptions, makePictureWithCodex } from "./tools/codex.ts";

const CHECK_TIMEOUT_MS = 15_000;
const PICTURE_TIMEOUT_MS = 5 * 60_000;

type KnownTool = {
  readonly ask: (command: string) => AiTool["ask"];
  readonly command: string;
  /** Commands whose output has to mention every one of these words. */
  readonly expects: ReadonlyArray<{
    readonly args: ReadonlyArray<string>;
    readonly words: ReadonlyArray<string>;
  }>;
  readonly id: ToolId;
  readonly makePicture?: (command: string, timeoutMs: number) => AiTool["makePicture"];
  readonly name: string;
};

const KNOWN_TOOLS: ReadonlyArray<KnownTool> = [
  {
    ask: askClaude,
    command: "claude",
    expects: [{ args: ["--help"], words: claudeOptions }],
    id: "claude",
    name: "Claude Code",
  },
  {
    ask: askCodex,
    command: "codex",
    expects: [
      { args: ["exec", "--help"], words: codexOptions },
      { args: ["features", "list"], words: codexFeatures },
    ],
    id: "codex",
    makePicture: makePictureWithCodex,
    name: "Codex",
  },
  {
    ask: askAntigravity,
    command: "agy",
    expects: [{ args: ["--help"], words: antigravityOptions }],
    id: "antigravity",
    makePicture: makePictureWithAntigravity,
    name: "Antigravity",
  },
];

// Codex maintains this catalog for its model picker. A fresh install can lack it.
const catalog = Schema.fromJsonString(
  Schema.Struct({
    models: Schema.Array(
      Schema.Struct({
        slug: Schema.String,
        visibility: Schema.String,
        input_modalities: Schema.Array(Schema.String),
      }),
    ),
  }),
);
const codexModels = Effect.tryPromise(() =>
  readFile(
    join(process.env["CODEX_HOME"] ?? join(homedir(), ".codex"), "models_cache.json"),
    "utf8",
  ),
).pipe(
  Effect.flatMap(Schema.decodeEffect(catalog)),
  Effect.map(({ models }) =>
    models
      .filter((m) => m.visibility === "list" && m.input_modalities.includes("image"))
      .map((m) => m.slug),
  ),
  Effect.orElseSucceed(() => []),
);
const inspect = Effect.fnUntraced(function* (known: KnownTool) {
  const command = yield* findExecutable(known.command);
  if (command === undefined) {
    return [];
  }
  const output = (args: ReadonlyArray<string>) =>
    runProcess({
      args,
      command,
      cwd: tmpdir(),
      timeoutMs: CHECK_TIMEOUT_MS,
      tool: known.id,
    }).pipe(
      Effect.map(({ stderr, stdout }) => stdout + stderr),
      // A tool that can't even print its help is installed, but no use to us.
      Effect.orElseSucceed(() => ""),
    );
  const [version, ...outputs] = yield* Effect.all(
    [output(["--version"]), ...known.expects.map(({ args }) => output(args))],
    { concurrency: "unbounded" },
  );
  const works = known.expects.every(({ words }, index) => {
    const found = new Set(outputs[index]?.split(/[\s,=]+/u));
    return words.every((word) => found.has(word));
  });
  const unavailable = () =>
    Effect.fail(
      new ToolFailed({
        message: `${known.name} can't do this. If it should, update it and try again.`,
        tool: known.id,
      }),
    );
  const models =
    known.id === "codex"
      ? yield* codexModels
      : known.id === "antigravity" && works
        ? (yield* output(["models"]))
            .split("\n")
            .flatMap((line) => line.match(/^gemini-[a-z0-9.-]+(?=\s)/u)?.[0] ?? [])
        : [];
  const ask = known.ask(command);
  const tool: AiTool = {
    ask: works
      ? (request) =>
          ask(request).pipe(
            Effect.catchTag("ToolFailed", (error) =>
              request.model &&
              /(?:model.*(?:not found|not available|unsupported|does not exist|not supported|retired)|(?:invalid|unknown|unsupported) model)/iu.test(
                error.message,
              )
                ? ask({ ...request, model: undefined })
                : Effect.fail(error),
            ),
          )
      : unavailable,
    info: {
      canAnswerAsJson: works,
      canLookAtPictures: works,
      canMakePictures: works && known.makePicture !== undefined,
      id: known.id,
      models,
      name: known.name,
      version: /\d+(?:\.\d+)+/u.exec(version ?? "")?.[0] ?? "unknown",
    },
    makePicture:
      works && known.makePicture ? known.makePicture(command, PICTURE_TIMEOUT_MS) : unavailable,
  };
  return [tool];
});

/** Finds the AI tools installed on this computer. Doesn't check whether the user has signed in. */
export const findTools: Effect.Effect<ReadonlyArray<AiTool>> = Effect.forEach(
  KNOWN_TOOLS,
  inspect,
  { concurrency: "unbounded" },
).pipe(Effect.map((found) => found.flat()));
