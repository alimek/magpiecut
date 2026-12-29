import { Effect } from "effect";
import { app, dialog } from "electron";
import electronUpdater from "electron-updater";

type UpdateState = "idle" | "checking" | "downloading" | "ready" | "installing" | "failed";

interface Updates {
  subscribe: (listener: (state: UpdateState) => void) => () => void;
}

export function startUpdates(busy: () => boolean): Updates {
  let state: UpdateState = "idle";
  const listeners = new Set<(value: UpdateState) => void>();
  const setState = (next: UpdateState) => {
    state = next;
    for (const listener of listeners) {
      listener(next);
    }
  };

  if (app.isPackaged) {
    const { autoUpdater } = electronUpdater;
    autoUpdater.autoInstallOnAppQuit = false;
    autoUpdater.logger = null;
    autoUpdater.on("error", () => setState("failed"));

    const check = Effect.gen(function* () {
      setState("checking");
      const result = yield* Effect.tryPromise(() => autoUpdater.checkForUpdates());
      const download = result?.downloadPromise;
      if (!download) {
        setState("idle");
        return;
      }

      setState("downloading");
      yield* Effect.tryPromise(() => download);
      setState("ready");
      while (busy()) {
        yield* Effect.sleep("1 second");
      }
      const { response } = yield* Effect.tryPromise(() =>
        dialog.showMessageBox({
          buttons: ["Restart and Install", "Later"],
          cancelId: 1,
          defaultId: 1,
          message: "A MagpieCut update is ready. Restart to install it?",
          type: "info",
        }),
      );
      if (response === 0 && !busy()) {
        setState("installing");
        autoUpdater.quitAndInstall();
      }
    });
    Effect.runFork(check.pipe(Effect.catch(() => Effect.sync(() => setState("failed")))));
  }

  return {
    subscribe(listener) {
      listeners.add(listener);
      listener(state);
      return () => listeners.delete(listener);
    },
  };
}
