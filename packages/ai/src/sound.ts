import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import type { MusicError } from "@magpiecut/core";
import { Effect, Schema as S } from "effect";
import { codexTerms } from "./catalog.ts";
import { linkCodexSignIn } from "./chat/sign-in.ts";
import { toolFailureReason } from "./errors.ts";
import type { MusicProvider } from "./music.ts";
import { findExecutable, runProcess } from "./process.ts";
import { temporaryFolder } from "./tools/shared.ts";

const connectorId = "connector_openai_audiogen";
const server = "codex_apps";
const tool = "sound.generate_audio";

// The editor rejects tracks under three seconds and trims the rest for a shorter film.
export function instrumental(description: string, seconds: number) {
  return {
    seconds: Math.min(180, Math.max(3, Math.round(seconds * 10) / 10)),
    caption: { description: `Instrumental music only, no vocals. ${description.trim()}` },
  };
}

function problem(message: string): MusicError {
  const reason = toolFailureReason(message);
  if (
    reason === "signedOut" ||
    /unauthenticated|unauthorized|invalid.token|\b401\b/iu.test(message)
  ) {
    return "MusicSignedOut";
  }
  if (
    reason === "limitReached" ||
    /quota|usage.limit|limit.exceeded|rate.limit.exceeded/iu.test(message)
  ) {
    return "MusicQuota";
  }
  if (/safety|moderation|blocked|content.policy|prohibited/iu.test(message)) {
    return "MusicBlocked";
  }
  if (/timeout|timed out|deadline/iu.test(message)) {
    return "MusicTimeout";
  }
  if (/network|connection|could not connect|dns|offline|sending request/iu.test(message)) {
    return "MusicOffline";
  }
  if (
    /unknown tool|not found|not available|not enabled|unsupported|disabled|not installed/iu.test(
      message,
    )
  ) {
    return "SoundMissing";
  }
  return "MusicUnreadable";
}

const response = S.decodeUnknownOption(
  S.fromJsonString(
    S.Struct({
      id: S.optionalKey(S.Int),
      method: S.optionalKey(S.String),
      result: S.optionalKey(S.Unknown),
      error: S.optionalKey(S.Struct({ message: S.String })),
    }),
  ),
);
const signedIn = S.is(
  S.Struct({ account: S.Struct({ type: S.Literal("chatgpt"), planType: S.String }) }),
);
const threadStarted = S.is(S.Struct({ thread: S.Struct({ id: S.NonEmptyString }) }));
const listed = S.is(
  S.Struct({
    data: S.Array(
      S.Struct({
        name: S.String,
        toolsError: S.optionalKey(S.NullOr(S.String)),
        tools: S.Record(S.String, S.Struct({ name: S.String })),
      }),
    ),
  }),
);

const line = (value: object) => JSON.stringify(value) + "\n";

// Drive one RPC at a time. No turn/start, agent prompt or model-selected tools. The only
// request that can generate audio is bound to the exact arguments we send and its reply id.
function session(input?: ReturnType<typeof instrumental>) {
  let pending = 0;
  let threadId: string | undefined;
  let error: MusicError | undefined;
  let answer: unknown;
  const fail = (why: MusicError) => {
    error = why;
    return null;
  };
  const send = (id: number, method: string, params: object) => {
    pending = id;
    return line({ id, method, params });
  };
  return {
    stdin: send(1, "initialize", {
      clientInfo: { name: "magpiecut", version: "1" },
      capabilities: { experimentalApi: true },
    }),
    respond(this: void, raw: string) {
      const decoded = response(raw);
      if (decoded._tag === "None") {
        return fail("MusicUnreadable");
      }
      const { id, method, result, error: issue } = decoded.value;
      if (method && id === undefined) {
        return undefined;
      }
      if (method || id !== pending) {
        return fail("MusicUnreadable");
      }
      if (issue) {
        return fail(problem(issue.message));
      }
      switch (id) {
        case 1:
          return line({ method: "initialized" }) + send(2, "account/read", {});
        case 2:
          if (!signedIn(result)) {
            return fail("MusicSignedOut");
          }
          if (result.account.planType === "free") {
            return fail("SoundMissing");
          }
          if (input) {
            return send(3, "thread/start", {
              ephemeral: true,
              sandbox: "read-only",
              approvalPolicy: "never",
            });
          }
          return send(4, "mcpServerStatus/list", { serverName: server, connectorId });
        case 3:
          if (!threadStarted(result)) {
            return fail("SoundMissing");
          }
          threadId = result.thread.id;
          return send(4, "mcpServerStatus/list", { serverName: server, connectorId, threadId });
        case 4: {
          const apps = listed(result) && result.data.find((entry) => entry.name === server);
          if (!apps) {
            return fail("SoundMissing");
          }
          if (apps.toolsError) {
            return fail(problem(apps.toolsError));
          }
          if (apps.tools[tool]?.name !== tool) {
            return fail("SoundMissing");
          }
          if (input && threadId) {
            return send(5, "mcpServer/tool/call", { threadId, server, tool, arguments: input });
          }
          answer = true;
          return null;
        }
        case 5:
          answer = result;
          return null;
        default:
          return fail("MusicUnreadable");
      }
    },
    finish(exitCode: number | null, stderr: string) {
      if (error) {
        return Effect.fail(error);
      }
      if (exitCode !== 0 || answer === undefined) {
        return Effect.fail(problem(stderr));
      }
      return Effect.succeed(answer);
    },
  };
}

