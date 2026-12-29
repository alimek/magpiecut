import type { MediaAsset } from "@magpiecut/core";
import type { MediaLibrary } from "@magpiecut/photos";
import { Effect, Semaphore } from "effect";
import { database } from "./library-db";
import type { LibraryDatabase } from "./library-db";

/** Only called after consent, for the current requests. No network work on the frame path. */
export function descriptionPlaces(db: LibraryDatabase, library: MediaLibrary["Service"]) {
  const slot = Semaphore.makeUnsafe(1);
  const pending = new Set<string>();
  const failed = new Map<string, number>();
  let next = 0;
  return Effect.fnUntraced(function* (assets: ReadonlyArray<MediaAsset>, language: "en" | "pl") {
    const lookups = yield* database(() => db.locate(assets, language));
    yield* Effect.forEach(
      lookups,
      Effect.fnUntraced(function* ({ area, latitude, longitude, id }) {
        if (pending.has(area) || (failed.get(area) ?? 0) > Date.now()) {
          return;
        }

        pending.add(area);
        yield* slot
          .withPermit(
            Effect.gen(function* () {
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
              } else {
                failed.set(area, Date.now() + 60_000);
              }
            }),
          )
          .pipe(Effect.ensuring(Effect.sync(() => pending.delete(area))));
      }),
      { concurrency: "unbounded", discard: true },
    );
  });
}
