import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { Effect } from "effect";
import { WriteFailed } from "./errors.ts";

/** Where the recordings of a film are. */
export const VOICE_FOLDER = "voice";

export const writing = <Value>(work: () => Promise<Value>): Effect.Effect<Value, WriteFailed> =>
  Effect.tryPromise({
    catch: (error) =>
      new WriteFailed({ message: error instanceof Error ? error.message : String(error) }),
    try: work,
  });

/**
 * A folder for unfinished files, removed at the end. It is inside the target folder, so the last
 * step is a rename and never leaves half a file.
 */
export const makeWorkFolder = (folder: string) =>
  Effect.acquireRelease(
    writing(async () => {
      await mkdir(folder, { recursive: true });
      return mkdtemp(join(folder, ".unfinished-"));
    }),
    (path) => Effect.promise(() => rm(path, { force: true, recursive: true }).catch(() => {})),
  );
