import { basename } from "node:path";
import { descriptionRun, runLimit, recoverRun } from "./description-queue";
import type { AssetId, DescribingOptions, MediaAsset, PauseReason } from "@magpiecut/core";
import type { MediaLibrary } from "@magpiecut/photos";
import { Cause, Effect, Exit, Fiber } from "effect";
import type { editing } from "./ai";
import { database } from "./library-db";
import type { Source } from "./library-db";
import { opaque } from "./storage";
import type { Store } from "./storage";

type Item = { asset: MediaAsset; stamp: string | null };
type AI = ReturnType<typeof editing>;

const scan = (store: Store, media: MediaLibrary["Service"]) =>
  Effect.fnUntraced(function* (source: Source) {
    if (source._tag === "Photos" || source._tag === "Album") {
      const assets = yield* source._tag === "Photos"
        ? media.listLibrary
        : media.listAssets(source.albumId);
      return assets.map((asset) => ({ asset: store.forIndex(asset, null), stamp: null }));
    }
    const files = yield* media.listFiles(source.path, source._tag === "Folder");
    const items: Array<Item> = [];
    const changed = new Map<string, string>();
    for (const { path, stamp } of files) {
      const known = store.knownFile(path, stamp);
      if (known) {
        items.push({ asset: known, stamp });
      } else {
        changed.set(path, stamp);
      }
    }
    // Inspect only new or replaced files. Never adopt a stamp taken after probing the file.
    const { assets } = yield* media.openFiles([...changed.keys()]);
    for (const asset of assets) {
      if (asset.source._tag === "Disk") {
        const stamp = changed.get(asset.source.path);
        if (stamp) {
          items.push({ asset: store.forIndex(asset, stamp), stamp });
        }
      }
    }
    return items;
  });

