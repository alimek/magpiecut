import { fileURLToPath } from "node:url";
import { app, BrowserWindow, shell } from "electron";
import { startUpdates } from "./updates";

const fromDist = (path: string) => fileURLToPath(new URL(`../${path}`, import.meta.url));

const openWindow = async () => {
  const window = new BrowserWindow({
    backgroundColor: "#0f0f0f",
    height: 900,
    minHeight: 720,
    minWidth: 1100,
    show: false,
    titleBarStyle: "hiddenInset",
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      preload: fromDist("preload/index.cjs"),
      sandbox: true,
    },
    width: 1440,
  });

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
app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    void openWindow();
  }
});

// Electron needs module evaluation to finish before it can emit ready.
void app.whenReady().then(async () => {
  await openWindow();
  startUpdates();
});
