import { join } from "node:path";
import { desktop } from "./desktop";
import { allowOnlyMicrophone } from "./microphone";
import { fileURLToPath, pathToFileURL } from "node:url";
import { app, BrowserWindow, shell, protocol } from "electron";

const fromDist = (path: string) => fileURLToPath(new URL(`../${path}`, import.meta.url));

protocol.registerSchemesAsPrivileged([
  {
    scheme: "magpie-media",
    privileges: {
      standard: true,
      secure: true,
      stream: true,
      supportFetchAPI: true,
      corsEnabled: true,
    },
  },
]);
let current: BrowserWindow | undefined;
const openWindow = async (guard: (window: BrowserWindow) => void) => {
  const window = new BrowserWindow({
    backgroundColor: "#0f0f0f",
    height: 900,
    minHeight: 720,
    minWidth: 1100,
    show: false,
    titleBarStyle: "hiddenInset",
    // In the middle of the top bar, which is 48 points high.
    trafficLightPosition: { x: 16, y: 17 },
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      preload: fromDist("preload/index.cjs"),
      sandbox: true,
    },
    width: 1440,
  });

  current = window;
  window.on("closed", () => {
    current = undefined;
  });
  guard(window);
  // The window only ever shows our own page. Links open in the browser.
  window.webContents.on("will-navigate", (event) => event.preventDefault());
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith("https://")) {
      void shell.openExternal(url);
    }
    return { action: "deny" };
  });
  window.once("ready-to-show", () => window.show());

  await window.loadFile(fromDist("renderer/index.html"));
};

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});
// Electron needs module evaluation to finish before it can emit ready.
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  void app.whenReady().then(async () => {
    const resources = app.isPackaged ? process.resourcesPath : app.getAppPath();
    const helper = app.isPackaged
      ? join(resources, "magpie-photos")
      : // The end-to-end tests put a made-up program here, so they never open Apple Photos.
        (process.env["MAGPIECUT_PHOTOS_HELPER"] ??
        join(resources, "../../native/photos-helper/.build/release/magpie-photos"));
    const page = pathToFileURL(fromDist("renderer/index.html")).href;
    allowOnlyMicrophone(page, () => current?.webContents);
    const { stop, start, close } = await desktop(resources, helper, page, () => current);
    let stopped = false;
    let stopping = false;
    app.on("before-quit", (event) => {
      if (stopped) {
        return;
      }
      event.preventDefault();
      if (stopping || close.closeFirst()) {
        return;
      }
      stopping = true;
      void stop()
        .catch(() => undefined)
        .finally(() => {
          stopped = true;
          app.quit();
        });
    });
    app.on("activate", () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        void openWindow(close.guard);
      }
    });
    await openWindow(close.guard);
    start();
  });
}
