import { ModelName, modelAddress } from "@magpiecut/core";
import type { ModelServer } from "@magpiecut/core";
import { Effect, Schema as S } from "effect";
import { ToolFailed, ToolTimedOut } from "../errors.ts";

export type Connection = { server: ModelServer; key?: string };
type Call = { id: string; name: string; args: string };
export type Reply = { text: string; calls: Array<Call> };
const models = S.fromJsonString(
  S.Struct({ data: S.Array(S.Struct({ id: ModelName })).check(S.isMaxLength(10_000)) }),
);
const optional = S.optionalKey(S.String);
const index = S.Int.check(S.isBetween({ minimum: 0, maximum: 63 }));
const openAI = S.Struct({
  choices: S.Array(
    S.Struct({
      index: S.optionalKey(S.Int),
      finish_reason: S.optionalKey(S.NullOr(S.String)),
      delta: S.Struct({
        content: S.optionalKey(S.NullOr(S.String)),
        tool_calls: S.optionalKey(
          S.Array(
            S.Struct({
              index,
              id: optional,
              function: S.optionalKey(S.Struct({ name: optional, arguments: optional })),
            }),
          ),
        ),
      }),
    }),
  ),
});
const anthropic = S.Union([
  S.Struct({ type: S.Literals(["message_start", "content_block_stop", "ping", "message_stop"]) }),
  S.Struct({
    type: S.Literal("message_delta"),
    delta: S.Struct({ stop_reason: S.NullOr(S.String) }),
  }),
  S.Struct({
    type: S.Literal("content_block_start"),
    index,
    content_block: S.Struct({ type: S.String, id: optional, name: optional, text: optional }),
  }),
  S.Struct({
    type: S.Literal("content_block_delta"),
    index,
    delta: S.Struct({ type: S.String, text: optional, partial_json: optional }),
  }),
]);
const parseOpenAI = S.decodeUnknownSync(S.fromJsonString(openAI));
const parseAnthropic = S.decodeUnknownSync(S.fromJsonString(anthropic));

function stream({ server: { api }, key }: Connection, emit: (chunk: string) => void) {
  const calls = new Map<number, Call>();
  let complete = false,
    stopped = false,
    text = "";
  function append(value: string | undefined) {
    if (value) {
      // Never forward a credential reflected in a server response, including split deltas.
      if (key && (text.slice(-key.length) + value).includes(key)) {
        throw new Error();
      }
      text += value;
      emit(value);
    }
  }
  function call(i: number, id = "", name = "", args = "") {
    const current = calls.get(i) ?? { id: "", name: "", args: "" };
    current.id += id;
    current.name += name;
    current.args += args;
    calls.set(i, current);
  }
  function stop(reason: string) {
    if (!["stop", "end_turn", "tool_calls", "tool_use", "stop_sequence"].includes(reason)) {
      throw new Error();
    }
    stopped = true;
  }
  function receive(data: string) {
    if (api === "openai") {
      if (data === "[DONE]") {
        complete = true;
        return;
      }
      const choice = parseOpenAI(data).choices.find((c) => !c.index);
      if (!choice) {
        return;
      }
      append(choice.delta.content ?? "");
      for (const entry of choice.delta.tool_calls ?? []) {
        call(entry.index, entry.id, entry.function?.name, entry.function?.arguments);
      }
      if (choice.finish_reason) {
        stop(choice.finish_reason);
      }
    } else {
      const block = parseAnthropic(data);
      switch (block.type) {
        case "message_delta":
          if (block.delta.stop_reason) {
            stop(block.delta.stop_reason);
          }
          break;
        case "message_stop":
          complete = true;
          break;
        case "content_block_start":
          if (block.content_block.type === "tool_use") {
            call(block.index, block.content_block.id, block.content_block.name);
          }
          if (block.content_block.type === "text") {
            append(block.content_block.text);
          }
          break;
        case "content_block_delta":
          if (block.delta.type === "input_json_delta") {
            call(block.index, "", "", block.delta.partial_json);
          }
          if (block.delta.type === "text_delta") {
            append(block.delta.text);
          }
          break;
        case "message_start":
        case "content_block_stop":
        case "ping":
          break;
      }
    }
  }
  let pending = "",
    data: Array<string> = [];
  return {
    add(chunk: string) {
      const lines = (pending + chunk).split(/\r?\n/u);
      pending = lines.pop() ?? "";
      for (const line of lines) {
        if (line.startsWith("data:")) {
          data.push(line.slice(5).trimStart());
        }
        if (!line && data.length) {
          receive(data.join("\n"));
          data = [];
        }
      }
      return complete;
    },
    finish(): Reply {
      const result = [...calls.values()];
      if (
        !complete ||
        !stopped ||
        (!text.trim() && !result.length) ||
        result.some((c) => !c.name || !c.id) ||
        new Set(result.map((c) => c.id)).size !== result.length
      ) {
        throw new Error();
      }
      return { text, calls: result };
    },
  };
}

