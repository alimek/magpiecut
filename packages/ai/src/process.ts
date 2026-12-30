import { StringDecoder } from "node:string_decoder";
import { spawn } from "node:child_process";
import { constants } from "node:fs";
import { access } from "node:fs/promises";
import { homedir, userInfo } from "node:os";
import { delimiter, dirname, isAbsolute, join } from "node:path";
import { Effect } from "effect";
import { ToolFailed, ToolTimedOut } from "./errors.ts";
import type { ToolId } from "./errors.ts";

const MAX_OUTPUT_BYTES = 32 * 1024 * 1024;
const FORCE_KILL_AFTER_MS = 3000;

/** A desktop app started from the Finder gets a short PATH without the places these tools install to. */
const searchPath = (): ReadonlyArray<string> => [
  ...(process.env["PATH"] ?? "").split(delimiter).filter((folder) => isAbsolute(folder)),
  join(homedir(), ".local/bin"),
  join(homedir(), ".cargo/bin"),
  "/opt/homebrew/bin",
  "/usr/local/bin",
  join(homedir(), ".npm-global/bin"),
  join(homedir(), ".bun/bin"),
  join(homedir(), ".volta/bin"),
  join(homedir(), "Library/pnpm"),
];

export const findExecutable = Effect.fnUntraced(function* (name: string) {
  for (const folder of searchPath()) {
    const path = join(folder, name);
    const found = yield* Effect.promise(() =>
      access(path, constants.X_OK).then(
        () => true,
        () => false,
      ),
    );
    if (found) {
      return path;
    }
  }
  return undefined;
});

export type ProcessRequest = {
  readonly args: ReadonlyArray<string>;
  readonly command: string;
  readonly cwd: string;
  readonly stdin?: string;
  readonly home?: string;
  /** A line-oriented protocol. Return null to close stdin, undefined to wait. */
  readonly respond?: (line: string) => string | null | undefined;
  readonly onLine?: (line: string) => void;
  readonly timeoutMs: number;
  readonly tool: ToolId;
};

export type ProcessResult = {
  readonly exitCode: number | null;
  readonly stderr: string;
  readonly stdout: string;
};

/**
 * Runs a program without a shell. It leads its own process group, so when the caller cancels or
 * time runs out, everything it started stops with it.
 */
export const runProcess = ({
  args,
  command,
  cwd,
  home,
  onLine,
  respond,
  stdin = "",
  timeoutMs,
  tool,
}: ProcessRequest): Effect.Effect<ProcessResult, ToolFailed | ToolTimedOut> =>
  Effect.callback<ProcessResult, ToolFailed>((resume) => {
    const child = spawn(command, args, {
      cwd,
      detached: true,
      // Do not accidentally use a shell API key instead of the subscription we checked.
      env: {
        HOME: home ?? homedir(),
        // Claude Code looks up its sign-in in the macOS Keychain by this name.
        USER: userInfo().username,
        TMPDIR: process.env["TMPDIR"],
        CODEX_HOME: home ? join(home, ".codex") : process.env["CODEX_HOME"],
        CLAUDE_CONFIG_DIR: process.env["CLAUDE_CONFIG_DIR"],
        PATH: [dirname(command), ...searchPath()].join(delimiter),
      },
      stdio: ["pipe", "pipe", "pipe"],
    });
    const stdout: Array<Buffer> = [];
    const stderr: Array<Buffer> = [];
    let size = 0;
    let closed = false;

    const signalGroup = (signal: NodeJS.Signals) => {
      if (child.pid !== undefined) {
        try {
          process.kill(-child.pid, signal);
        } catch {
          // The whole group has already ended.
        }
      }
    };
    const collect = (chunks: Array<Buffer>) => (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_OUTPUT_BYTES) {
        signalGroup("SIGKILL");
        resume(
          Effect.fail(new ToolFailed({ message: "The tool returned too much output.", tool })),
        );
      } else {
        chunks.push(chunk);
      }
    };

    const decoder = new StringDecoder();
    let pending = "";
    child.stdout.on("data", (chunk: Buffer) => {
      collect(stdout)(chunk);
      if ((onLine || respond) && size <= MAX_OUTPUT_BYTES) {
        const lines = (pending + decoder.write(chunk)).split("\n");
        pending = lines.pop() ?? "";
        for (const line of lines) {
          onLine?.(line);
          if (respond && !child.stdin.writableEnded) {
            const next = respond(line);
            if (next === null) {
              child.stdin.end();
            } else if (next !== undefined) {
              child.stdin.write(next);
            }
          }
        }
      }
    });
    child.stderr.on("data", collect(stderr));
    // A tool that stops early closes its input. Its exit code and output say why.
    child.stdin.on("error", () => undefined);
    child.on("error", (error) => {
      closed = child.pid === undefined;
      resume(Effect.fail(new ToolFailed({ message: error.message, tool })));
    });
    child.on("close", (exitCode) => {
      if (pending) {
        onLine?.(pending);
      }
      closed = true;
      resume(
        Effect.succeed({
          exitCode,
          stderr: Buffer.concat(stderr).toString(),
          stdout: Buffer.concat(stdout).toString(),
        }),
      );
    });
    if (respond) {
      child.stdin.write(stdin);
    } else {
      child.stdin.end(stdin);
    }

    return Effect.callback<void>((stopped) => {
      if (closed) {
        stopped(Effect.void);
        return;
      }
      const force = setTimeout(() => {
        signalGroup("SIGKILL");
      }, FORCE_KILL_AFTER_MS);
      child.once("close", () => {
        clearTimeout(force);
        stopped(Effect.void);
      });
      signalGroup("SIGTERM");
    });
  }).pipe(
    Effect.timeoutOrElse({
      duration: timeoutMs,
      orElse: () =>
        Effect.fail(
          new ToolTimedOut({
            message: `The tool did not finish within ${Math.round(timeoutMs / 1000)} seconds.`,
            tool,
          }),
        ),
    }),
  );
