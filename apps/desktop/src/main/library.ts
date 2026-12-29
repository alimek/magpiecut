import { basename } from "node:path";
import { descriptionRequests, recoverRun, requestsAtOnce } from "./description-queue";
import type { DescriptionRequest } from "./description-queue";
import type { AssetId, DescribingOptions, MediaAsset, PauseReason } from "@magpiecut/core";
import type { MediaLibrary } from "@magpiecut/photos";
import { Cause, Deferred, Effect, Exit, Fiber } from "effect";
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
      const items = yield* media.scanPhotos(source._tag === "Album" ? source.albumId : undefined);
      return items.map(({ asset, context }) => ({
        asset: store.forIndex(asset, null),
        stamp: null,
        context,
      }));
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
  /** What each running request still has to describe, and how to stop it. */
  const running = new Set<{ ids: ReadonlyArray<AssetId>; stop: Deferred.Deferred<void> }>();
  let worker: Fiber.Fiber<void, unknown> | undefined;
  let scanning: Fiber.Fiber<void, unknown> | undefined;
  let stopped = false;
  let rescan = false;
  let read = false;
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
  /** An item that left the library must stop being sent. Other requests go on. */
  const stopRemoved = Effect.suspend(() =>
    Effect.forEach(
      [...running].filter(({ ids }) => ids.some((id) => !db.waiting(id))),
      ({ stop }) => Deferred.succeed(stop, undefined),
      { discard: true },
    ),
  );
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
    request: DescriptionRequest,
    ids: ReadonlyArray<AssetId>,
    isolated: boolean,
  ) {
    const { options, downloads } = request;
    const waiting = yield* database(() => ids.filter(db.waiting));
    if (!waiting.length) {
      return [];
    }
    const job = { ids: waiting, stop: yield* Deferred.make<void>() };
    const finished = (id: AssetId) => {
      job.ids = job.ids.filter((other) => other !== id);
      progress.delete(id);
      notify();
    };
    yield* Effect.acquireRelease(
      Effect.sync(() => {
        running.add(job);
        notify();
      }),
      () =>
        Effect.sync(() => {
          running.delete(job);
          job.ids.forEach(finished);
        }),
    );
    const assets = (yield* Effect.forEach(waiting, prepare, { concurrency: 4 })).flat();
    const ready = new Set(assets.map((asset) => asset.id));
    waiting.filter((id) => !ready.has(id)).forEach(finished);
    if (!assets.length) {
      return [];
    }
    const result = yield* Effect.result(
      ai
        .describe(
          assets,
          options.quality,
          options.language,
          (done) => {
            consecutive = 0;
            finished(done);
          },
          downloads,
          options.tool,
          (id, fraction) => {
            progress.set(id, fraction);
            notify();
          },
        )
        .pipe(Effect.raceFirst(Deferred.await(job.stop))),
    );
    if (result._tag === "Success") {
      consecutive = 0;
      return [];
    }
    const error = result.failure;
    if (typeof error === "string") {
      if (error === "ToolMissing") {
        yield* pause(yield* ai.describeBlock(options.tool));
      } else {
        yield* pause(error === "ConsentRequired" ? "consentRequired" : "storage");
      }
      return [];
    }
    const unfinished = yield* database(() => job.ids.filter(db.waiting));
    const recovery = recoverRun(error, unfinished, isolated, consecutive);
    consecutive = recovery.consecutive;
    yield* database(() => recovery.failed.forEach(db.fail));
    if (recovery.pause) {
      yield* pause(recovery.pause);
    }
    return recovery.retry;
  }, Effect.scoped);
  const active = Effect.gen(function* () {
    const { paused, options } = yield* database(db.settings);
    return stopped || paused ? null : options;
  });
  const run = Effect.gen(function* () {
    const first = yield* active;
    if (!first) {
      return;
    }
    const next = descriptionRequests((media, limit, afterId) =>
      db.list({ status: "waiting", media, limit, ...(afterId && { afterId }) }),
    );
    // Each place takes the next request as soon as it is free, so a long video holds up only one.
    const work = Effect.gen(function* () {
      for (let options = yield* active; options; options = yield* active) {
        const settings = options;
        const request = yield* database(() => next(settings));
        if (!request) {
          return;
        }
        for (const id of yield* attempt(request, request.ids, false)) {
          if (!(yield* active)) {
            return;
          }
          yield* attempt(request, [id], true);
        }
        request.finish();
        yield* Effect.yieldNow;
      }
    });
    yield* Effect.all(
      Array.from({ length: requestsAtOnce(first) }, () => work),
      { concurrency: "unbounded", discard: true },
    );
  });
  const kick = () => {
    // The first reading finds what changed while the app was closed. Later ones don't hold the queue.
    if (stopped || !read) {
      return;
    }
    if (worker) {
      again = true;
      return;
    }
    again = false;
    worker = Effect.runFork(Effect.yieldNow.pipe(Effect.andThen(run)));
    worker.addObserver((exit) => {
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
      yield* stopRemoved;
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
      if (Exit.isSuccess(exit)) {
        read = true;
        kick();
      } else if (!stopped && !rescan) {
        Effect.runSyncExit(pause("storage"));
      }
      // Downloads from iCloud change the library all the time, so the queue can't wait for quiet.
      if (rescan) {
        refresh();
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
    yield* stopRemoved;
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
    state: database(() =>
      db.state(
        [...running].flatMap(({ ids }) => ids),
        Object.fromEntries(progress),
        !!scanning,
      ),
    ),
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
