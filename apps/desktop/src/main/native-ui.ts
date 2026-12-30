import type { Consent } from "./storage";
import type {
  ConfirmOptions,
  ContextMenuItem,
  Project,
  JobEvent,
  MenuAction,
} from "@magpiecut/core";
import { existsSync } from "node:fs";
import { errorLog } from "./error-log";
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
  readonly showErrorLog: string;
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
    showErrorLog: "Show Error Log in Finder",
    jobDoneTitle: "MagpieCut finished",
    jobFailedTitle: "MagpieCut could not finish",
    jobKinds: {
      chat: "Your editor replied.",
      pictures: "Picture request finished.",
      export: "Export is ready.",
      prepare: "Originals downloaded from iCloud.",
      voice: "Voice-over recording is ready.",
      music: "Music track added.",
      createMusic: "Creating music",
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
    showErrorLog: "Pokaż dziennik błędów w Finderze",
    jobDoneTitle: "MagpieCut zakończył pracę",
    jobFailedTitle: "MagpieCut napotkał błąd",
    jobKinds: {
      chat: "Montażysta odpowiedział.",
      pictures: "Zakończono pracę nad ilustracją.",
      export: "Eksport jest gotowy.",
      prepare: "Pobrano oryginały z iCloud.",
      voice: "Nagranie lektora jest gotowe.",
      music: "Dodano ścieżkę muzyczną.",
      createMusic: "Tworzenie muzyki",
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
  history?: {
    textFocus: boolean;
    canUndo: boolean;
    canRedo: boolean;
    films: ReadonlyArray<Pick<Project, "id" | "name">>;
    activeFilm: Project["id"] | null;
    canChangeFilm: boolean;
  },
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
          label: language === "pl" ? "Otwórz film" : "Open Film",
          enabled: !!history?.films.length,
          submenu:
            history?.films.map(({ id, name }) => ({
              label: name,
              type: "checkbox" as const,
              checked: id === history.activeFilm,
              click: () => onAction({ openFilm: id }),
            })) ?? [],
        },
        {
          label: language === "pl" ? "Zmień nazwę filmu…" : "Rename Film…",
          enabled: !!history?.canChangeFilm,
          click: () => onAction("rename-film"),
        },
        {
          label: language === "pl" ? "Usuń film…" : "Delete Film…",
          enabled: !!history?.canChangeFilm,
          click: () => onAction("delete-film"),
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
        history?.textFocus
          ? { role: "undo", label: l.undo }
          : {
              label: l.undo,
              accelerator: "CmdOrCtrl+Z",
              enabled: history?.canUndo ?? false,
              click: () => onAction("undo"),
            },
        history?.textFocus
          ? { role: "redo", label: l.redo }
          : {
              label: l.redo,
              accelerator: "CmdOrCtrl+Shift+Z",
              enabled: history?.canRedo ?? false,
              click: () => onAction("redo"),
            },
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
        {
          label: l.showErrorLog,
          click: () => {
            const file = errorLog();
            if (existsSync(file)) {
              shell.showItemInFolder(file);
            } else {
              void shell.openPath(app.getPath("logs"));
            }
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

export function aiConsentOptions(
  language: UiLanguage,
  { role, tool, destination }: Consent,
): ConfirmOptions {
  const recipient = {
    own: destination ?? "",
    claude: "Claude Code (Anthropic)",
    codex: "Codex (OpenAI)",
    antigravity: "Antigravity (Google)",
  }[tool];
  const polish = language === "pl";
  const detail = polish
    ? {
        music:
          "Codex wyśle do OpenAI tekst z pola opisu i długość utworu. Tworzenie muzyki zużywa limit Twojego planu ChatGPT.",
        describe:
          "Narzędzie otrzyma pomniejszone zdjęcia i klatki z wybranych materiałów, ich rodzaj, długość, czas klatek w filmie i język opisu. Przy ponownej próbie może dostać więcej klatek. Jeśli są dostępne, otrzyma też datę i godzinę, nazwę miejsca, nazwy albumów i folderów, podpisy i słowa kluczowe. Aby ustalić nazwę miejsca, aplikacja wyśle do Apple przybliżone położenie.",
        models:
          "Aplikacja wyśle prośbę o listę modeli i dwa krótkie testy z przykładowym obrazem i narzędziem. Usługa może naliczyć opłatę.",
        libraryChat:
          "Narzędzie otrzyma rozmowę, nazwę, ustawienia i montaż filmu. Może przeszukać całą wybraną bibliotekę lub jedno źródło i otrzymać nazwy źródeł, daty, nazwy miejsc lub przybliżone współrzędne, opisy, transkrypcje oraz pomniejszone zdjęcia i klatki.",
        chat: "Narzędzie otrzyma rozmowę, ustawienia i montaż filmu, opisy wraz z transkrypcją mowy i dane wybranych materiałów oraz pomniejszone zdjęcia i klatki na żądanie.",
        plan: "Narzędzie otrzyma Twoje polecenie, ustawienia filmu, opisy wraz z transkrypcją mowy, rodzaj, wymiary, długość i kolejność materiałów. Przy poprawkach dostanie też Twoje uwagi, sceny, notatki, czasy ujęć, kadrowanie, napisy, narrację i pomysł na muzykę. Może dostać poprzednią odpowiedź i listę błędów.",
        pictures:
          "Narzędzie otrzyma opis ilustracji z planu filmu, proporcje obrazu i informację o przezroczystości. Opis może zawierać szczegóły z Twoich materiałów.",
      }
    : {
        music:
          "Codex sends the text in the description field and the track length to OpenAI. Creating music counts towards your ChatGPT plan’s limit.",
        describe:
          "The tool receives resized photos and frames from selected clips, media type, duration, frame positions and description language. It may get more frames on a retry. When available, it also receives the date and time, place name, album and folder names, captions and keywords. The app sends approximate positions to Apple to look up place names.",
        models:
          "The server may receive a model list request and two short tests with a sample image and a tool. Charges may apply. No film data is sent.",
        libraryChat:
          "The tool receives your conversation, film name, settings and edit. It can search the whole library or the chosen source and receive source names, dates, place names or approximate coordinates, descriptions, transcripts and resized photos and frames.",
        chat: "The tool receives the conversation, film settings and edit, descriptions including speech transcripts, media details of selected footage, and resized photos and frames on request.",
        plan: "The tool receives your request, film settings, descriptions including speech transcripts, media types, dimensions, lengths and order. Revisions include your changes, scenes, notes, shot timings, framing, titles, narration and music ideas. Retries may include the previous answer and errors.",
        pictures:
          "The tool receives the picture prompt from the plan, aspect ratio and transparency setting. The prompt may include details from your footage.",
      };
  const job = polish
    ? {
        music: "tworzenie muzyki",
        models: "sprawdzenie modeli",
        libraryChat: "czat o filmie z dostępem do biblioteki",
        chat: "czat o filmie",
        describe: "opisy materiałów",
        plan: "montaż i poprawki",
        pictures: "ilustracje",
      }
    : {
        music: "creating music",
        models: "model checks",
        libraryChat: "film chat with library access",
        chat: "film chat",
        describe: "footage descriptions",
        plan: "planning and revisions",
        pictures: "pictures",
      };
  const copies =
    tool === "antigravity"
      ? polish
        ? "Antigravity zachowuje rozmowy i obrazy."
        : "Antigravity keeps conversations and images."
      : tool === "codex" && role === "pictures"
        ? polish
          ? "Codex zachowuje wygenerowane obrazy."
          : "Codex keeps generated images."
        : "";
  return {
    title: polish
      ? "Zezwolić na " + job[role] + " przez " + recipient + "?"
      : "Allow " + recipient + " for " + job[role] + "?",
    message: [
      detail[role],
      tool === "antigravity" &&
        role === "describe" &&
        (polish
          ? "Ścieżki do tymczasowych kopii mogą zawierać nazwę Twojego konta na Macu."
          : "Temporary picture paths can include your Mac username."),
      copies,
      polish ? "Zgoda dotyczy też kolejnych filmów." : "This also applies to future films.",
    ]
      .filter(Boolean)
      .join("\n\n"),
    confirmLabel: polish ? "Zezwól" : "Allow",
    cancelLabel: polish ? "Anuluj" : "Cancel",
  };
}
export async function showNativeConfirm(
  win: BrowserWindow,
  options: ConfirmOptions,
  defaultCancel = false,
): Promise<boolean> {
  const { response } = await dialog.showMessageBox(win, {
    type: options.destructive ? "warning" : "question",
    message: options.title,
    detail: options.message,
    buttons: [options.confirmLabel, options.cancelLabel],
    defaultId: defaultCancel || options.destructive ? 1 : 0,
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
