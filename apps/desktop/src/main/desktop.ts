import { randomUUID } from "node:crypto";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import { desktopMethods, JobEvent, ProjectId } from "@magpiecut/core";
import type { AssetId, DesktopApi, Project } from "@magpiecut/core";
import { MediaLibrary } from "@magpiecut/photos";
import { ffprobePath } from "@magpiecut/render";
import { Effect, Exit, ManagedRuntime, Schema, Struct, Semaphore } from "effect";
import { app, dialog, ipcMain, protocol, shell } from "electron";
import type { WebContents } from "electron";
import { editing } from "./ai";
import { films, prepareCut } from "./film";
import { failure, jobs } from "./jobs";
import { media, visible } from "./media";
import { io, publicProject, storage, usedIds } from "./storage";

type Calls = Omit<DesktopApi, "onJobEvent">;
type Handlers = {
  [K in keyof Calls]: (
    ...args: (typeof desktopMethods)[K]["args"]["Type"]
  ) => Effect.Effect<Extract<Awaited<ReturnType<Calls[K]>>, { _tag: "Ok" }>["value"], unknown>;
};

export async function desktop(
  resources: string,
  helperPath: string,
  page: string,
  current: () => WebContents | undefined,
) {
  const home = app.getPath("userData");
  await mkdir(home, { recursive: true });
  // Remotion locates the browser cache relative to cwd. Finder may start us in /.
  process.chdir(home);
  // Only one app instance owns this cache. Clear leftovers from a forced exit.
  const cache = join(home, "previews");
  await rm(cache, { recursive: true, force: true });
  await mkdir(cache, { recursive: true });
  const scratch = await mkdtemp(join(cache, "session-"));
  const probe = ffprobePath().replace("/app.asar/", "/app.asar.unpacked/");
  const runtime = ManagedRuntime.make(MediaLibrary.layer({ ffprobePath: probe, helperPath }));
  const library = await runtime.runPromise(MediaLibrary);
  const store = storage(home);
  const source = media(store, library, scratch);
  const ai = editing(store, library, scratch);
  const film = films(library, scratch, resources, dirname(probe), source.url);
  const job = jobs((event) => {
    const target = current();
    if (target && !target.isDestroyed() && target.getURL() === page) {
      target.send("magpie:event", Schema.decodeUnknownSync(JobEvent)(event));
    }
  });
  const lock = Semaphore.makeUnsafe(1);
  const assets = Effect.fnUntraced(function* (ids: ReadonlyArray<AssetId>, refresh = false) {
    const found = yield* source.get(ids, refresh);
    if (found.length !== new Set(ids).size) {
      return yield* Effect.fail("MediaGone" as const);
    }
    return found;
  });
  const select = Effect.fnUntraced(function* (id: ProjectId, version: number, refresh = false) {
    const project = yield* store.get(id);
    const cut = project.cuts.find((item) => item.version === version);
    if (!cut) {
      return yield* Effect.fail("CutMissing" as const);
    }
    return {
      project,
      cut,
      assets: yield* assets(usedIds(cut), refresh),
      directory: store.directory(id),
    };
  });
  const plan = (id: ProjectId, revision?: { version: number; instruction: string }) =>
    job.start(revision ? "revise" : "plan", (report, publish) =>
      Effect.gen(function* () {
        const project = yield* store.get(id);
        const from = project.cuts.find((cut) => cut.version === revision?.version);
        const items = yield* assets([...project.assetIds, ...(from ? usedIds(from) : [])]);
        yield* ai.plan(project, items, report, publish, revision);
      }).pipe(Semaphore.withPermit(lock)),
    );
  const handlers: Handlers = {
    photosAccess: () => library.photosAccess,
    requestPhotosAccess: () => library.requestPhotosAccess,
    listAlbums: () =>
      library.listAlbums.pipe(
        Effect.map((albums) =>
          albums.map((album) =>
            album.coverAssetId
              ? { ...album, coverAssetId: store.remember(album.coverAssetId) }
              : album,
          ),
        ),
      ),
    listAssets: (id) =>
      library.listAssets(id).pipe(Effect.map((items) => items.map(store.register).map(visible))),
    pickFilesFromDisk: () =>
      Effect.gen(function* () {
        const picked = yield* io(() =>
          dialog.showOpenDialog({ properties: ["openFile", "multiSelections"] }),
        );
        const files = yield* library.openFiles(picked.filePaths);
        return {
          assets: files.assets.map(store.register).map(visible),
          unusableCount: files.unusablePaths.length,
        };
      }),
    getAssets: (ids) => source.get(ids).pipe(Effect.map((items) => items.map(visible))),
    listProjects: () => store.listProjects,
    getProject: (id) => store.get(id).pipe(Effect.map(publicProject)),
    createProject: (name, brief, ids) => {
      const project: Project = {
        schemaVersion: 1,
        id: ProjectId.make(randomUUID()),
        name,
        brief,
        assetIds: [...new Set(ids)],
        cuts: [],
        frameRate: { numerator: 25, denominator: 1 },
        width: brief.aspectRatio === "16:9" ? 1920 : 1080,
        height: brief.aspectRatio === "9:16" ? 1920 : 1080,
      };
      return store.write(project);
    },
    setFootage: (id, ids) =>
      Effect.gen(function* () {
        const project = yield* store.get(id);
        return yield* store.write({ ...project, assetIds: [...new Set(ids)] });
      }).pipe(Semaphore.withPermit(lock)),
    getTools: () => ai.getTools,
    getDescriptions: (ids) =>
      store.descriptions(ids).pipe(Effect.map((found) => [...found.values()])),
    describe: (ids, quality, language) =>
      job.start("describe", (report, publish) =>
        Effect.gen(function* () {
          yield* ai.describe(yield* assets(ids), quality, language, report, publish);
        }),
      ),
    planCut: (id) => plan(id),
    reviseCut: (id, version, instruction) => plan(id, { version, instruction }),
    getPreview: (id, version) => select(id, version).pipe(Effect.flatMap(film.preview)),
    getExportInfo: (id, version) =>
      select(id, version, true).pipe(
        Effect.map(({ assets: items, cut }) => ({
          usedItems: items.length,
          cloudItems: items.filter((item) => item.availability === "cloudOnly").length,
          truncatedVoiceIds: prepareCut(cut).truncatedVoiceIds,
        })),
      ),
    exportCut: (id, version, formats) =>
      job.start("export", (report, publish) =>
        select(id, version).pipe(
          Effect.flatMap((selected) => film.run(selected, formats, report, publish)),
        ),
      ),
    showInFinder: (id) =>
      Effect.gen(function* () {
        const folder = film.folders.get(id);
        if (!folder) {
          return yield* Effect.fail("InvalidRequest" as const);
        }
        shell.showItemInFolder(folder);
      }),
    cancelJob: job.cancel,
  };
  const controller = new AbortController();
  const pending = new Set<Promise<unknown>>();
  function track<A>(promise: Promise<A>) {
    pending.add(promise);
    return promise.finally(() => pending.delete(promise));
  }
  protocol.handle("magpie-media", (request) => track(source.handle(request, controller.signal)));
  function register<K extends keyof Calls>(name: K) {
    const method = desktopMethods[name];
    const decode = Schema.decodeUnknownSync(method.reply);
    ipcMain.handle("magpie:" + name, async (event, data: unknown) => {
      const target = current();
      if (
        controller.signal.aborted ||
        event.sender !== target ||
        event.senderFrame !== target.mainFrame ||
        event.senderFrame.url !== page
      ) {
        return decode({ _tag: "Error", error: "InvalidRequest" });
      }
      try {
        const args = Schema.decodeUnknownSync(method.args)(data);
        const run = handlers[name];
        const result = await track(
          Effect.runPromiseExit(run(...args), { signal: controller.signal }),
        );
        return decode(
          Exit.isSuccess(result)
            ? { _tag: "Ok", value: result.value }
            : { _tag: "Error", error: failure(result.cause) },
        );
      } catch {
        return decode({ _tag: "Error", error: "InvalidRequest" });
      }
    });
  }
  Struct.keys(desktopMethods).forEach(register);
  return {
    busy: job.busy,
    stop: async () => {
      controller.abort();
      await Promise.allSettled(pending);
      await Effect.runPromise(job.stop());
      await runtime.dispose();
      await rm(scratch, { recursive: true, force: true });
    },
  };
}