const sound = Effect.fnUntraced(
  function* (input: ReturnType<typeof instrumental> | undefined) {
    const command = yield* findExecutable("codex");
    if (!command) {
      return yield* Effect.fail("SoundMissing" as const);
    }
    const folder = yield* temporaryFolder("codex");
    const home = join(folder, "home");
    const cwd = join(folder, "work");
    const save = yield* Effect.tryPromise({
      try: async () => {
        await mkdir(cwd);
        return linkCodexSignIn(home);
      },
      catch: () => "MusicSignedOut" as const,
    });
    const rpc = session(input);
    const result = yield* runProcess({
      command,
      cwd,
      home,
      tool: "codex",
      stdin: rpc.stdin,
      respond: rpc.respond,
      args: [
        "app-server",
        "--disable",
        "shell_tool",
        "-c",
        "apps._default.enabled=false",
        "-c",
        `apps.${connectorId}.enabled=true`,
      ],
      timeoutMs: input ? 300_000 : 15_000,
    }).pipe(
      Effect.onExit(() => Effect.tryPromise({ try: save, catch: () => "MusicSignedOut" as const })),
    );
    return yield* rpc.finish(result.exitCode, result.stderr);
  },
  Effect.scoped,
  Effect.mapError((e): MusicError =>
    typeof e === "string" ? e : e._tag === "ToolTimedOut" ? "MusicTimeout" : "SoundMissing",
  ),
);

export const hasSound = sound(undefined).pipe(Effect.isSuccess);

const result = S.is(
  S.Struct({
    isError: S.optionalKey(S.Boolean),
    content: S.Array(
      S.Struct({
        type: S.String,
        text: S.optionalKey(S.String),
        mimeType: S.optionalKey(S.String),
        size: S.optionalKey(S.Int),
        _meta: S.optionalKey(S.Struct({ "openai/downloadUrl": S.optionalKey(S.String) })),
      }),
    ),
  }),
);

// 180 seconds of 48 kHz stereo PCM16 is about 33 MiB. Ignore the private continuation.
export function readSound(value: unknown) {
  const unreadable = Effect.fail("MusicUnreadable" as const);
  if (!result(value)) {
    return unreadable;
  }
  if (value.isError) {
    return Effect.fail(problem(value.content.map((part) => part.text).join(" ")));
  }
  const files = value.content.filter(
    (part) => part.type === "resource_link" && part.mimeType?.startsWith("audio/"),
  );
  const file = files[0];
  const url = URL.parse(file?._meta?.["openai/downloadUrl"] ?? "");
  if (
    files.length !== 1 ||
    file?.mimeType !== "audio/wav" ||
    !file.size ||
    file.size < 1 ||
    file.size > 40 * 1024 * 1024 ||
    !url ||
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.port ||
    !/^sdmnt[a-z0-9]+\.oaiusercontent\.com$/u.test(url.hostname)
  ) {
    return unreadable;
  }
  return Effect.succeed({ url, size: file.size });
}

const download = ({ url, size }: { url: URL; size: number }) =>
  Effect.tryPromise({
    try: async (signal) => {
      const reply = await fetch(url, { signal, redirect: "manual" });
      if (reply.status !== 200 || !reply.body) {
        await reply.body?.cancel();
        return null;
      }
      const audio = new Uint8Array(size);
      let offset = 0;
      const stream: AsyncIterable<Uint8Array> = reply.body;
      for await (const chunk of stream) {
        if (offset + chunk.length > size) {
          return null;
        }
        audio.set(chunk, offset);
        offset += chunk.length;
      }
      return offset === size ? audio : null;
    },
    catch: () => "MusicOffline" as const,
  }).pipe(
    Effect.flatMap((bytes) =>
      bytes ? Effect.succeed(bytes) : Effect.fail("MusicUnreadable" as const),
    ),
    Effect.timeoutOrElse({ duration: 60_000, orElse: () => Effect.fail("MusicTimeout" as const) }),
  );

export const chatGptMusic: MusicProvider = {
  use: codexTerms,
  extension: "wav",
  create: (description, seconds) =>
    sound(instrumental(description, seconds)).pipe(
      Effect.flatMap(readSound),
      Effect.flatMap(download),
    ),
};
