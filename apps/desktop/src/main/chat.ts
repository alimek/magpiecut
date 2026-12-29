import { mkdtemp, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { chat } from "@magpiecut/ai";
import type { ChatOptions } from "@magpiecut/ai";
import { findVoiceProblems } from "@magpiecut/core";
import type { AssetId, Brief, MediaAsset, Project, Tool } from "@magpiecut/core";
import type { MediaLibrary } from "@magpiecut/photos";
import { Effect } from "effect";
import type { editing } from "./ai";
import type { Publish } from "./jobs";
import { database } from "./library-db";
import { io, publicCut, usedIds } from "./storage";
import type { Store } from "./storage";

export function filmName(request: string) {
  const text = request.trim().replaceAll(/\s+/gu, " ");
  const segments = new Intl.Segmenter().segment(text);
  const end = Array.from(segments)[48]?.index;
  if (end === undefined || text[end] === " ") {
    return text.slice(0, end);
  }
  const boundary = text.lastIndexOf(" ", end);
  return text.slice(0, boundary > 0 ? boundary : end);
}

export const dimensions = (aspectRatio: Brief["aspectRatio"]) => ({
  width: aspectRatio === "16:9" ? 1920 : 1080,
  height: aspectRatio === "9:16" ? 1920 : 1080,
});

type Options = {
  store: Store;
  library: MediaLibrary["Service"];
  scratch: string;
  project: Project;
  resolve: (ids: ReadonlyArray<AssetId>) => Effect.Effect<ReadonlyArray<MediaAsset>, unknown>;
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
  resolve,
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
  const { sourceId } = project;
  const { driver, model, thinking } = yield* editor(tool);
  // Legacy selections can have migrated descriptions without a matching item row.
  if (sourceId === undefined) {
    for (let offset = 0; offset < project.assetIds.length; offset += 100) {
      const missing = yield* database(() =>
        project.assetIds.slice(offset, offset + 100).filter((id) => !store.db.hasItem(id)),
      );
      if (missing.length) {
        for (const asset of yield* resolve(missing)) {
          const source = yield* store.original(asset.id);
          yield* database(() =>
            store.db.rememberItem(asset, typeof source === "string" ? null : source.stamp),
          );
        }
      }
    }
  }
  const assets = from ? yield* resolve(usedIds(from)) : [];
  // stat alone cannot tell an iCloud Drive placeholder from a readable file.
  const readable = Effect.fnUntraced(function* (id: AssetId) {
    const source = yield* store.original(id);
    if (typeof source !== "string" && source.asset.source._tag === "Disk") {
      const [file] = yield* library.listFiles(source.asset.source.path, false);
      if (file?.stamp !== source.stamp) {
        return yield* Effect.fail("MediaGone" as const);
      }
    }
  });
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
    if (sourceId !== undefined && !(yield* database(() => store.db.includes(asset.id, sourceId)))) {
      return yield* Effect.fail("MediaGone" as const);
    }
    yield* readable(asset.id);
    yield* store.checkFile(asset.id);
    const copies =
      asset.kind === "video"
        ? yield* library.writeFrames(asset, times, folder, options)
        : [yield* library.writePreview(asset, join(folder, "image.jpg"), options)];
    yield* store.checkFile(asset.id);
    return yield* Effect.forEach(copies, (copy) => io(() => readFile(copy.path, "base64")));
  }, Effect.scoped);
  const { turn, cut, title, brief, frameRate } = yield* chat(tool, driver, {
    ...project,
    assets,
    request,
    resolve,
    ...(from && { from }),
    ...(thinking && { thinking }),
    ...((model !== "default" || tool === "own") && { model }),
    search: (query) => store.search(project, query),
    read: Effect.fnUntraced(function* (ids) {
      const intact = yield* Effect.filter(ids, (id) => Effect.isSuccess(readable(id)), {
        concurrency: 4,
      });
      if (sourceId === undefined) {
        return yield* store.descriptions(intact);
      }
      const notes = yield* store.read(intact, sourceId);
      return new Map(notes.map((note) => [note.assetId, note]));
    }),
    frames,
    emit: (event) => publish({ _tag: "Chat", event }),
  });
  if (cut) {
    yield* store.checkFiles(usedIds(cut));
  }
  beginCommit();
  yield* store.write({
    ...project,
    brief,
    ...(project.automaticName &&
      title &&
      title !== project.name && { name: title, automaticName: false }),
    ...(!project.cuts.length && dimensions(brief.aspectRatio)),
    ...(cut && { assetIds: [...new Set([...project.assetIds, ...usedIds(cut)])] }),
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
