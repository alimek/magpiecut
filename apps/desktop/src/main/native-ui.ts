import type { ConfirmOptions, ContextMenuItem, JobEvent, MenuAction } from "@magpiecut/core";
import { app, dialog, Menu, Notification, shell } from "electron";
import type { BrowserWindow, MenuItemConstructorOptions } from "electron";

type UiLanguage = "en" | "pl";

interface NativeMenuLabels {
  readonly about: string;
  readonly checkForUpdates: string;
  readonly settings: string;
  readonly hide: string;
  readonly hideOthers: string;
  readonly showAll: string;
  readonly quit: string;
  readonly file: string;
  readonly newFilm: string;
  readonly exportFilm: string;
  readonly closeWindow: string;
  readonly edit: string;
  readonly undo: string;
  readonly redo: string;
  readonly cut: string;
  readonly copy: string;
  readonly paste: string;
  readonly selectAll: string;
  readonly window: string;
  readonly minimize: string;
  readonly zoom: string;
  readonly bringAllToFront: string;
  readonly help: string;
  readonly documentation: string;
  readonly jobDoneTitle: string;
  readonly jobFailedTitle: string;
  readonly jobKinds: Record<JobEvent["kind"], string>;
}

const LABELS: Record<UiLanguage, NativeMenuLabels> = {
  en: {
    about: "About MagpieCut",
    checkForUpdates: "Check for Updates…",
    settings: "Settings…",
    hide: "Hide MagpieCut",
    hideOthers: "Hide Others",
    showAll: "Show All",
    quit: "Quit MagpieCut",
    file: "File",
    newFilm: "New Film",
    exportFilm: "Export…",
    closeWindow: "Close Window",
    edit: "Edit",
    undo: "Undo",
    redo: "Redo",
    cut: "Cut",
    copy: "Copy",
    paste: "Paste",
    selectAll: "Select All",
    window: "Window",
    minimize: "Minimize",
    zoom: "Zoom",
    bringAllToFront: "Bring All to Front",
    help: "Help",
    documentation: "MagpieCut Guide",
    jobDoneTitle: "MagpieCut finished",
    jobFailedTitle: "MagpieCut could not finish",
    jobKinds: {
      describe: "Footage descriptions are ready.",
      plan: "First cut is ready.",
      revise: "Revised cut is ready.",
      export: "Export is ready.",
      prepare: "Originals downloaded from iCloud.",
      voice: "Voice-over recording is ready.",
      music: "Music track added.",
    },
  },
  pl: {
    about: "O MagpieCut",
    checkForUpdates: "Sprawdź uaktualnienia…",
    settings: "Ustawienia…",
    hide: "Ukryj MagpieCut",
    hideOthers: "Ukryj pozostałe",
    showAll: "Pokaż wszystko",
    quit: "Zakończ MagpieCut",
    file: "Plik",
    newFilm: "Nowy film",
    exportFilm: "Eksportuj…",
    closeWindow: "Zamknij okno",
    edit: "Edycja",
    undo: "Cofnij",
    redo: "Ponów",
    cut: "Wytnij",
    copy: "Kopiuj",
    paste: "Wklej",
    selectAll: "Zaznacz wszystko",
    window: "Okno",
    minimize: "Minimalizuj",
    zoom: "Powiększ",
    bringAllToFront: "Przenieś wszystko na wierzch",
    help: "Pomoc",
    documentation: "Przewodnik MagpieCut",
    jobDoneTitle: "MagpieCut zakończył pracę",
    jobFailedTitle: "MagpieCut napotkał błąd",
    jobKinds: {
      describe: "Opisy materiałów są gotowe.",
      plan: "Pierwszy montaż jest gotowy.",
      revise: "Poprawiona wersja jest gotowa.",
      export: "Eksport jest gotowy.",
      prepare: "Pobrano oryginały z iCloud.",
      voice: "Nagranie lektora jest gotowe.",
      music: "Dodano ścieżkę muzyczną.",
    },
  },
};

export function detectAppLanguage(): UiLanguage {
  const locale = app.getLocale().toLowerCase();
  return locale === "pl" || locale.startsWith("pl-") ? "pl" : "en";
}

