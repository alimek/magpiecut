import { basename } from "node:path";
import { toolFailureReason } from "@magpiecut/ai";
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
      return assets.map((asset) => ({ asset: store.register(asset), stamp: null }));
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
          items.push({ asset: store.registerDisk(asset, stamp), stamp });
        }
      }
    }
    return items;
  });

export function libraryService(store: Store, media: MediaLibrary["Service"], ai: AI) {
  const { db } = store;
  const inspect = scan(store, media);
  let current: AssetId | null = null;
  let worker: Fiber.Fiber<void, unknown> | undefined;
  let scanning: Fiber.Fiber<void, unknown> | undefined;
  let stopped = false;
  let rescan = false;
  let again = false;
  const watchers = new Map<string, Fiber.Fiber<void, unknown>>();
  let timer: ReturnType<typeof setTimeout> | undefined;

  const pause = (reason: PauseReason) => database(() => db.pause(reason));
  const run = Effect.gen(function* () {
    let afterId: AssetId | undefined;
    while (!stopped && !scanning) {
      const { paused, options } = yield* database(db.settings);
      if (paused || !options) {
        return;
      }
      const [next] = yield* database(() =>
        db.list({ status: "waiting", limit: 1, ...(afterId && { afterId }) }),
      );
      if (!next) {
        return;
      }
      const { id } = next.item;
      current = id;
      afterId = id;
      const saved = yield* database(() => db.stored(id));
      if (!saved) {
        return yield* pause("storage");
      }
      const cloud = saved.asset.availability === "cloudOnly";
      // A file can become an iCloud Drive placeholder while earlier items are being described.
      const source = saved.asset.source;
      if (source._tag === "Disk") {
        const [file] = yield* media
          .listFiles(source.path, false)
          .pipe(Effect.orElseSucceed(() => []));
        if (!file || file.stamp !== saved.stamp) {
          yield* database(() => db.fail(id));
          continue;
        }
      }
      // Only a per-item approval lets a cloud item reach the head of the queue.
      const describe = ai.describe(
        [saved.asset],
        cloud ? "high" : options.quality,
        options.language,
        () => undefined,
        () => undefined,
        new Set(cloud ? [id] : []),
        options.tool,
      );
      yield* store.checkFile(id).pipe(
        Effect.andThen(describe),
        Effect.catch((error) =>
          Effect.gen(function* () {
            if (error === "ToolMissing") {
              return yield* pause(yield* ai.describeBlock(options.tool));
            }
            if (error === "ConsentRequired") {
              return yield* pause("consentRequired");
            }
            if (error === "StorageFailed") {
              return yield* pause("storage");
            }
            if (
              typeof error === "object" &&
              (error._tag === "ToolFailed" || error._tag === "ToolTimedOut")
            ) {
              return yield* pause(toolFailureReason(error.message) ?? "failed");
            }
            yield* database(() => db.fail(id));
          }),
        ),
      );
      current = null;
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
      current = null;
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
      });
      if (current && !db.waiting(current)) {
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
      refresh();
    });
  const remove = Effect.fnUntraced(function* (id: string) {
    yield* database(() => db.remove(id));
    if (current && !db.waiting(current)) {
      yield* cancel;
    }
    refresh();
  });
  const resume = Effect.fnUntraced(function* (options: DescribingOptions) {
    if (!(yield* ai.requestConsent("describe", options.tool))) {
      return yield* Effect.fail("ConsentRequired" as const);
    }
    yield* cancel;
    yield* database(() => db.resume(options));
    kick();
  });
  return {
    add,
    remove,
    refresh,
    resume,
    pause: pause("paused").pipe(Effect.andThen(cancel)),
    state: database(() => db.state(current)),
    approve: (ids: ReadonlyArray<AssetId>) =>
      database(() => {
        db.approve(ids);
        kick();
      }),
    stop: Effect.suspend(() => {
      stopped = true;
      clearTimeout(timer);
      return Fiber.interruptAll([
        ...watchers.values(),
        ...(scanning ? [scanning] : []),
        ...(worker ? [worker] : []),
      ]);
    }),
  };
}
