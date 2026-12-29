import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdir, readdir, rm, stat } from "node:fs/promises";
import { basename, dirname, join, sep } from "node:path";
import { promisify } from "node:util";
import { Effect, Schema as S } from "effect";
import { recordError } from "./error-log";
import { io, read, save } from "./storage";

/** The browser that renders a film runs on its own, so it stays when the app is forced to quit. */
async function stopBrowsers(home: string) {
  const { stdout } = await promisify(execFile)("/bin/ps", ["-axo", "pid=,command="]);
  const ours = join(home, ".remotion") + sep;
  for (const line of stdout.split("\n")) {
    const [, pid, command] = /^\s*(\d+) (.+)$/.exec(line) ?? [];
    if (pid && command?.startsWith(ours)) {
      try {
        process.kill(Number(pid), "SIGKILL");
      } catch {
        // It ended together with its parent.
      }
    }
  }
}

const hidden = ".export-";
/**
 * An unfinished export holds copies of originals, often many gigabytes, in a hidden folder where the
 * user keeps films. That can be any disk, so the app notes the exact folder before it makes it and
 * never has to search for one.
 */
const notesFolder = (home: string) => join(home, "unfinished-exports");

const clear = (note: string) =>
  Effect.gen(function* () {
    const folder = yield* read(note, S.String);
    if (folder !== undefined && basename(folder).startsWith(hidden)) {
      // Fails while the disk is away, and the note stays for the next start.
      yield* io(() => stat(dirname(folder)));
      yield* io(() => rm(folder, { recursive: true, force: true }));
    }
    yield* io(() => rm(note, { force: true }));
  }).pipe(
    Effect.catch((error) => Effect.sync(() => recordError("leftovers", { error, note }))),
    Effect.uninterruptible,
  );

/** A folder to export into. What is still there when the scope closes, or after a crash, goes away. */
export const unfinishedExport = (home: string, destination: string) => {
  const name = randomUUID() + ".json";
  const output = join(destination, hidden + randomUUID());
  return Effect.acquireRelease(save(notesFolder(home), name, output), () =>
    clear(join(notesFolder(home), name)),
  ).pipe(Effect.andThen(io(() => mkdir(output))), Effect.as(output));
};

/** Clears what a crash or a forced exit left behind. Runs once, when the app starts. */
export async function removeLeftovers(home: string) {
  try {
    await stopBrowsers(home);
  } catch (error) {
    recordError("leftovers", error);
  }
  const notes = await readdir(notesFolder(home)).catch(() => []);
  // Nobody waits for this: a network disk can take long to answer.
  void Effect.runPromise(
    Effect.forEach(
      notes.filter((name) => name.endsWith(".json")),
      (name) => clear(join(notesFolder(home), name)),
      { discard: true },
    ),
  );
}