export function setApplicationMenu(
  language: UiLanguage,
  canExport: boolean,
  onAction: (action: MenuAction) => void,
  checkForUpdates: () => void,
): void {
  const l = LABELS[language];

  app.setAboutPanelOptions({
    applicationName: "MagpieCut",
    applicationVersion: app.getVersion(),
  });

  const template: Array<MenuItemConstructorOptions> = [
    ...(process.platform === "darwin"
      ? [
          {
            label: "MagpieCut",
            submenu: [
              { role: "about" as const, label: l.about },
              { label: l.checkForUpdates, click: checkForUpdates },
              { type: "separator" as const },
              {
                label: l.settings,
                accelerator: "CmdOrCtrl+,",
                click: () => onAction("settings"),
              },
              { type: "separator" as const },
              { role: "hide" as const, label: l.hide },
              { role: "hideOthers" as const, label: l.hideOthers },
              { role: "unhide" as const, label: l.showAll },
              { type: "separator" as const },
              { role: "quit" as const, label: l.quit },
            ],
          },
        ]
      : []),
    {
      label: l.file,
      submenu: [
        {
          label: l.newFilm,
          accelerator: "CmdOrCtrl+N",
          click: () => onAction("new-film"),
        },
        {
          label: l.exportFilm,
          accelerator: "CmdOrCtrl+E",
          enabled: canExport,
          click: () => onAction("export"),
        },
        { type: "separator" },
        { role: "close", label: l.closeWindow },
      ],
    },
    {
      label: l.edit,
      submenu: [
        { role: "undo", label: l.undo },
        { role: "redo", label: l.redo },
        { type: "separator" },
        { role: "cut", label: l.cut },
        { role: "copy", label: l.copy },
        { role: "paste", label: l.paste },
        { role: "selectAll", label: l.selectAll },
      ],
    },
    {
      label: l.window,
      submenu: [
        { role: "minimize", label: l.minimize },
        { role: "zoom", label: l.zoom },
        ...(process.platform === "darwin"
          ? [{ type: "separator" as const }, { role: "front" as const, label: l.bringAllToFront }]
          : []),
      ],
    },
    {
      role: "help",
      label: l.help,
      submenu: [
        {
          label: l.documentation,
          click: () => {
            void shell.openExternal("https://github.com/alimek/magpiecut#readme");
          },
        },
      ],
    },
  ];

  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

export function showNativeContextMenu(
  win: BrowserWindow,
  items: ReadonlyArray<ContextMenuItem>,
): Promise<string | null> {
  if (items.length === 0) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    let settled = false;
    const finish = (value: string | null) => {
      if (!settled) {
        settled = true;
        resolve(value);
      }
    };
    const menu = Menu.buildFromTemplate(
      items.map((item) => ({
        label: item.label,
        enabled: !item.disabled,
        click: () => finish(item.id),
      })),
    );
    menu.popup({
      window: win,
      callback: () => finish(null),
    });
  });
}

export async function showNativeConfirm(
  win: BrowserWindow,
  options: ConfirmOptions,
): Promise<boolean> {
  const { response } = await dialog.showMessageBox(win, {
    type: options.destructive ? "warning" : "question",
    message: options.title,
    detail: options.message,
    buttons: [options.confirmLabel, options.cancelLabel],
    defaultId: options.destructive ? 1 : 0,
    cancelId: 1,
  });
  return response === 0;
}

export function updateDockProgress(win: BrowserWindow | undefined, event: JobEvent): void {
  if (!win || win.isDestroyed()) {
    return;
  }
  if (event._tag === "Progress") {
    const fraction = event.total > 0 ? Math.min(1, Math.max(0, event.done / event.total)) : 2;
    win.setProgressBar(fraction);
  } else if (event._tag === "Completed" || event._tag === "Cancelled" || event._tag === "Failed") {
    win.setProgressBar(-1);
  }
}

export function notifyBackgroundJobDone(
  win: BrowserWindow | undefined,
  event: JobEvent,
  language: UiLanguage,
): void {
  if (!win || win.isDestroyed() || win.isFocused() || !Notification.isSupported()) {
    return;
  }
  if (event._tag !== "Completed" && event._tag !== "Failed") {
    return;
  }
  const l = LABELS[language];
  const notification = new Notification({
    title: event._tag === "Completed" ? l.jobDoneTitle : l.jobFailedTitle,
    body: l.jobKinds[event.kind],
    silent: process.argv.includes("--mute-audio"),
  });
  notification.on("click", () => {
    if (!win.isDestroyed()) {
      win.show();
      win.focus();
    }
  });
  notification.show();
}
