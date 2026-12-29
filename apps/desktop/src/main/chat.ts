import { mkdtemp, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { chat } from "@magpiecut/ai";
import type { ChatOptions } from "@magpiecut/ai";
import { filmFrameRate, findVoiceProblems } from "@magpiecut/core";
import type { MediaAsset, Project, Tool } from "@magpiecut/core";
import type { MediaLibrary } from "@magpiecut/photos";
import { Effect } from "effect";
import type { editing } from "./ai";
import type { Publish } from "./jobs";
import { io, publicCut, usedIds } from "./storage";
import type { Store } from "./storage";

// Replace this scan with the library index. Both sides scope results to the project.
function index(
  assets: ChatOptions["assets"],
  notes: ChatOptions["descriptions"],
): Pick<ChatOptions, "search" | "read"> {
  return {
    read: (ids) => Effect.succeed(ids.flatMap((id) => notes.get(id) ?? [])),
    search: (query) =>
      Effect.sync(() => {
        const words = query.toLowerCase().split(/\s+/u);
        return assets.flatMap(({ id, durationMs }) => {
          const note = notes.get(id);
          if (!note) {
            return [];
          }
          const entries = [
            {
              startMs: 0,
              endMs: durationMs ?? 0,
              kind: "scene",
              quality: "good",
              summary: note.summary,
            },
            ...note.moments,
          ];
          return entries.flatMap((moment) => {
            const text = (moment.summary + " " + note.details).toLowerCase();
            return words.every((word) => text.includes(word))
              ? [{ ...moment, item: id, kind: moment.kind ?? "scene" }]
              : [];
          });
        });
      }),
  };
}

type Options = {
  store: Store;
  library: MediaLibrary["Service"];
  scratch: string;
  project: Project;
  assets: ReadonlyArray<MediaAsset>;
  version: number | null;
  request: string;
  tool: Tool;
  beginCommit: () => void;
  publish: Publish;
  editor: ReturnType<typeof editing>["editor"];
};

export const filmChat = Effect.fnUntraced(function* ({
  store,
  library,
  scratch,
  project,
  assets,
  version,
  request,
  tool,
  beginCommit,
  publish,
  editor,
}: Options) {
  const from = project.cuts.find((cut) => cut.version === version);
  if (version !== null && !from) {
    return yield* Effect.fail("CutMissing" as const);
  }
  const { driver, model } = yield* editor(tool);
  const descriptions = yield* store.descriptions(assets.map((asset) => asset.id));
  const frameRate = project.cuts.length
    ? project.frameRate
    : filmFrameRate([...descriptions.values()].flatMap((note) => note.framesPerSecond ?? []));
  const frames: ChatOptions["frames"] = Effect.fnUntraced(function* (asset, start, end) {
    const folder = yield* Effect.acquireRelease(
      io(() => mkdtemp(join(scratch, "frames-"))),
      (path) => Effect.promise(() => rm(path, { recursive: true, force: true })),
    );
    const options = { maxPixels: 480, allowDownload: false };
    const count = Math.min(4, Math.ceil((end - start) / 500));
    const times = Array.from(
      { length: count },
      (_, i) => start + Math.floor(((i + 0.5) * (end - start)) / count),
    );
    yield* store.checkFile(asset.id);
    const copies =
      asset.kind === "video"
        ? yield* library.writeFrames(asset, times, folder, options)
        : [yield* library.writePreview(asset, join(folder, "image.jpg"), options)];
    yield* store.checkFile(asset.id);
    return yield* Effect.forEach(copies, (copy) => io(() => readFile(copy.path, "base64")));
  }, Effect.scoped);
  const { turn, cut } = yield* chat(tool, driver, {
    ...project,
    assets,
    descriptions,
    request,
    frameRate,
    ...(from && { from }),
    ...((model !== "default" || tool === "own") && { model }),
    ...index(assets, descriptions),
    frames,
    emit: (event) => publish({ _tag: "Chat", event }),
  });
  if (cut) {
    yield* store.checkFiles(usedIds(cut));
  }
  beginCommit();
  yield* store.write({
    ...project,
    conversation: [...(project.conversation ?? []), turn],
    ...(cut && { frameRate, cuts: [...project.cuts, cut] }),
  });
  if (turn.question) {
    publish({ _tag: "Chat", event: { _tag: "Question", question: turn.question } });
  }
  if (cut) {
    publish({
      _tag: "CutReady",
      cut: publicCut(cut),
      changes: turn.reply ? [turn.reply] : [],
      frameRate,
      voiceProblems: findVoiceProblems(cut, frameRate),
    });
  }
});
