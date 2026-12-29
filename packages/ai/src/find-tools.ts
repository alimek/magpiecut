import { Tool } from "@magpiecut/core";
import { cliChat } from "./chat/cli.ts";
import { readFile } from "node:fs/promises";
import { homedir, release } from "node:os";
import { join } from "node:path";
import { Schema, Effect } from "effect";
import { ToolFailed } from "./errors.ts";
import { findExecutable, runProcess } from "./process.ts";
import type { ToolRole } from "@magpiecut/core";
import type { AiTool } from "./tool.ts";
import { knownTools } from "./catalog.ts";
import type { KnownTool } from "./catalog.ts";
import { macVoices } from "./tools/macos.ts";
import { temporaryFolder } from "./tools/shared.ts";

// Reading an allowance goes over the network. A slow answer must not look like a missing tool.
const CHECK_TIMEOUT_MS = 15_000;
const PICTURE_TIMEOUT_MS = 5 * 60_000;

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
const inspect = Effect.fnUntraced(
  function* (known: KnownTool, helper?: string) {
    const command = known.id === "macos" ? helper : yield* findExecutable(known.command);
    if (command === undefined) {
      return [];
    }
    const cwd = yield* temporaryFolder(known.id);
    const output = (args: ReadonlyArray<string>, statusOnly = false) =>
      runProcess({
        args,
        command,
        cwd,
        timeoutMs: CHECK_TIMEOUT_MS,
        tool: known.id,
      }).pipe(
        Effect.map(({ stderr, stdout, exitCode }) =>
          exitCode === 0 || statusOnly ? stdout + stderr : "",
        ),
        // A tool that can't even print its help is installed, but no use to us.
        Effect.orElseSucceed(() => ""),
      );
    const expects = known.expects ?? [];
    const [version, ...outputs] = yield* Effect.all(
      [
        known.id === "macos" ? Effect.succeed(release()) : output(["--version"]),
        ...expects.map(({ args }) => output(args)),
      ],
      { concurrency: "unbounded" },
    );
    const parsedVersion = /\d+(?:\.\d+)+/u.exec(version ?? "")?.[0];
    const works =
      !!parsedVersion &&
      expects.every(({ words }, index) => {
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
    const [status, modelList, voices] = yield* Effect.all(
      [
        works && known.status
          ? output(known.status.args, true).pipe(Effect.map(known.status.read))
          : Effect.succeed("unknown" as const),
        works && known.id === "antigravity" ? output(["models"]) : Effect.succeed(""),
        known.id === "macos"
          ? output(["voices"]).pipe(Effect.map(macVoices))
          : Effect.succeed(undefined),
      ],
      { concurrency: "unbounded" },
    );
    const local = known.cost._tag === "Free";
    const blocked = known.unverified
      ? "unverified"
      : !works
        ? "incompatible"
        : voices && voices.length === 0
          ? "noVoices"
          : local
            ? null
            : status === "signedOut" || status === "limitReached"
              ? status
              : status === "subscription"
                ? null
                : "checkAccount";
    const models =
      known.id === "codex"
        ? yield* codexModels
        : known.id === "antigravity" && works
          ? modelList
              .split("\n")
              .flatMap((line) => line.match(/^gemini-[a-z0-9.-]+(?=\s)/u)?.[0] ?? [])
          : [];
    const ask = known.ask?.(command);
    const tool: AiTool = {
      ...(!blocked && Schema.is(Tool)(known.id) && { chat: cliChat(known.id, command) }),
      ask:
        !blocked && ask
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
      ...(!blocked && known.speech && { speech: known.speech(command) }),
      info: {
        ...(known.use && { use: known.use }),
        account: local
          ? "local"
          : status === "signedOut"
            ? "signedOut"
            : status === "unknown"
              ? "unknown"
              : "signedIn",
        blocked,
        cost: status === "perUse" ? { _tag: "PerUse" } : known.cost,
        ...(voices && { voices }),
        canAnswerAsJson: !blocked && !!ask,
        canLookAtPictures: !blocked && !!ask,
        canMakePictures: !blocked && known.makePicture !== undefined,
        id: known.id,
        models,
        name: known.name,
        version: parsedVersion ?? "unknown",
      },
      makePicture:
        !blocked && known.makePicture
          ? known.makePicture(command, PICTURE_TIMEOUT_MS)
          : unavailable,
    };
    return [tool];
  },
  Effect.scoped,
  Effect.orElseSucceed(() => []),
);

/** Only bounded help, version, account, model and installed-voice probes. */
export const discoverTools = (
  helper?: string,
  role?: ToolRole,
): Effect.Effect<ReadonlyArray<AiTool>> =>
  Effect.forEach(
    knownTools.filter((known) => !role || known.roles.includes(role)),
    (known) => inspect(known, helper),
    { concurrency: "unbounded" },
  ).pipe(Effect.map((found) => found.flat()));

export const findTools = discoverTools();
