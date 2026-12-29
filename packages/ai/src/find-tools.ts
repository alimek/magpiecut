import { CliTool, Thinking } from "@magpiecut/core";
import { cliChat } from "./chat/cli.ts";
import { readFile } from "node:fs/promises";
import { homedir, release } from "node:os";
import { join } from "node:path";
import { Schema, Effect } from "effect";
import { ToolFailed } from "./errors.ts";
import { findExecutable, runProcess } from "./process.ts";
import type { ToolRole, ToolModel } from "@magpiecut/core";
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
        display_name: Schema.optionalKey(Schema.String),
        supported_reasoning_levels: Schema.optionalKey(
          Schema.Array(Schema.Struct({ effort: Schema.String })),
        ),
        visibility: Schema.String,
        input_modalities: Schema.Array(Schema.String),
      }),
    ),
  }),
);
export function codexModels(json: string): ReadonlyArray<ToolModel> {
  const parsed = Schema.decodeUnknownOption(catalog)(json);
  if (parsed._tag === "None") {
    return [];
  }
  return parsed.value.models
    .filter((m) => m.visibility === "list" && m.input_modalities.includes("image"))
    .map((m) => ({
      id: m.slug,
      name: (m.display_name || m.slug).replace(/^GPT-([\d.]+)[- ](.+)$/u, "$2 $1"),
      thinking: Thinking.literals.filter((level) =>
        m.supported_reasoning_levels?.some(({ effort }) => effort === level),
      ),
    }));
}

const cachedModels = Effect.tryPromise(() =>
  readFile(
    join(process.env["CODEX_HOME"] ?? join(homedir(), ".codex"), "models_cache.json"),
    "utf8",
  ),
).pipe(
  Effect.map(codexModels),
  Effect.orElseSucceed(() => []),
);

export function antigravityModels(output: string): ReadonlyArray<ToolModel> {
  const families = new Map<string, ToolModel>();
  for (const line of output.split(/\r?\n/u)) {
    const [, slug, label] = /^(gemini-[a-z0-9.-]+)\t(.+)$/u.exec(line) ?? [];
    if (!slug || !label || slug.includes("orchestrator")) {
      continue;
    }
    const level = Thinking.literals.find((value) => slug.endsWith("-" + value));
    const id = level ? slug.slice(0, -level.length - 1) : slug;
    const name = level ? label.replace(/ \([^)]+\)$/u, "") : label;
    const previous = families.get(id);
    families.set(id, {
      id,
      name,
      thinking: Thinking.literals.filter(
        (value) => value === level || previous?.thinking.includes(value),
      ),
    });
  }
  return [...families.values()];
}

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
      known.id === "claude"
        ? ["Haiku", "Sonnet", "Opus"].map((name) => ({
            id: name.toLowerCase(),
            name,
            thinking: Thinking.literals,
          }))
        : known.id === "codex"
          ? yield* cachedModels
          : known.id === "antigravity" && works
            ? antigravityModels(modelList)
            : [];
    const ask = known.ask?.(command);
    const tool: AiTool = {
      ...(!blocked && Schema.is(CliTool)(known.id) && { chat: cliChat(known.id, command) }),
      ask: !blocked && ask ? ask : unavailable,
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
