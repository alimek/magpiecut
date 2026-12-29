import { tmpdir } from "node:os";
import { Effect } from "effect";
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
  const tool: AiTool = {
    ask: works ? known.ask(command) : unavailable,
    info: {
      canAnswerAsJson: works,
      canLookAtPictures: works,
      canMakePictures: works && known.makePicture !== undefined,
      id: known.id,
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
