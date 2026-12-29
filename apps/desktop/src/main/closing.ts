import { app } from "electron";
import type { BrowserWindow } from "electron";

/** Keeps the window open until the page has saved what the user typed, or they agree to lose it. */
export function closing(current: () => BrowserWindow | undefined, ask: () => void) {
  let unsaved = false;
  let quitting = false;
  return {
    setUnsaved: (value: boolean) => {
      unsaved = value;
    },
    guard: (window: BrowserWindow) => {
      window.on("close", (event) => {
        if (unsaved) {
          event.preventDefault();
          ask();
        }
      });
      // A page that crashed can't save or answer.
      window.webContents.on("render-process-gone", () => {
        unsaved = false;
      });
      window.on("closed", () => {
        unsaved = false;
        if (quitting) {
          app.quit();
        }
      });
    },
    answer: (close: boolean) => {
      if (close) {
        unsaved = false;
        current()?.close();
      } else {
        quitting = false;
      }
    },
    /** Closes the window before the app stops, because saving needs a running app. */
    closeFirst: () => {
      const window = current();
      quitting = window !== undefined;
      window?.close();
      return quitting;
    },
  };
}
