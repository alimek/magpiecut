import { execFile } from "node:child_process";
import { readdir, rm } from "node:fs/promises";
import { join, sep } from "node:path";
import { promisify } from "node:util";
import { recordError } from "./error-log";

const list = (folder: string) => readdir(folder, { withFileTypes: true }).catch(() => []);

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

const isRunning = (pid: number) => {
  try {
    return process.kill(pid, 0);
  } catch {
    return false;
  }
};
/** An unfinished export is hidden and says whose it is: a second copy of the app may be exporting. */
export const unfinishedExport = `.export-${process.pid}-`;

/** They hold copies of originals, often many gigabytes. */
async function removeExports(films: string) {
  for (const film of await list(films)) {
    for (const item of film.isDirectory() ? await list(join(films, film.name)) : []) {
      const owner = /^\.export-(\d+)-/.exec(item.name)?.[1];
      if (item.isDirectory() && owner && !isRunning(Number(owner))) {
        await rm(join(films, film.name, item.name), { recursive: true, force: true });
      }
    }
  }
}

/** Clears what a crash or a forced exit left behind. Runs once, when the app starts. */
export async function removeLeftovers(home: string, films: string) {
  try {
    await stopBrowsers(home);
    await removeExports(films);
  } catch (error) {
    recordError("leftovers", error);
  }
}