// A large local model can load and read several pictures for minutes before its first word.
const IDLE_MS = 300_000;
function httpProblem(status: number, listing: boolean) {
  if (status === 401 || status === 403) {
    return "KeyRefused";
  }
  if (status === 404 && !listing) {
    return "ModelNotFound";
  }
  if (status === 404 || status === 405 || status < 400) {
    return "WrongAddress";
  }
  return undefined;
}

// Bound both model lists and event streams. An active model can take much longer than IDLE_MS.
function request<A>(
  { server, key }: Connection,
  path: string,
  body: object | undefined,
  consume: (chunk: string) => boolean,
  finish: () => A,
) {
  return Effect.tryPromise({
    try: async (signal) => {
      const endpoint = modelAddress(server.address);
      if (!endpoint) {
        throw new Error();
      }
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), IDLE_MS);
      try {
        const response = await fetch(endpoint.address + "/" + path, {
          signal: AbortSignal.any([signal, controller.signal]),
          redirect: "manual",
          headers: {
            "Content-Type": "application/json",
            ...(server.api === "anthropic"
              ? { "anthropic-version": "2023-06-01", ...(key && { "x-api-key": key }) }
              : key
                ? { Authorization: "Bearer " + key }
                : {}),
          },
          ...(body && { method: "POST", body: JSON.stringify(body) }),
        }).catch(() => {
          throw new ToolFailed({
            tool: "own",
            serverError: "ServerUnavailable",
            message: "Cannot reach the model server.",
          });
        });
        if (!response.ok) {
          // A bare 429 can mean temporary capacity. Never log the body or status text.
          const serverError = httpProblem(response.status, !body);
          throw new ToolFailed({
            tool: "own",
            ...(serverError && { serverError }),
            message:
              response.status === 401
                ? "Authentication required. Check the model server key."
                : `The model server returned HTTP ${response.status}.`,
          });
        }
        if (!response.body) {
          throw new Error();
        }
        const reader = response.body.getReader();
        const decoder = new TextDecoder("utf-8", { fatal: true });
        let size = 0;
        for (;;) {
          const result = await reader.read();
          const done = result.done;
          if (done) {
            break;
          }
          const value: unknown = result.value;
          if (!S.is(S.Uint8Array)(value)) {
            throw new Error();
          }
          timer.refresh();
          size += value.length;
          if (size > 8 * 1024 * 1024) {
            throw new Error();
          }
          if (consume(decoder.decode(value, { stream: true }))) {
            break;
          }
        }
        consume(decoder.decode() + "\n\n");
        const result = finish();
        if (key && JSON.stringify(result).includes(JSON.stringify(key).slice(1, -1))) {
          throw new Error();
        }
        return result;
      } catch (error) {
        if (controller.signal.aborted) {
          throw new ToolTimedOut({ tool: "own", message: "The model stopped responding." });
        }
        throw error;
      } finally {
        clearTimeout(timer);
        controller.abort();
      }
    },
    // Never include headers, model output or a remote error body in a log.
    catch: (error) =>
      S.is(ToolFailed)(error) || S.is(ToolTimedOut)(error)
        ? error
        : new ToolFailed({
            tool: "own",
            ...(!body && { serverError: "WrongAddress" as const }),
            message: "The model server did not return a complete answer.",
          }),
  });
}

export const listModels = (connection: Connection) =>
  Effect.suspend(() => {
    let json = "";
    return request(
      connection,
      "models",
      undefined,
      (chunk) => {
        json += chunk;
        return false;
      },
      () => S.decodeUnknownSync(models)(json).data.map((m) => m.id),
    );
  });

export const complete = (connection: Connection, body: object, emit: (chunk: string) => void) =>
  Effect.suspend(() => {
    const reader = stream(connection, emit);
    return request(
      connection,
      connection.server.api === "openai" ? "chat/completions" : "messages",
      body,
      (chunk) => reader.add(chunk),
      () => reader.finish(),
    );
  });
