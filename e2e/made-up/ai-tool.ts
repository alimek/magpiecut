/**
 * Stands in for the command-line tools `claude` and `codex`. It reads the real prompt and answers
 * the way they do, always with the same film.
 */
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { createConnection } from "node:net";
import { createInterface } from "node:readline";
import { setTimeout as wait } from "node:timers/promises";
import { text } from "node:stream/consumers";

type Data = {
  readonly items?: ReadonlyArray<{ readonly item: string; readonly lengthMs?: number }>;
};

type Request = {
  readonly message: { readonly content: ReadonlyArray<{ readonly text?: string }> };
};

const [tool, optionsFile = "", brokenFile = "", ...args] = process.argv.slice(2);

const write = (...events: ReadonlyArray<unknown>) => {
  process.stdout.write(events.map((event) => `${JSON.stringify(event)}\n`).join(""));
};

const parseData: (text: string) => Data = JSON.parse;
const parseRequest: (text: string) => Request = JSON.parse;

const describe = (items: NonNullable<Data["items"]>) => ({
  items: items.map(({ item, lengthMs }) => ({
    details: "Colours that move slowly.",
    item,
    moments:
      lengthMs === undefined
        ? []
        : [
            {
              endMs: lengthMs,
              kind: "scene",
              quality: "strong",
              startMs: 0,
              summary: "The colours move.",
            },
          ],
    readableText: false,
    subject: null,
    summary: `Made-up footage ${item}`,
    sure: true,
  })),
});

const answerTo = (prompt: string) =>
  describe(parseData(prompt.split("\n\nData:\n")[1]?.split("\n")[0] ?? "{}").items ?? []);

interface Hit {
  item: string;
  mediaKind: string;
}
const parseConfig: (text: string) => { mcpServers: { magpiecut: { args: Array<string> } } } =
  JSON.parse;
const parseArgs: (text: string) => Array<string> = JSON.parse;
const parseReply: (text: string) => {
  result: { isError: boolean; content: Array<{ text: string }> };
} = JSON.parse;
const parseHits: (text: string) => { untrustedData: { hits: Array<Hit> } } = JSON.parse;
const parseMessage: (text: string) => { currentVersion: number | null; request: string } =
  JSON.parse;

// The same private tool channel as the two real editors. Only fixture footage is visible.
async function edit(input: string) {
  const claude = args.indexOf("--mcp-config");
  const path =
    claude >= 0
      ? parseConfig(args[claude + 1] ?? "").mcpServers.magpiecut.args[1]
      : parseArgs(
          args.find((arg) => arg.startsWith("mcp_servers.magpiecut.args="))?.split("=")[1] ?? "[]",
        )[1];
  if (!path) {
    throw new Error("Missing editor channel");
  }
  const socket = createConnection(path);
  const lines = createInterface({ input: socket })[Symbol.asyncIterator]();
  let id = 0;
  const call = async (name: string, params: object) => {
    socket.write(
      JSON.stringify({
        jsonrpc: "2.0",
        id: ++id,
        method: "tools/call",
        params: { name, arguments: params },
      }) + "\n",
    );
    const line = await lines.next();
    if (line.done) {
      throw new Error("Editor closed");
    }
    const { result } = parseReply(line.value);
    const answer = result.content[0]?.text ?? "";
    if (result.isError) {
      throw new Error(answer);
    }
    return answer;
  };
  try {
    const { currentVersion, request } = parseMessage(input);
    if (request === "Wait for me") {
      write({
        type: "stream_event",
        event: { delta: { type: "text_delta", text: "Waiting for a change." } },
      });
      await wait(30_000);
    }
    if (currentVersion) {
      await call("read_film", {});
      await call("edit_film", {
        changes: [0, 1, 2].map((index) => ({ _tag: "trim", index, startMs: 0, durationMs: 1000 })),
      });
      return "Each shot now lasts one second.";
    }
    const { hits } = parseHits(await call("search_library", { query: "" })).untrustedData;
    const items = [...new Map(hits.map((hit) => [hit.item, hit])).values()];
    await call("read_footage", { ids: items.map((hit) => hit.item) });
    const shots = items.map(({ item, mediaKind }, index) => ({
      item,
      label: "Shot " + (index + 1),
      startMs: 0,
      endMs: mediaKind === "video" ? 3000 : 0,
    }));
    await call("show_moments", { shots });
    if (request === "Help me choose") {
      await call("ask_user", {
        question: "Which color first?",
        answers: shots.slice(0, 2).map(({ label, ...moment }) => ({ label, moment })),
      });
      return "";
    }
    await call("edit_film", {
      changes: [
        {
          _tag: "film",
          title: "Colours",
          aspectRatio: request === "Square" ? "1:1" : request === "Vertical" ? "9:16" : "16:9",
          voiceLanguage: "en",
        },
        ...shots.map(({ item, label }) => ({
          _tag: "add",
          item,
          label,
          startMs: 0,
          durationMs: 3000,
        })),
        ...(request === "You decide"
          ? [
              {
                _tag: "music",
                brief: { description: "Warm folk guitar, slowly building", tempoBpm: 72 },
              },
              { _tag: "voice", lines: [{ text: "Orange, green and blue.", startMs: 0 }] },
            ]
          : []),
        { _tag: "colour", index: 0, colour: "sunset" },
        {
          _tag: "titles",
          titles: [{ text: "A made-up film", startMs: 0, durationMs: 1000, style: "opening" }],
        },
      ],
    });
    return "I used all three colors and warmed up the opening.";
  } finally {
    socket.end();
  }
}

