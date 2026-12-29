/**
 * Stands in for the command-line tools `claude` and `codex`. It reads the real prompt and answers
 * the way they do, always with the same film.
 */
import { existsSync, readFileSync } from "node:fs";
import { text } from "node:stream/consumers";

type Data = {
  readonly footage?: ReadonlyArray<{ readonly item: string; readonly lengthMs?: number }>;
  readonly instruction?: string;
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

/** Shows every item once. A video is too short for more than 5 seconds, a photo fills the rest. */
const plan = (footage: NonNullable<Data["footage"]>, seconds: number) => {
  const videos = footage.filter(({ lengthMs }) => lengthMs !== undefined).length;
  const videoMs = Math.min(5000, (seconds * 1000) / footage.length);
  const photoMs = (seconds * 1000 - videos * videoMs) / Math.max(1, footage.length - videos);
  return {
    fadeInFrames: 0,
    fadeOutFrames: 0,
    music: null,
    scenes: footage.map(({ item, lengthMs }, index) => ({
      id: `s${index + 1}`,
      name: `Scene ${index + 1}`,
      note: "A made-up scene.",
      picture: null,
      shots: [
        {
          durationMs: lengthMs === undefined ? photoMs : videoMs,
          framing: null,
          transitionIn: null,
          speedPercent: null,
          movement: null,
          colour: null,
          sound: null,
          item,
          label: `Shot ${index + 1}`,
          startMs: 0,
        },
      ],
      titles:
        index === 0
          ? [{ durationMs: 1000, startMs: 0, style: "opening", text: "A made-up film" }]
          : [],
      voice: [],
    })),
  };
};

const answerTo = (prompt: string) => {
  const data = parseData(prompt.split("\n\nData:\n")[1]?.split("\n")[0] ?? "{}");
  if (data.items) {
    return describe(data.items);
  }
  return data.instruction === undefined
    ? plan(data.footage ?? [], 30)
    : { ...plan(data.footage ?? [], 3), changes: ["The film is shorter."] };
};

if (args[0] === "auth") {
  write({ apiProvider: "firstParty", authMethod: "claude.ai", loggedIn: true });
} else if (args[0] === "login") {
  process.stdout.write("Logged in using ChatGPT\n");
} else if (args.includes("--print") || args.includes("--json")) {
  const input = await text(process.stdin);
  const broken = existsSync(brokenFile);
  const reason = "You have reached your limit.";
  if (tool === "claude") {
    const { message } = parseRequest(input);
    write(
      { model: "made-up", subtype: "init", type: "system" },
      broken
        ? { is_error: true, result: reason, type: "result" }
        : {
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
  process.stdout.write(`1.0.0\n${readFileSync(optionsFile, "utf8")}\n`);
}