export function libraryService(
  store: Store,
  media: MediaLibrary["Service"],
  ai: AI,
  sendChange: () => void,
) {
  const { db } = store;
  const inspect = scan(store, media);
  const progress = new Map<AssetId, number>();
  let current: ReadonlyArray<AssetId> = [];
  let worker: Fiber.Fiber<void, unknown> | undefined;
  let scanning: Fiber.Fiber<void, unknown> | undefined;
  let stopped = false;
  let rescan = false;
  let again = false;
  const listed = new Set<string>();
  const watchers = new Map<string, Fiber.Fiber<void, unknown>>();
  let timer: ReturnType<typeof setTimeout> | undefined;

  // One trailing notification covers all the changes since the last redraw.
  let notification: ReturnType<typeof setTimeout> | undefined;
  const notify = () => {
    if (stopped || notification) {
      return;
    }
    notification = setTimeout(() => {
      notification = undefined;
      sendChange();
    }, 250);
  };
  const setCurrent = (ids: ReadonlyArray<AssetId>) => {
    current = ids;
    for (const id of progress.keys()) {
      if (!ids.includes(id)) {
        progress.delete(id);
      }
    }
    notify();
  };
  const pause = (reason: PauseReason) =>
    database(() => {
      db.pause(reason);
      notify();
    });

  const prepare = Effect.fnUntraced(function* (id: AssetId) {
    const saved = yield* database(() => db.stored(id));
    if (!saved) {
      return yield* Effect.fail("StorageFailed" as const);
    }
    // A file can become an iCloud Drive placeholder while earlier items are being described.
    const source = saved.asset.source;
    if (source._tag === "Disk") {
      const [file] = yield* media
        .listFiles(source.path, false)
        .pipe(Effect.orElseSucceed(() => []));
      if (!file || file.stamp !== saved.stamp || !(yield* Effect.isSuccess(store.checkFile(id)))) {
        yield* database(() => db.fail(id));
        return [];
      }
    }
    return [saved.asset];
  });

  let consecutive = 0;
  const attempt = Effect.fnUntraced(function* (
    run: ReturnType<typeof descriptionRun>,
    ids: ReadonlyArray<AssetId>,
    isolated: boolean,
  ) {
    const waiting = yield* database(() => ids.filter(db.waiting));
    if (!waiting.length) {
      return [];
    }
    progress.clear();
    setCurrent(waiting);
    const assets = (yield* Effect.forEach(waiting, prepare, { concurrency: 4 })).flat();
    setCurrent(assets.map((asset) => asset.id));
    if (!assets.length) {
      return [];
    }
    const result = yield* Effect.result(
      ai.describe(
        assets,
        run.options.quality,
        run.options.language,
        (done) => {
          consecutive = 0;
          setCurrent(current.filter((id) => id !== done));
        },
        run.downloads,
        run.options.tool,
        (id, fraction) => {
          progress.set(id, fraction);
          notify();
        },
      ),
    );
    if (result._tag === "Success") {
      consecutive = 0;
      return [];
    }
    const error = result.failure;
    if (typeof error === "string") {
      if (error === "ToolMissing") {
        yield* pause(yield* ai.describeBlock(run.options.tool));
      } else {
        yield* pause(error === "ConsentRequired" ? "consentRequired" : "storage");
      }
      return [];
    }
    const unfinished = yield* database(() => current.filter(db.waiting));
    const recovery = recoverRun(error, unfinished, isolated, consecutive);
    consecutive = recovery.consecutive;
    yield* database(() => recovery.failed.forEach(db.fail));
    if (recovery.pause) {
      yield* pause(recovery.pause);
    }
    return recovery.retry;
  });
  const run = Effect.gen(function* () {
    let afterId: AssetId | undefined;
    while (!stopped && !scanning) {
      const { paused, options } = yield* database(db.settings);
      if (paused || !options) {
        return;
      }
      const batch = yield* database(() =>
        descriptionRun(
          options,
          db.list({ status: "waiting", limit: runLimit(options), ...(afterId && { afterId }) }),
        ),
      );
      if (!batch.ids.length) {
        return;
      }
      afterId = batch.ids.at(-1);
      const retry = yield* attempt(batch, batch.ids, false);
      for (const id of retry) {
        if ((yield* database(db.settings)).paused) {
          return;
        }
        yield* attempt(batch, [id], true);
      }
      setCurrent([]);
      yield* Effect.yieldNow;
    }
  });
  const kick = () => {
    if (stopped || scanning) {
      return;
    }
    if (worker) {
      again = true;
      return;
    }
    again = false;
    worker = Effect.runFork(Effect.yieldNow.pipe(Effect.andThen(run)));
    worker.addObserver((exit) => {
      setCurrent([]);
      worker = undefined;
      if (Exit.isFailure(exit) && !stopped && !Cause.hasInterrupts(exit.cause)) {
        Effect.runSyncExit(pause("storage"));
      }
      if (again) {
        kick();
      }
    });
  };
  const cancel = Effect.suspend(() => (worker ? Fiber.interrupt(worker) : Effect.void));
  const changed = () => {
    if (stopped) {
      return;
    }
    clearTimeout(timer);
    timer = setTimeout(refresh, 350);
  };
  const watch = (id: string, start: Effect.Effect<void, unknown>) => {
    if (watchers.has(id)) {
      return;
    }
    const fiber = Effect.runFork(start);
    watchers.set(id, fiber);
    fiber.addObserver(() => watchers.delete(id));
  };
  const scanAll = Effect.gen(function* () {
    const sources = yield* database(db.sources);
    const wanted = new Set<string>();
    for (const { source, info } of sources) {
      if ("path" in source) {
        wanted.add(info.id);
        watch(info.id, media.watchDisk(source.path, source._tag === "Folder", changed));
      } else {
        wanted.add("photos");
        watch("photos", media.watchPhotos(changed));
      }
    }
    for (const [id, fiber] of watchers) {
      if (!wanted.has(id)) {
        yield* Fiber.interrupt(fiber);
      }
    }
    for (const { source, info } of sources) {
      const result = yield* Effect.result(inspect(source));
      yield* database(() => {
        if (result._tag === "Success") {
          db.reconcile(info.id, result.success);
        } else {
          db.unavailable(info.id);
        }
        listed.add(info.id);
      });
      notify();
      if (current.some((id) => !db.waiting(id))) {
        yield* cancel;
      }
    }
  });
  // A notification during a scan schedules one more pass, never a competing snapshot.
  function refresh() {
    if (stopped) {
      return;
    }
    if (scanning) {
      rescan = true;
      return;
    }
    rescan = false;
    scanning = Effect.runFork(Effect.yieldNow.pipe(Effect.andThen(scanAll)));
    scanning.addObserver((exit) => {
      scanning = undefined;
      notify();
      if (rescan) {
        refresh();
      } else if (Exit.isSuccess(exit)) {
        kick();
      } else if (!stopped) {
        Effect.runSyncExit(pause("storage"));
      }
    });
  }
  const add = (sources: ReadonlyArray<Source>) =>
    database(() => {
      for (const source of sources) {
        const name =
          "path" in source
            ? basename(source.path)
            : source._tag === "Album"
              ? source.title
              : "Photos";
        const key = "path" in source ? source.path : source._tag === "Album" ? source.albumId : "";
        db.add(opaque(JSON.stringify([source._tag, key])), source, name);
      }
      notify();
      refresh();
    });
  const remove = Effect.fnUntraced(function* (id: string) {
    yield* database(() => db.remove(id));
    listed.delete(id);
    notify();
    if (current.some((id) => !db.waiting(id))) {
      yield* cancel;
    }
    refresh();
  });
  const resume = Effect.fnUntraced(function* (options: DescribingOptions) {
    if (!(yield* ai.requestConsent(options.tool))) {
      return yield* Effect.fail("ConsentRequired" as const);
    }
    again = false;
    yield* cancel;
    yield* database(() => db.resume(options));
    consecutive = 0;
    notify();
    kick();
  });
  return {
    sources: database(() =>
      db.sources().map(({ info }) => ({
        ...info,
        ...(!info.count && !info.unavailable && !listed.has(info.id) ? { reading: true } : null),
      })),
    ),
    add,
    remove,
    refresh,
    resume,
    pause: pause("paused").pipe(Effect.andThen(cancel)),
    state: database(() => db.state(current, Object.fromEntries(progress), !!scanning)),
    describeAgain: (id: AssetId) =>
      database(() => {
        db.describeAgain(id);
        notify();
        kick();
      }),
    acceptDownloads: (token: string) =>
      database(() => {
        db.acceptDownloads(token);
        notify();
        kick();
      }),
    stop: Effect.suspend(() => {
      stopped = true;
      clearTimeout(notification);
      clearTimeout(timer);
      return Fiber.interruptAll([
        ...watchers.values(),
        ...(scanning ? [scanning] : []),
        ...(worker ? [worker] : []),
      ]);
    }),
  };
}