if (args[0] === "app-server") {
  const marker = join(dirname(optionsFile), "sound");
  const available = existsSync(marker);
  const method = "sound.generate_audio";
  const parse: (raw: string) => {
    id: number;
    method: string;
    params: { tool?: string; server?: string };
  } = JSON.parse;
  for await (const raw of createInterface({ input: process.stdin })) {
    const { id, method: call, params } = parse(raw);
    switch (call) {
      case "initialize":
        write({ id, result: {} });
        break;
      case "account/read":
        write({ id, result: { account: { type: "chatgpt", planType: "plus" } } });
        break;
      case "thread/start":
        write({ id, result: { thread: { id: "made-up" } } });
        break;
      case "mcpServerStatus/list":
        write({
          id,
          result: {
            data: [{ name: "codex_apps", tools: available ? { [method]: { name: method } } : {} }],
          },
        });
        break;
      case "mcpServer/tool/call": {
        if (params.server !== "codex_apps" || params.tool !== method) {
          throw new Error("Unexpected call");
        }
        // The screen test releases the reply after capturing the running job.
        const port = Number(readFileSync(marker, "utf8"));
        const reply = await fetch("http://127.0.0.1:" + port + "/sound", { method: "POST" });
        const result: unknown = await reply.json();
        write({ id, result });
        break;
      }
    }
  }
} else if (args[0] === "auth") {
  write({ apiProvider: "firstParty", authMethod: "claude.ai", loggedIn: true });
} else if (args[0] === "login") {
  process.stdout.write("Logged in using ChatGPT\n");
} else if (args.includes("--print") || args.includes("--json")) {
  const input = await text(process.stdin);
  const broken = existsSync(brokenFile);
  const reason = "You have reached your limit.";
  if (!broken && (args.includes("--mcp-config") || args.includes("--ephemeral"))) {
    const reply = await edit(input);
    if (tool === "claude") {
      for (const word of reply.match(/\S+\s*/gu) ?? []) {
        write({ type: "stream_event", event: { delta: { type: "text_delta", text: word } } });
      }
      write({ type: "result", is_error: false, result: reply });
    } else {
      const model = args.includes("--model") ? args[args.indexOf("--model") + 1] : undefined;
      const thinking = args.find((arg) => arg.startsWith("model_reasoning_effort="));
      write(
        {
          item: { type: "agent_message", text: [reply, model, thinking].filter(Boolean).join(" ") },
          type: "item.completed",
        },
        { type: "turn.completed" },
      );
    }
  } else if (tool === "claude" && broken) {
    write({ is_error: true, result: reason, type: "result" });
  } else if (tool === "claude") {
    const { message } = parseRequest(input);
    write(
      { model: "made-up", subtype: "init", type: "system" },
      {
        is_error: false,
        structured_output: answerTo(message.content.at(-1)?.text ?? ""),
        type: "result",
      },
    );
  } else if (broken) {
    write({ error: { message: reason }, type: "turn.failed" });
  } else {
    write(
      {
        item: { text: JSON.stringify(answerTo(input)), type: "agent_message" },
        type: "item.completed",
      },
      { type: "turn.completed" },
    );
  }
  process.exitCode = broken ? 1 : 0;
} else {
  // The app asks for the version and for the help before it trusts a tool.
  process.stdout.write(`1.0.0\n--model ${readFileSync(optionsFile, "utf8")}\n`);
}
