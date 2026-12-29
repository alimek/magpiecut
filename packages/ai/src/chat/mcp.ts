import { mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:net";
import type { Socket } from "node:net";
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { Effect, Schema } from "effect";
import type { CliTool } from "@magpiecut/core";
import { ToolFailed } from "../errors.ts";
import { definitions } from "./turn.ts";
import type { Session } from "./turn.ts";

const request = Schema.fromJsonString(
  Schema.Struct({
    jsonrpc: Schema.Literal("2.0"),
    id: Schema.Union([Schema.String, Schema.Int]),
    method: Schema.String,
    params: Schema.optionalKey(
      Schema.Struct({
        protocolVersion: Schema.optionalKey(Schema.String),
        name: Schema.optionalKey(Schema.String),
        arguments: Schema.optionalKey(Schema.Unknown),
      }),
    ),
  }),
);
const parse = Schema.decodeUnknownOption(request);

async function serve(socket: Socket, session: Session, signal: AbortSignal) {
  let pending = "";
  socket.setEncoding("utf8");
  for await (const chunk of socket) {
    pending += String(chunk);
    if (pending.length > 1_000_000) {
      break;
    }
    let end = pending.indexOf("\n");
    while (end >= 0) {
      const decoded = parse(pending.slice(0, end));
      pending = pending.slice(end + 1);
      end = pending.indexOf("\n");
      if (decoded._tag === "None") {
        continue;
      } // Notifications have no request ID.
      const { id, method, params } = decoded.value;
      const send = (payload: object) =>
        socket.write(JSON.stringify({ jsonrpc: "2.0", id, ...payload }) + "\n");
      switch (method) {
        case "initialize":
          send({
            result: {
              protocolVersion: params?.protocolVersion ?? "2025-06-18",
              capabilities: { tools: {} },
              serverInfo: { name: "magpiecut", version: "1" },
            },
          });
          break;
        case "tools/list":
          send({
            result: {
              tools: definitions.map((d) => ({
                ...d,
                annotations: {
                  readOnlyHint: d.name !== "edit_film",
                  destructiveHint: false,
                  openWorldHint: false,
                },
              })),
            },
          });
          break;
        case "ping":
          send({ result: {} });
          break;
        case "tools/call": {
          const answer = await Effect.runPromise(
            session.call(params?.name ?? "", params?.arguments ?? {}),
            { signal },
          );
          send({
            result: {
              isError: answer.isError ?? false,
              content: [
                { type: "text", text: answer.text },
                ...(answer.images ?? []).map((data) => ({
                  type: "image",
                  mimeType: "image/jpeg",
                  data,
                })),
              ],
            },
          });
          break;
        }
        default:
          send({ error: { code: -32_601, message: "Unknown method" } });
      }
    }
  }
}

// The CLI starts the system's stdio relay. No TCP port, shell, runtime installation or
// second copy of the film. Accept one connection in a private directory, then stop listening.
export const mcpServer = Effect.fnUntraced(function* (tool: CliTool, session: Session) {
  const failed = () => new ToolFailed({ tool, message: "Could not connect the editor tools." });
  // Darwin's sockaddr_un can be too short for the app's cache path.
  const folder = yield* Effect.acquireRelease(
    Effect.tryPromise({ try: () => mkdtemp("/tmp/magpie-"), catch: failed }),
    (path) => Effect.promise(() => rm(path, { recursive: true, force: true })),
  );
  const path = join(folder, randomUUID());
  const controller = new AbortController();
  let client: Socket | undefined;
  let task: Promise<void> | undefined;
  const server = createServer((socket) => {
    if (client) {
      socket.destroy();
      return;
    }
    client = socket;
    server.close();
    task = serve(socket, session, controller.signal).catch(() => {
      socket.destroy();
    });
  });
  yield* Effect.acquireRelease(
    Effect.tryPromise({
      try: () =>
        new Promise<void>((resolve, reject) => {
          server.once("error", reject);
          server.listen(path, resolve);
        }),
      catch: failed,
    }),
    () =>
      Effect.promise(async () => {
        controller.abort();
        client?.destroy();
        if (server.listening) {
          server.close();
        }
        await task;
      }),
  );
  return { command: "/usr/bin/nc", args: ["-U", path] };
});
