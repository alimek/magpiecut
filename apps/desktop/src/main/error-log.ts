import { appendFileSync, mkdirSync, renameSync, statSync } from "node:fs";
import { join } from "node:path";
import { inspect } from "node:util";
import { app } from "electron";

const LARGEST = 1024 * 1024;

export const errorLog = () => join(app.getPath("logs"), "errors.log");

/** Keeps what the short message on screen leaves out. The file never leaves this Mac. */
export function recordError(what: string, error: unknown): void {
  try {
    const file = errorLog();
    mkdirSync(app.getPath("logs"), { recursive: true });
    if ((statSync(file, { throwIfNoEntry: false })?.size ?? 0) > LARGEST) {
      renameSync(file, `${file}.old`);
    }
    const details = inspect(error, { depth: 6 });
    const entry = `${new Date().toISOString()} ${app.getVersion()} ${what}\n${details}\n\n`;
    appendFileSync(file, entry, { mode: 0o600 });
  } catch {
    // Losing a log entry must not stop the app.
  }
}
