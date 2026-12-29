import type { MediaAsset } from "@magpiecut/core";
import type { MediaLibrary } from "@magpiecut/photos";
import { Deferred, Effect, Semaphore } from "effect";
import { database } from "./library-db";
import type { LibraryDatabase } from "./library-db";

const PAUSE_MS = 60_000;
const FAILURES_BEFORE_PAUSE = 3;

/** Only called after consent, for the current requests. Ends when every name is known or given up. */
export function descriptionPlaces(db: LibraryDatabase, library: MediaLibrary["Service"]) {
  const slot = Semaphore.makeUnsafe(1);
  const pending = new Map<string, Deferred.Deferred<void>>();
  const failed = new Map<string, number>();
  let next = 0;
  // A point at sea has no name. Several failures in a row mean Apple can't answer now.
  let failures = 0;
  let pausedUntil = 0;
  return Effect.fnUntraced(function* (assets: ReadonlyArray<MediaAsset>, language: "en" | "pl") {
    const lookups = yield* database(() => db.locate(assets, language));
    yield* Effect.forEach(
      lookups,
      Effect.fnUntraced(function* ({ area, latitude, longitude, id }) {
        const running = pending.get(area);
        if (running) {
          return yield* Deferred.await(running);
        }
        if ((failed.get(area) ?? 0) > Date.now()) {
          return;
        }

        const finished = Deferred.makeUnsafe<void>();
        pending.set(area, finished);
        yield* slot
          .withPermit(
            Effect.gen(function* () {
              if (pausedUntil > Date.now()) {
                return;
              }
              const delay = next - Date.now();
              if (delay > 0) {
                yield* Effect.sleep(delay);
              }
              if (!(yield* database(() => db.waiting(id)))) {
                return;
              }
              next = Date.now() + 1250;
              const place = yield* library.placeName(latitude, longitude, language).pipe(
                Effect.timeout(5000),
                Effect.orElseSucceed(() => undefined),
              );
              if (place && (place.name || place.timeZone)) {
                yield* database(() => db.savePlace(area, place));
                failed.delete(area);
                failures = 0;
              } else {
                failed.set(area, Date.now() + PAUSE_MS);
                failures += 1;
                if (failures >= FAILURES_BEFORE_PAUSE) {
                  pausedUntil = Date.now() + PAUSE_MS;
                }
              }
            }),
          )
          .pipe(
            Effect.ensuring(
              Effect.suspend(() => {
                pending.delete(area);
                return Deferred.succeed(finished, undefined);
              }),
            ),
          );
      }),
      { concurrency: "unbounded", discard: true },
    );
  });
}
