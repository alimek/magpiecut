import { access, constants } from "node:fs/promises";
import { resolve, dirname } from "node:path";
import type { UpdateFailure, UpdateState } from "@magpiecut/core";
import { Effect, Schema } from "effect";
import { app, dialog, Menu, MenuItem } from "electron";
import electronUpdater from "electron-updater";
import { plainNotes, updateFailure } from "./update-policy";

const messages: Record<UpdateFailure, string> = {
  Offline: "Check your internet connection and try again.",
  ReadOnly: "Move MagpieCut to Applications and open it there.",
  DamagedDownload: "The download could not be verified. Download it again.",
  NoRelease: "No release is available yet. Try again later.",
  Unavailable: "Could not check or install this update. Try again later.",
};
const metadata = Schema.Struct({
  version: Schema.NonEmptyString,
  releaseNotes: Schema.optional(
    Schema.NullOr(
      Schema.Union([
        Schema.String,
        Schema.Array(Schema.Struct({ note: Schema.NullOr(Schema.String) })),
      ]),
    ),
  ),
});

export function updates(send: (state: UpdateState) => void) {
  const installedVersion = app.getVersion();
  const { autoUpdater } = electronUpdater;
  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = false;
  autoUpdater.logger = null;
  let state: UpdateState = { _tag: "Idle", installedVersion };
  let busy = false;
  let stopped = false;
  let manual = false;
  let running = false;
  let cancel: (() => void) | undefined;
  let timer: NodeJS.Timeout | undefined;
  const set = (next: UpdateState) => {
    if (stopped) {
      return;
    }
    state = next;
    send(next);
  };
  const fail = (reason: UpdateFailure) => set({ _tag: "Failed", installedVersion, reason });
  autoUpdater.on("error", (error) => {
    // Check and download errors also reject their promises. Installation only emits.
    if (state._tag === "Installing") {
      fail(updateFailure(error));
    }
  });
  autoUpdater.on("download-progress", ({ percent }) => {
    if (state._tag === "Downloading" && Number.isFinite(percent)) {
      set({ ...state, percent: Math.min(100, Math.max(0, Math.round(percent))) });
    }
  });
  let asking = false;
  const install = Effect.gen(function* () {
    if (busy || asking) {
      return yield* Effect.fail("Busy" as const);
    }
    if (state._tag !== "Ready") {
      return yield* Effect.fail("InvalidRequest" as const);
    }
    const ready = state;
    asking = true;
    const { response } = yield* Effect.tryPromise({
      try: () =>
        dialog.showMessageBox({
          buttons: ["Restart and Install", "Later"],
          cancelId: 1,
          defaultId: 1,
          message: "Install MagpieCut " + ready.version + " and restart?",
          detail: ready.notes,
          type: "info",
        }),
      catch: () => "Unexpected" as const,
    }).pipe(
      Effect.ensuring(
        Effect.sync(() => {
          asking = false;
        }),
      ),
    );
    if (response === 0 && !stopped && state === ready) {
      if (busy) {
        return yield* Effect.fail("Busy" as const);
      }
      set({ _tag: "Installing", installedVersion });
      yield* Effect.try({ try: () => autoUpdater.quitAndInstall(), catch: updateFailure }).pipe(
        Effect.catch((error) => Effect.sync(() => fail(error))),
      );
    }
    return state;
  });
  const showResult = () => {
    if (stopped || busy) {
      return;
    }
    if (state._tag === "Ready") {
      Effect.runFork(install);
    } else if (state._tag === "Failed" || state._tag === "Current") {
      void dialog.showMessageBox({
        message: "MagpieCut " + installedVersion,
        detail: state._tag === "Failed" ? messages[state.reason] : "You’re up to date.",
      });
    }
  };
  const paused = () => stopped || state._tag === "Deferred";
  const run = Effect.gen(function* () {
    if (!app.isPackaged) {
      return yield* Effect.fail("Unavailable" as const);
    }
    const bundle = resolve(process.resourcesPath, "../..");
    if (bundle.includes("/AppTranslocation/")) {
      return yield* Effect.fail("ReadOnly" as const);
    }
    yield* Effect.tryPromise({
      try: () => Promise.all([bundle, dirname(bundle)].map((path) => access(path, constants.W_OK))),
      catch: () => "ReadOnly" as const,
    });
    if (paused()) {
      return;
    }
    const result = yield* Effect.tryPromise({
      try: () => autoUpdater.checkForUpdates(),
      catch: updateFailure,
    });
    if (paused()) {
      return;
    }
    if (!result) {
      return yield* Effect.fail("Unavailable" as const);
    }
    if (!result.isUpdateAvailable) {
      set({ _tag: "Current", installedVersion });
      return;
    }
    const { version, releaseNotes } = yield* Schema.decodeUnknownEffect(metadata)(
      result.updateInfo,
    ).pipe(Effect.mapError(() => "Unavailable" as const));
    const notes = plainNotes(
      typeof releaseNotes === "string"
        ? releaseNotes
        : (releaseNotes?.map((r) => r.note).join("\n") ?? ""),
    );
    cancel = () => result.cancellationToken?.cancel();
    set({ _tag: "Downloading", installedVersion, version, percent: 0 });
    yield* Effect.tryPromise({
      try: () => autoUpdater.downloadUpdate(result.cancellationToken),
      catch: updateFailure,
    });
    if (!paused()) {
      set({ _tag: "Ready", installedVersion, version, notes });
    }
  });
  function check(): UpdateState {
    if (stopped || running || state._tag === "Ready" || state._tag === "Installing") {
      return state;
    }
    if (busy) {
      set({ _tag: "Deferred", installedVersion });
      return state;
    }
    running = true;
    set({ _tag: "Checking", installedVersion });
    Effect.runFork(
      run.pipe(
        Effect.catch((error) =>
          Effect.sync(() => {
            if (!paused()) {
              fail(error);
            }
          }),
        ),
        Effect.ensuring(
          Effect.sync(() => {
            running = false;
            cancel = undefined;
            if (stopped || busy) {
              return;
            }
            if (state._tag === "Deferred") {
              check();
              return;
            }
            if (manual) {
              manual = false;
              showResult();
            }
          }),
        ),
      ),
    );
    return state;
  }
  return {
    state: () => state,
    check,
    install,
    installing: () => state._tag === "Installing",
    setBusy(value: boolean) {
      busy = value;
      if (busy && running) {
        set({ _tag: "Deferred", installedVersion });
        cancel?.();
      } else if (!busy && state._tag === "Deferred") {
        check();
      }
    },
    start() {
      const menu = Menu.getApplicationMenu();
      const submenu = menu?.items[0]?.submenu;
      if (menu && submenu) {
        submenu.insert(
          1,
          new MenuItem({
            label: "Check for Updates…",
            click: () => {
              if (state._tag === "Installing") {
                return;
              }
              if (busy) {
                check();
                void dialog.showMessageBox({
                  message: "Check for Updates",
                  detail: "Try again when the current job finishes.",
                });
                return;
              }
              if (state._tag === "Ready") {
                showResult();
              } else {
                manual = true;
                check();
              }
            },
          }),
        );
        Menu.setApplicationMenu(menu);
      }
      if (app.isPackaged) {
        check();
        timer = setInterval(check, 4 * 60 * 60 * 1000);
        timer.unref();
      }
    },
    stop() {
      stopped = true;
      clearInterval(timer);
      cancel?.();
    },
  };
}
