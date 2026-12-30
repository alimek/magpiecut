import { libraryPl } from "./library.ts";
import { pluralPl } from "../rules/edit-rules.ts";
import type { Messages } from "./types.ts";

import { historyDates } from "./history.ts";

const dateTime = new Intl.DateTimeFormat("pl", { dateStyle: "medium", timeStyle: "short" });
const joinPl = new Intl.ListFormat("pl");
const regionsPl = new Intl.DisplayNames("pl", { type: "region" });

import { plFilm } from "./film.ts";
export const pl: Messages = {
  film: plFilm,
  app: {
    name: "MagpieCut",
    savedLocally: "Zapisano na tym Macu",
    navAriaLabel: "Etapy pracy nad filmem",
    settingsLabel: "Ustawienia",
    versionLabel: (version) => `Wersja ${version}`,
    nav: {
      library: "Biblioteka",
      film: "Film",
      export: "Eksport",
    },
    bridgeUnavailableTitle: "Proces aplikacji nie jest połączony",
    bridgeUnavailableDescription:
      "Uruchom MagpieCut jako aplikację desktopową, aby czytać materiały, uruchamiać narzędzia AI i eksportować.",
  },
  common: {
    dateTime: (iso) => dateTime.format(new Date(iso)),
    cancel: "Anuluj",
    close: "Zamknij",
    retry: "Spróbuj ponownie",
    done: "Gotowe",
    copy: "Kopiuj",
    copied: "Skopiowano",
    save: "Zapisz",
    openSettings: "Otwórz ustawienia",
    dismiss: "Zamknij powiadomienie",
    notifications: "Powiadomienia",
    working: "Praca w toku…",
    loading: "Ładowanie…",
    busyReason: (stageLabel) => `Poczekaj na zakończenie „${stageLabel}” lub anuluj.`,
    cancelled: "Przerwano zadanie.",
    off: "Wył.",
    local: "Na tym Macu",
    cloudOnly: "W iCloud",
    photos: "Zdjęcia",
    disk: "Dysk",
    livePhoto: "Live",
    photo: "Zdjęcie",
  },
  contextMenu: {
    openFilm: "Otwórz film",
    newFilm: "Nowy film",
    inspectClip: "Pokaż szczegóły",
    describeClip: "Opisz to ujęcie",
    removeFromFilm: "Usuń z filmu",
    jumpToClip: "Przejdź do ujęcia",
    trimShorter: "Skróć o 1 s",
    trimLonger: "Wydłuż o 1 s",
    removeClip: "Usuń ujęcie z montażu",
    confirmRemoveTitle: "Usunąć ujęcie z montażu?",
    confirmRemoveMessage: (label) =>
      `Ujęcie „${label}” zostanie usunięte w nowej wersji montażu. Oryginalny plik zostaje bez zmian.`,
    confirmRemoveAction: "Usuń ujęcie",
  },
  cloudDescribe: {
    title: (count) =>
      `${count} ${pluralPl(count, "plik jest", "pliki są", "plików jest")} tylko w iCloud`,
    description: (count, localCount) =>
      `${count} ${pluralPl(count, "wybrany plik wymaga", "wybrane pliki wymagają", "wybranych plików wymaga")} pobrania z iCloud przed opisaniem.${localCount > 0 ? ` ${localCount} ${pluralPl(localCount, "plik jest", "pliki są", "plików jest")} już na tym Macu.` : ""} Nic nie pobieramy bez Twojej decyzji.`,
    downloadAndDescribe: "Pobierz i opisz wszystkie",
    skipCloud: "Tylko pliki z tego Maca",
  },
  updates: {
    check: "Sprawdź uaktualnienia",
    checking: "Sprawdzam dostępność uaktualnień…",
    deferred: "Sprawdzę uaktualnienia po zakończeniu bieżącego zadania.",
    current: "Masz najnowszą wersję.",
    downloadingTitle: (version) => `Pobieranie MagpieCut ${version}`,
    readyTitle: (version) => `MagpieCut ${version} jest gotowy`,
    whatsNew: "Co nowego",
    restartAndInstall: "Uruchom ponownie i zainstaluj",
    later: "Później",
    installingTitle: "Instalowanie uaktualnienia…",
    failedTitle: "Nie udało się uaktualnić",
    busyNote: "Restart będzie możliwy po zakończeniu bieżącego zadania.",
    reasons: {
      Offline: "Sprawdź połączenie z internetem i spróbuj ponownie.",
      ReadOnly: "Przenieś MagpieCut do folderu Aplikacje i uruchom go stamtąd.",
      DamagedDownload: "Nie udało się zweryfikować pobranego pliku. Pobierz go ponownie.",
      NoRelease: "Nie ma jeszcze opublikowanej wersji. Spróbuj później.",
      Unavailable: "Nie udało się sprawdzić ani zainstalować uaktualnienia. Spróbuj później.",
    },
  },
  tools: {
    names: {
      own: "Twój model",
      claude: "Claude",
      codex: "Codex",
      antigravity: "Antigravity",
    },
    fullNames: {
      own: "Twój model",
      claude: "Claude Code",
      codex: "Codex",
      antigravity: "Antigravity",
    },
    guideDescriptions: {
      own: "Twój model",
      claude: "Opisuje materiały i układa montaż",
      codex: "Opisuje materiały, układa montaż i generuje obrazy",
      antigravity: "Opisuje materiały, układa montaż i generuje obrazy",
    },
    checking: "Sprawdzanie…",
    noneInstalledTitle: "Nie znaleziono narzędzia AI na tym Macu",
    noneInstalledDescription:
      "Zainstaluj jedno z tych narzędzi i zaloguj się, aby MagpieCut mógł opisywać materiały i układać montaż.",
    guideFooterNote: "Po instalacji wróć do okna MagpieCut. Narzędzia wykryją się same.",
    installGuide: "Instrukcja instalacji",
    blockReasons: {
      turnedOff: (role) =>
        role === "describe"
          ? "Opisywanie jest wyłączone w Ustawieniach."
          : "Planowanie jest wyłączone w Ustawieniach.",
      roleUnsupported: (role) =>
        role === "describe"
          ? "Zainstalowane narzędzia AI nie potrafią opisywać materiałów."
          : "Zainstalowane narzędzia AI nie potrafią układać montażu.",
      missingAll: (role) =>
        role === "describe"
          ? "Zainstaluj narzędzie AI, aby opisywać materiały."
          : "Zainstaluj narzędzie AI, aby ułożyć montaż.",
      missingChoice: (_role, toolName) =>
        toolName
          ? `Narzędzie ${toolName} nie jest zainstalowane. Wybierz inne w Ustawieniach.`
          : "Wybrane narzędzie AI nie jest zainstalowane.",
      incompatible: (_role, toolName) =>
        toolName
          ? `Narzędzie ${toolName} wymaga aktualizacji.`
          : "Wybrane narzędzie AI wymaga aktualizacji.",
      signedOut: (_role, toolName) =>
        toolName ? `Narzędzie ${toolName} jest wylogowane.` : "Narzędzie AI jest wylogowane.",
      limitReached: (_role, toolName) =>
        toolName ? `Narzędzie ${toolName} wyczerpało limit.` : "Narzędzie AI wyczerpało limit.",
      perUse: (_role, toolName) =>
        toolName
          ? `Narzędzie ${toolName} jest płatne za użycie, więc tryb automatyczny je pomija.`
          : "Płatne za użycie, więc tryb automatyczny je pomija.",
      checkAccount: (_role, toolName) =>
        toolName
          ? `Sprawdź konto ${toolName} w Ustawieniach.`
          : "Sprawdź konto narzędzia AI w Ustawieniach.",
      failed: (_role, toolName) =>
        toolName
          ? `Narzędzie ${toolName} przerwało ostatnią pracę.`
          : "Narzędzie AI przerwało ostatnią pracę.",
    },
    toolLine: {
      checking: "Sprawdzanie zainstalowanych narzędzi AI…",
      describe: (count, renew, quality, toolName) => {
        const pictures =
          quality === "high"
            ? "jako większe obrazy z informacjami o ujęciach"
            : "jako małe obrazy z informacjami o ujęciach";
        const newCount = Math.max(0, count - renew);
        if (renew === 0) {
          return `${count} ${pluralPl(count, "nowy plik", "nowe pliki", "nowych plików")}, ${pictures}, do ${toolName}.`;
        }
        if (newCount === 0) {
          return `${renew} ${pluralPl(renew, "plik", "pliki", "plików")} ponownie, ${pictures}, do ${toolName}.`;
        }
        return `${count} ${pluralPl(count, "plik", "pliki", "plików")} (${renew} ponownie), ${pictures}, do ${toolName}.`;
      },
      cost: {
        subscription: "Z Twojej subskrypcji.",
        free: "Darmowe na tym Macu.",
        perUse: "Płatne za użycie.",
      },
    },
  },
  settings: {
    title: "Ustawienia",
    description: "Wybierz, kto zajmie się każdym zadaniem.",
    languageLabel: "Język",
    languageEn: "English",
    languagePl: "Polski",
    toolsHeading: "Modele",
    describeRole: "Oglądanie i opisywanie biblioteki",
    planRole: "Tworzenie i montaż filmów",
    picturesRole: "Tworzenie obrazów",
    speechRole: "Czytanie tekstu lektora",
    tool: "Narzędzie",
    thinking: "Myślenie",
    levels: {
      low: "Niskie",
      medium: "Średnie",
      high: "Wysokie",
      xhigh: "Bardzo wysokie",
      max: "Maksymalne",
    },
    automaticOption: "Automatycznie",
    offOption: "Wył.",
    chosenAutomatic: (toolName) => `Automatycznie · ${toolName}`,
    chosenUnavailable: "Niedostępne",
    noCompatibleModel: "Przetestuj zgodny model poniżej",
    hints: {
      describe: "Przy wielu plikach najlepiej sprawdzi się szybki model",
      plan: "Model, z którym rozmawiasz",
      pictures: "Tylko na Twoją prośbę",
      speech: "Na tym Macu",
    },
    music: {
      hint: "ChatGPT z funkcją Sound w Codexie nie wymaga klucza. Za utwór z Google Lyria płacisz Google 0,10 $.",
      key: "Klucz API Google",
      billing: "W projekcie Google powiązanym z kluczem trzeba włączyć płatności.",
      saved: "Klucz zapisany. Przy tworzeniu muzyki Google nie dostaje Twoich nagrań.",
      unchecked: "Klucz zapisany. Nie udało się go sprawdzić w Google.",
      get: "Pobierz klucz",
      save: "Zapisz klucz",
      remove: "Usuń klucz",
    },
    server: {
      title: "Własny model",
      hint: "Serwer z API zgodnym z OpenAI lub Anthropic, także na tym Macu",
      api: "API serwera",
      address: "Adres",
      model: "Model",
      modelHint: "Wpisz nazwę lub przetestuj serwer",
      pick: "Wybierz model z serwera",
      key: "Klucz, jeśli serwer go wymaga",
      optional: "Opcjonalnie",
      kept: "W pęku kluczy macOS",
      remove: "Usuń",
      removing: "Test usunie klucz",
      keep: "Zachowaj",
      context: "Rozmiar kontekstu (tokeny)",
      contextHint:
        "Ustaw taki sam rozmiar kontekstu jak na serwerze. Lokalny serwer bez ostrzeżenia pomija to, co się nie mieści.",
      test: "Testuj",
      again: "Testuj ponownie",
      loading: "Wczytuję ustawienia…",
      saving: "Zapisuję ustawienia…",
      listing: "Pobieram listę modeli…",
      checking: "Sprawdzam obsługę obrazów i osi czasu. Wczytanie modelu może potrwać kilka minut.",
      both: "Połączono. Model widzi obrazy i potrafi używać osi czasu.",
      describe: "Połączono. Model może opisywać bibliotekę, ale nie może montować filmów.",
      edit: "Połączono. Model może montować filmy na podstawie opisów, ale nie widzi obrazów.",
      neither: "Model nie widzi obrazów ani nie obsługuje osi czasu. Wybierz inny model.",
      local: "Ten model działa na tym Macu.",
      errors: {
        https: "Dla serwera poza siecią lokalną użyj HTTPS.",
        name: "Wpisz nazwę modelu używaną przez serwer i ponów test.",
        cancelled: "Test anulowany.",
        StorageFailed: "Sprawdź dostęp do pęku kluczy macOS i ponownie zapisz ustawienia serwera.",
        InvalidRequest:
          "Sprawdź, czy klucz zawiera spacje lub nieobsługiwane znaki, i spróbuj ponownie.",
        ConsentRequired: "Test anulowany. Ustawienia serwera pozostały bez zmian.",
        ToolFailed: "Sprawdź API i nazwę modelu, a potem ponów test.",
      },
    },
    optionDisabledReason: {
      missing: "niezainstalowane",
      incompatible: "wymaga aktualizacji",
      signedOut: "wylogowane",
      limitReached: "limit wyczerpany",
      perUse: "płatne za użycie",
      checkAccount: "sprawdź konto",
      noVoices: "brak głosów",
      failed: "błąd",
    },
    jobProblems: {
      missingAll: (role) =>
        role === "pictures"
          ? "Brak narzędzia do obrazów. Zainstaluj Codex lub Antigravity albo wyłącz generowanie obrazów."
          : role === "speech"
            ? "Pomocnik głosów macOS jest niedostępny na tym Macu."
            : "Brak zainstalowanego narzędzia AI. Zainstaluj Claude Code, Codex lub Antigravity.",
      missingChoice: (toolName, hasAlternative) =>
        hasAlternative
          ? `Narzędzie ${toolName} nie jest zainstalowane. Zainstaluj je lub wybierz inne.`
          : `Narzędzie ${toolName} nie jest zainstalowane. Zainstaluj je, aby używać tego zadania.`,
      incompatible: (toolName, hasAlternative) =>
        hasAlternative
          ? `Narzędzie ${toolName} wymaga aktualizacji. Zaktualizuj je lub wybierz inne.`
          : `Narzędzie ${toolName} wymaga aktualizacji, aby współpracować z MagpieCut.`,
      signedOut: (toolName, command, hasAlternative) =>
        hasAlternative
          ? `Narzędzie ${toolName} jest wylogowane. Zaloguj się przez „${command}” lub wybierz inne.`
          : `Narzędzie ${toolName} jest wylogowane. Zaloguj się przez „${command}” i wróć do MagpieCut.`,
      limitReached: (toolName, hasAlternative) =>
        hasAlternative
          ? `Narzędzie ${toolName} wyczerpało limit. Poczekaj na odnowienie lub wybierz inne.`
          : `Narzędzie ${toolName} wyczerpało limit. Poczekaj na jego odnowienie.`,
      perUse: (toolName, hasAlternative) =>
        hasAlternative
          ? `Narzędzie ${toolName} jest rozliczane za użycie, więc tryb automatyczny je pomija. Zaloguj się na subskrypcję lub wybierz inne.`
          : `Narzędzie ${toolName} jest rozliczane za użycie, więc tryb automatyczny go nie wybierze. Zaloguj się na subskrypcję.`,
      checkAccount: (toolName, command, hasAlternative) =>
        hasAlternative
          ? `Nie udało się sprawdzić konta ${toolName}. Sprawdź „${command}” lub wybierz inne narzędzie.`
          : `Nie udało się sprawdzić konta ${toolName}. Sprawdź logowanie w „${command}” i wróć do MagpieCut.`,
      noVoices:
        "Brak zainstalowanych głosów macOS. Pobierz głos w Ustawienia systemowe → Dostępność → Czytana zawartość.",
      failed: (toolName, hasAlternative) =>
        hasAlternative
          ? `Narzędzie ${toolName} zakończyło ostatnie zadanie błędem. Spróbuj ponownie lub wybierz inne.`
          : `Narzędzie ${toolName} zakończyło ostatnie zadanie błędem. Spróbuj ponownie później.`,
    },
    installGuideAction: "Instrukcja",
    voiceGuideAction: "Instrukcja głosów",
  },
  closeNarration: {
    title: "Zamknąć i stracić zmiany lektora?",
    message: "Część słów lub nagranie lektora nie są jeszcze w filmie.",
    confirmLabel: "Zamknij mimo to",
    cancelLabel: "Nie zamykaj",
  },
  closeUnsaved: {
    title: "Zamknąć bez zapisania?",
    message: "Ostatnich zmian w tym filmie nie udało się zapisać.",
    confirmLabel: "Zamknij mimo to",
    cancelLabel: "Nie zamykaj",
  },
  newFilm: {
    sidebarHeading: "Twoje filmy",
    newFilmButton: "Nowy film",
    noCutYet: "Nowy, bez montażu",
    emptyLibraryTitle: "Nie masz jeszcze filmów",
    damagedProjectsTitle: (count) =>
      `Nie udało się odczytać ${count} ${pluralPl(count, "pliku projektu", "plików projektu", "plików projektu")}`,
    damagedProjectsDescription:
      "Uszkodzone pliki zostały nietknięte na dysku. Przywróć je z kopii zapasowej, jeśli są potrzebne.",
    describeCta: (count) => `Opisz ${count} ${pluralPl(count, "plik", "pliki", "plików")}`,
  },
  library: libraryPl,
  pickPhotos: {
    searchPlaceholder: "Szukaj albumu lub daty",
    searchAriaLabel: "Szukaj albumów",
    otherAlbums: "Pozostałe albumy",
    albumSelectedSummary: (selected, total) => `${selected} z ${total} wybranych`,
    loadingAlbum: "Ładowanie albumu…",
    openAlbumHint: "Kliknij album po lewej, aby przejrzeć jego zawartość.",
    deselectAlbum: "Odznacz album",
    selectAlbum: "Zaznacz album",
    filters: {
      all: "Wszystkie",
      videos: "Wideo",
      livePhotos: "Live Photos",
      photos: "Zdjęcia",
    },
    qualityQuick: "Szybko",
    emptyTitle: "Brak pasujących plików",
    accessNeededTitle: "Przyznaj dostęp do Zdjęć",
    allowPhotos: "Włącz dostęp do Zdjęć",
    accessDeniedTitle: "Brak dostępu do Zdjęć",
    accessDeniedDescription:
      "Dostęp do Zdjęć jest wyłączony w Ustawieniach systemowych. Włącz go i wróć do MagpieCut albo dodaj pliki z dysku.",
    openSystemSettings: "Otwórz Ustawienia systemowe",
    addFromDisk: "Dodaj z dysku",
    limitedNoticeTitle: "Ograniczony dostęp do Zdjęć",
    limitedNoticeDescription:
      "Widać tu tylko wybrane elementy. Otwórz Ustawienia systemowe, aby dodać więcej.",
  },
  footage: {
    searchAriaLabel: "Szukaj w opisach materiałów",
    filters: {
      all: "Wszystkie",
      videos: "Wideo",
      photos: "Zdjęcia",
      skipped: "Odrzucone",
    },
    describedProgress: (done, total) => `Opisano ${done} z ${total}`,
    inspectorAriaLabel: "Szczegóły ujęcia",
    momentKind: { scene: "Scena", event: "Wydarzenie", speech: "Mowa", sound: "Dźwięk" },
    momentQuality: {
      strong: "Mocny",
      good: "Dobry",
      skip: "Pomiń",
    },
    paused: {
      stoppedHereBadge: "Tu przerwano",
      costSubscription: "W ramach subskrypcji",
      costSubscriptionQuota: "Korzysta z limitu konta",
      costPerUse: "Płatne za użycie, nigdy automatycznie",
      costFree: "Darmowe na tym Macu",
      copies: {
        local: "Zostaje na tym Macu",
        images: "Zachowuje kopie obrazów",
        conversationsAndImages: "Zachowuje rozmowy i obrazy",
        noSession: "Nie zachowuje tej sesji",
        provider: "Według warunków dostawcy",
      },
      reasons: {
        missing: "Niezainstalowane",
        incompatible: "Wymaga aktualizacji",
        signedOut: "Wylogowane",
        limitReached: "Limit wyczerpany",
        checkAccount: "Nie udało się sprawdzić konta",
        unverified: "Niezweryfikowane do tego zadania",
        noVoices: "Brak głosów systemowych",
        failed: "Zakończyło się błędem",
        perUse: "Płatne za użycie, więc tryb automatyczny je pomija",
      },
      continueWith: (toolName) => `Kontynuuj z ${toolName}`,
      tryAgainWith: (toolName) => `Spróbuj ponownie z ${toolName}`,
      noReadyToolsNote:
        "Żadne narzędzie nie jest teraz gotowe. Zaloguj się, poczekaj na odnowienie limitu albo zainstaluj narzędzie i wróć do MagpieCut.",
    },
  },
  history: {
    ...historyDates("pl"),
    from: (n) => ", z wersji " + n,
    title: "Wersje",
    search: "Szukaj wersji",
    empty: "Brak pasujących wersji",
    pictures: "Tworzenie ilustracji",
    skipped: "Film jest gotowy, ale bez jednej z ilustracji",
    another: "Wybierz inne narzędzie",
    pictureTitle: "Które narzędzie ma stworzyć ilustrację?",
    safe: "Żadne inne narzędzie nie dostało danych.",
    later: "Nie teraz",
  },
  edit: {
    tabs: {
      script: "Scenariusz",
      footage: "Materiały",
      audio: "Dźwięk",
    },
    previewMeta: (height, fps) => `Podgląd ${height}p, ${fps} kl./s`,
    prevScene: "Poprzednia scena",
    nextScene: "Następna scena",
    play: "Odtwórz",
    pause: "Wstrzymaj",
    mute: "Wycisz podgląd",
    unmute: "Włącz dźwięk podglądu",
    lostTitle: (count) =>
      `Nie można znaleźć ${count} ${pluralPl(count, "pliku", "plików", "plików")}`,
    lostDescription: (names) =>
      `${names} Ujęcia z przeniesionych, usuniętych lub zmienionych plików są puste. Przywróć pliki albo napisz, co zmienić, a AI użyje innych materiałów.`,
    cloudMissingTitle: (count) =>
      `${count} ${pluralPl(count, "ujęcie jest", "ujęcia są", "ujęć jest")} jeszcze w iCloud`,
    cloudMissingDescription:
      "Dla ujęć z iCloud pokazujemy klatki podglądowe. Pobierz oryginały, aby płynnie odtwarzać wideo.",
    downloadOriginals: "Pobierz oryginały",
    downloadingOriginals: "Pobieranie…",
    voiceWarningTitle: "Kwestia lektora nie mieści się przed końcem filmu",
    voiceWarningDescription: (seconds) =>
      `Zdanie wystaje o ${seconds} s i urwie się w połowie. Skróć tekst albo wydłuż ostatnie ujęcie.`,
    shortenLine: "Skróć tekst",
    extendLastShot: "Wydłuż ostatnie ujęcie",
    versionLabel: (version) => `Wersja ${version}`,
    versionScenesAndShots: (scenes, shots) =>
      `${scenes} ${pluralPl(scenes, "scena", "sceny", "scen")}, ${shots} ${pluralPl(shots, "ujęcie", "ujęcia", "ujęć")}`,
    revertToVersion: (version) => `Cofnij do wersji ${version}`,
    promptAriaLabel: "Wiadomość o filmie",
    sendLabel: "Wyślij wiadomość",
    thinkingLabel: "Pracuję nad odpowiedzią…",
    recordScriptLaneInvite: "Tekst lektora gotowy — kliknij, aby wybrać głos i nagrać",
    musicLaneInvite: "Opis muzyki gotowy — kliknij, aby stworzyć muzykę",
    tracks: {
      captions: "Napisy",
      video: "Obraz",
      graphics: "Grafika",
      voiceover: "Lektor",
      music: "Muzyka",
    },
    timelineAriaLabel: "Oś czasu filmu",
    manualChanges: {
      Insert: "Wstaw ujęcie",
      SetSpeed: "Zmień prędkość",
      SetSound: "Zmień dźwięk",
      SetColour: "Zmień kolor",
      SetMovement: "Zmień ruch",
      SetTransition: "Zmień przejście",
      SetFilmFades: "Zmień zanikanie",
      SetMusicLevel: "Zmień głośność muzyki",
      ResizeScene: "Zmień długość sceny",
      pictures: "Dodaj ilustrację",
      Move: "Przenieś ujęcie",
      Trim: "Przytnij ujęcie",
      Remove: "Usuń ujęcie",
      Replace: "Zmień ujęcie lub kadr",
      voice: "Zmień lektora",
      music: "Zmień muzykę",
    },
    fitTimeline: "Dopasuj",
    lastShot: "Nie można usunąć ostatniego ujęcia. Film musi mieć co najmniej jedno ujęcie.",
    timeline: {
      instructions:
        "Naciśnij spację lub Enter, przesuń ujęcie strzałkami w lewo i w prawo, a potem zatwierdź spacją lub klawiszem Enter. Escape anuluje. Shift ze strzałką zmienia koniec ujęcia. Backspace usuwa ujęcie.",
      grab: (label, position, total) =>
        `Wybrano ${label} do przeniesienia, pozycja ${position} z ${total}.`,
      position: (label, position, total) => `${label}, pozycja ${position} z ${total}.`,
      moved: (label, position, total) => `Przeniesiono ${label} na pozycję ${position} z ${total}.`,
      canceled: (label) => `Anulowano zmianę ujęcia ${label}.`,
      removed: (label) => `Usunięto ${label}.`,
      trimmed: (label, duration) => `Zmieniono długość ujęcia ${label} na ${duration}.`,
    },
    zoomIn: "Przybliż oś czasu",
    zoomOut: "Oddal oś czasu",
    playheadLabel: "Pozycja głowicy",
    audioPanel: {
      voiceHeading: "Lektor",
      voiceLicenceNotice:
        "Głosów macOS wolno używać wyłącznie w filmach prywatnych, nie do publikacji (licencja Apple).",
      onlyBasicNotice:
        "Zainstalowane są tylko podstawowe głosy. Pobierz lepsze w Ustawienia systemowe → Dostępność → Czytana zawartość.",
      voicePickerLabel: "Głos",
      voiceQuality: {
        premium: "Premium",
        enhanced: "Rozszerzony",
        standard: "Podstawowy",
      },
      linesHeading: "Kwestie",
      rerecordVoice: "Nagraj lektora",
      recordingVoice: "Nagrywanie…",
      noVoiceLines: "Ta wersja nie ma kwestii lektora.",
      musicHeading: "Muzyka",
      currentMusic: "Wybrany utwór",
      noMusicSelected: "Nie wybrano jeszcze pliku muzycznego.",
      pickMusicFile: "Wybierz plik muzyczny",
      description: "Jak ma brzmieć?",
      placeholder: "Ciepłe brzmienie gitary, stopniowo coraz mocniej, 72 BPM",
      create: "Stwórz muzykę",
      making: "Tworzenie muzyki",
      cost: "Google pobiera 0,10 $ za utwór. Dostaje ten opis i długość filmu.",
      cancelNote: "To może potrwać minutę. Google może naliczyć opłatę nawet po anulowaniu.",
      source: "Źródło muzyki",
      soundCost:
        "Codex wysyła do OpenAI ten opis i długość utworu. Tworzenie muzyki zużywa limit Twojego planu ChatGPT.",
      soundCancel: "Nawet po anulowaniu utwór może wliczać się do limitu ChatGPT.",
      soundErrors: {
        MusicQuota:
          "Limit Twojego planu ChatGPT został wyczerpany. Spróbuj ponownie po jego odnowieniu.",
        MusicBlocked: "OpenAI odrzuciło opis. Spróbuj opisać muzykę inaczej.",
        MusicOffline: "Nie udało się połączyć z OpenAI. Sprawdź połączenie z internetem.",
        MusicTimeout:
          "Tworzenie muzyki trwało zbyt długo. Utwór może wliczać się do limitu ChatGPT.",
        MusicUnreadable:
          "Nie udało się odczytać utworu z Sound. Przed kolejną próbą sprawdź limit ChatGPT.",
      },
      noKey:
        "Zaloguj się do Codexa przez ChatGPT w płatnym planie z funkcją Sound lub użyj klucza Google. Google pobiera 0,10 $ za utwór.",
      setup: "Skonfiguruj Google",
      ownVoiceNotice: "Wszystkie kwestie czytasz własnym głosem, więc lektora można publikować.",
      removeMusic: "Usuń muzykę",
      musicTooShort: "Ta muzyka trwa krócej niż 3 sekundy. Wybierz dłuższy plik.",
    },
    voiceLine: {
      lineLabel: (number) => `Kwestia ${number}`,
      fieldLabel: (number, time) => `Kwestia ${number}, od ${time}`,
      changed: "Zmieniona",
      changedOwnVoice: "Zastosowanie usunie Twoje nagranie poprzednich słów.",
      apply: "Zastosuj",
      discardWords: "Odrzuć",
      use: { private: "Tylko filmy prywatne", nonCommercial: "Tylko niekomercyjnie" },
      noRecording: "Brak nagrania",
      yourVoice: "Twój głos",
      anotherVoice: "Inny głos",
      record: "Nagraj",
      recordYourself: "Nagraj własnym głosem",
      recordAgain: "Nagraj ponownie",
      listen: "Posłuchaj",
      more: "Więcej",
      importFile: "Importuj plik…",
      removeRecording: "Usuń nagranie",
      askMicrophone: "macOS zapyta o mikrofon. Nagranie zostaje na tym Macu.",
      continue: "Dalej",
      notNow: "Nie teraz",
      microphoneDenied: "MagpieCut nie może użyć mikrofonu. Włącz go w Ustawieniach systemowych.",
      openSettings: "Otwórz Ustawienia",
      starting: "Czekam na mikrofon…",
      recording: "Nagrywanie",
      stop: "Zatrzymaj",
      discardRecording: "Odrzuć nagranie",
      saving: "Przygotowuję nagranie…",
      busy: "Aplikacja jest zajęta",
      notSaved: "Jeszcze niezapisane",
      rejected: (reason) => {
        switch (reason) {
          case "empty":
          case "nothingSpoken":
            return "Na tym nagraniu nic nie słychać.";
          case "tooLong":
            return "Kwestia może trwać do 5 minut.";
          case "unsupportedType":
            return "Wybierz plik mp3, m4a, wav, aiff lub flac.";
          case "noMicrophone":
            return "Nie znaleziono mikrofonu. Podłącz go i spróbuj ponownie.";
          case "unreadable":
            return "Nie da się odczytać tego pliku.";
          default:
            return "Nie da się użyć tego nagrania.";
        }
      },
      cutOff: (seconds) => `Koniec filmu ucina ${seconds.replace(".", ",")}\u{A0}s`,
      leftOut: "Zaczyna się po końcu filmu",
    },
    voiceDialog: {
      title: "Wybierz głos",
      description: "Kwestie nagrane przez Ciebie zostają bez zmian.",
      useVoice: "Użyj tego głosu",
      region: (code) => regionsPl.of(code) ?? code,
    },
    framing: {
      sectionLabel: (shot) => `Wybrane ujęcie: ${shot}`,
      heading: "Obraz w kadrze",
      fill: "Wypełnij",
      whole: "Pokaż cały obraz",
      pictureFills: "Obraz wypełnia kadr",
      pictureWhole: "Cały obraz w kadrze",
      reason: (reason, mode) => {
        switch (reason) {
          case "chosen":
            return mode === "fill"
              ? "Wybrane dla tego ujęcia. Obraz jest przycięty wokół tematu."
              : "Wybrane dla tego ujęcia. Nic nie jest przycięte.";
          case "readableText":
            return "Wybrane przez MagpieCut, bo na obrazie jest tekst do przeczytania.";
          case "losesTooMuch":
            return "Wybrane przez MagpieCut, bo wypełnienie kadru ucięłoby zbyt dużo obrazu.";
          case "similarShape":
            return "Wybrane przez MagpieCut, bo obraz ma prawie taki kształt jak film.";
        }
      },
      letAppChoose: "Niech MagpieCut wybierze",
    },
  },
  exportDialog: {
    title: (filmName, version) => `Eksport: ${filmName}, wersja ${version}`,
    checkingFiles: "Sprawdzanie plików dla tej wersji…",
    lookupFailedTitle: "Nie udało się sprawdzić plików do eksportu",
    cloudNotice: (count) =>
      `Najpierw pobierzemy z iCloud ${count} ${pluralPl(count, "oryginał", "oryginały", "oryginałów")}.`,
    localNotice: (count) =>
      `Wszystkie ${count} ${pluralPl(count, "użyte ujęcie jest", "użyte ujęcia są", "użytych ujęć jest")} gotowe na tym Macu.`,
    voiceWarningTitle: "Kwestia lektora urwie się przed końcem",
    voiceWarningDescription:
      "Co najmniej jedno zdanie wychodzi poza koniec filmu. Wróć do montażu, aby je skrócić lub wydłużyć ostatnie ujęcie.",
    backToFix: "Wróć do montażu",
    filmTitle: "Gotowy film",
    filmDescription: (quality, contents) => {
      const parts: Array<string> = [];
      if (quality) {
        const { codec, likeFootage, resolution } = quality;
        if (resolution === "2160p") {
          parts.push(likeFootage ? "4K, jak większość Twoich materiałów." : "4K.");
        } else {
          parts.push(
            likeFootage ? "1080p, bo większość Twoich materiałów ma mniej niż 4K." : "1080p.",
          );
        }
        if (codec === "h265") {
          parts.push("Kodek H.265.");
        }
      }
      const extras: Array<string> = [];
      if (contents.hasMusic) {
        extras.push("muzyką");
      }
      if (contents.hasVoice) {
        extras.push("lektorem");
      }
      if (contents.hasTitles) {
        extras.push("napisami");
      }
      if (extras.length > 0) {
        parts.push(`Z ${joinPl.format(extras)}.`);
      }
      return parts.join(" ");
    },
    moreOptions: "Więcej opcji",
    codecNote: "H.264 odtworzysz wszędzie. H.265 daje mniejszy plik.",
    projectTitle: "Projekt do dokończenia w innej aplikacji",
    projectDescription:
      "Oś czasu do DaVinci Resolve lub Final Cut Pro, z kopiami użytych ujęć. Tylko MP4 zawiera korekcję koloru, rozmyte tło, przejścia dźwiękowe i ściszanie pod lektorem. Po imporcie sprawdź przejścia i klatki kluczowe.",
    editorLabel: "Dla",
    saveIn: "Zapis w",
    changeFolder: "Zmień…",
    changeFolderLabel: "Zmień folder na eksporty",
    resolutionLabel: "Rozdzielczość",
    codecLabel: "Kodek",
    includedHeading: "Znajdziesz w projekcie",
    includedItems: (contents) => {
      const items: Array<string> = ["Ujęcia w pełnej jakości"];
      if (contents.hasVoice && contents.hasMusic) {
        items.push("Lektor i muzyka na osobnych ścieżkach");
      } else if (contents.hasVoice) {
        items.push("Lektor na osobnej ścieżce");
      } else if (contents.hasMusic) {
        items.push("Muzyka na osobnej ścieżce");
      }
      if (contents.hasGraphics && contents.hasTitles) {
        items.push("Grafiki i napisy jako warstwy wideo");
      } else if (contents.hasGraphics) {
        items.push("Grafiki jako warstwy wideo");
      } else if (contents.hasTitles) {
        items.push("Napisy jako warstwy wideo");
      }
      return items;
    },
    finishHeading: "Dokończysz tam ręcznie",
    finishItems: ["Korekcja kolorów", "Efekty i przejścia", "Końcowy render"],
    exportButton: "Eksportuj",
    exportAnywayButton: "Eksportuj mimo to",
  },
  filmUse: {
    title: {
      private: "Ten film jest tylko do użytku prywatnego",
      nonCommercial: "Możesz opublikować ten film, ale nie możesz na nim zarabiać",
    },
    reason: ({ allows, everyLine, lines, macOSVoice, pictures }) => {
      const films =
        allows === "private" ? "tylko do filmów prywatnych" : "do filmów niekomercyjnych";
      const one = lines.length === 1;
      const sentences: Array<string> = [];
      if (lines.length > 0) {
        const voice = macOSVoice ? "głosem systemu macOS" : `głosem ${films}`;
        sentences.push(
          everyLine
            ? `Wszystkie kwestie są czytane ${voice}.`
            : one
              ? `Kwestia ${lines.join("")} jest czytana ${voice}.`
              : `Kwestie ${joinPl.format(lines.map(String))} są czytane ${voice}.`,
        );
        if (allows === "private") {
          sentences.push(`Nagraj ${one ? "ją" : "je"} własnym głosem, aby opublikować film.`);
        }
      }
      if (pictures.length > 0) {
        const names = joinPl.format(pictures.map((name) => `„${name}”`));
        sentences.push(
          `${pictures.length === 1 ? "Obraz" : "Obrazy"} ${names} ${pictures.length === 1 ? "jest" : "są"} ${films}.`,
        );
      }
      return sentences.join(" ");
    },
    showLines: (count) => (count === 1 ? "Pokaż kwestię" : "Pokaż kwestie"),
    creditLabel: "Podaj to obok filmu, gdy go opublikujesz",
  },
  exportedDialog: {
    filmReady: "Film jest gotowy",
    projectReady: "Projekt jest gotowy",
    filmAndProjectReady: "Film i projekt są gotowe",
    savedTo: (folder) => `Zapisane w ${folder}`,
    readyFilm: (duration) => `Gotowy film, ${duration}`,
    davinciTimeline: "Oś czasu do DaVinci Resolve",
    finalcutTimeline: "Oś czasu do Final Cut Pro",
    footageRow: "Materiały",
    footageDetail: (count) =>
      `Kopie ${count} ${pluralPl(count, "ujęcia użytego", "ujęć użytych", "ujęć użytych")} w filmie`,
    audioRow: "Dźwięk",
    audioDetail: (contents) =>
      contents.hasVoice && contents.hasMusic
        ? "Lektor i muzyka jako osobne pliki"
        : contents.hasVoice
          ? "Lektor jako osobny plik"
          : "Muzyka jako osobny plik",
    graphicsRow: "Grafiki",
    graphicsDetail: "Obrazy jako osobne pliki",
    howToOpen: {
      davinci: {
        heading: "Jak otworzyć w DaVinci Resolve",
        body: "Wybierz File → Import → Timeline i wskaż plik .fcpxml. Zachowaj cały folder, bo projekt korzysta z plików w środku.",
      },
      finalcut: {
        heading: "Jak otworzyć w Final Cut Pro",
        body: "Wybierz File → Import → XML i wskaż plik .fcpxml. Zachowaj cały folder, bo projekt korzysta z plików w środku.",
      },
    },
    showInFinder: "Pokaż w Finderze",
    backToEdit: "Wróć do montażu",
  },
  jobStages: {
    drawing: "Tworzenie grafiki",
    downloading: "Pobieranie z iCloud",
    recording: "Nagrywanie lektora",
    music: "Przygotowywanie muzyki",
    copying: "Kopiowanie oryginałów",
    browser: "Pobieranie przeglądarki renderującej",
    preparing: "Przygotowywanie plików",
    rendering: "Renderowanie klatek",
    encoding: "Kodowanie wideo",
    muxing: "Łączenie dźwięku i obrazu",
    timeline: "Zapisywanie osi czasu",
  },
  errors: {
    InvalidRequest: "Nieprawidłowe żądanie.",
    InvalidEdit: "Nie udało się zastosować tej zmiany w montażu.",
    MissingHandle:
      "Do tego przejścia brakuje zapasu materiału przy cięciu. Skróć przejście lub przytnij ujęcia.",
    InvalidVideo: "Ta zmiana spowodowałaby nieprawidłową ścieżkę wideo.",
    VoiceMissing: "Wybrany głos systemowy nie jest dostępny na tym Macu.",
    NothingSpoken: "Nagranie lektora nie zawierało mowy.",
    VoiceFileUnusable:
      "Nie udało się użyć tego nagrania. Wybierz plik MP3, M4A, WAV, AIFF lub FLAC do 5 minut.",
    VoiceSourceFailed:
      "Narzędzie z tym głosem przerwało pracę. Spróbuj ponownie lub wybierz inny głos.",
    VoiceLineRejected: "Nie udało się nagrać jednej z kwestii lektora.",
    NoVoiceScript: "Ta wersja nie ma tekstu lektora do nagrania.",
    MusicSignedOut:
      "Aby tworzyć muzykę, zaloguj się do Codexa przez ChatGPT. Klucz API nie wystarczy.",
    SoundMissing:
      "Funkcja Sound jest niedostępna. Zaktualizuj Codexa i sprawdź dostęp do Sound w swoim planie ChatGPT i obszarze roboczym.",
    MusicKeyRefused: "Google odrzuciło klucz. Sprawdź go w Ustawieniach.",
    MusicBilling: "Aby stworzyć muzykę, włącz płatności w projekcie Google powiązanym z kluczem.",
    MusicQuota: "Limit projektu Google został wyczerpany. Sprawdź limit lub spróbuj później.",
    MusicBlocked: "Google odrzuciło opis i nie pobrało opłaty. Spróbuj opisać muzykę inaczej.",
    MusicOffline: "Nie udało się połączyć z Google. Sprawdź połączenie z internetem.",
    MusicTimeout: "Google nie ukończyło utworu w ciągu pięciu minut. Opłata może zostać naliczona.",
    MusicUnreadable: "Nie udało się odczytać muzyki z Google. Przed kolejną próbą sprawdź opłaty.",
    MusicUnusable: "Nie udało się użyć tego pliku muzycznego. Wybierz MP3, M4A, WAV lub AIFF.",
    Busy: "Inne zadanie już trwa. Poczekaj aż się zakończy lub je anuluj.",
    StorageFailed: "Nie udało się zapisać danych projektu na dysku.",
    NewerFile:
      "Ten plik zapisano w nowszej wersji MagpieCut. Uaktualnij aplikację, aby go otworzyć.",
    MediaChanged:
      "Plik się zmienił. Wybierz go ponownie do nowej wersji filmu lub przywróć oryginał.",
    DamagedFile: "Plik projektu lub opisu jest uszkodzony i nie można go odczytać.",
    ProjectMissing: "Nie znaleziono tego filmu.",
    CutMissing: "Nie znaleziono wskazanej wersji montażu.",
    ConsentRequired: "Najpierw zezwól temu narzędziu na wykonanie tego zadania.",
    ToolMissing: "Brak skonfigurowanego narzędzia AI dla tego kroku.",
    ToolFailed:
      "Narzędzie AI zakończyło pracę błędem. Spróbuj ponownie albo zmień narzędzie w Ustawieniach.",
    ServerUnavailable: "Nie można połączyć się z serwerem. Uruchom go i sprawdź adres oraz port.",
    WrongAddress: "Sprawdź adres i ścieżkę API, a potem ponów test.",
    KeyRefused: "Serwer odrzucił klucz. Podaj poprawny klucz i ponów test.",
    ModelNotFound: "Nie znaleziono modelu. Sprawdź nazwę i API lub wybierz model z listy.",
    ToolTimedOut: "Narzędzie AI nie odpowiedziało na czas. Spróbuj ponownie.",
    FootageNotDescribed: "Najpierw opisz materiały, zanim ułożysz montaż.",
    NoPhotosAccess: "Dostęp do Zdjęć jest wyłączony.",
    MediaGone: "Jeden z wybranych plików nie jest już dostępny.",
    NotOnThisMac: "To ujęcie jest jeszcze w iCloud i trzeba je najpierw pobrać.",
    DownloadFailed: "Nie udało się pobrać oryginału z iCloud.",
    MediaUnreadable: "Nie udało się odczytać jednego z plików multimedialnych.",
    WriteFailed: "Nie udało się zapisać plików wyjściowych. Sprawdź wolne miejsce na dysku.",
    HelperFailed: "Część aplikacji, która czyta Zdjęcia, zakończyła pracę błędem.",
    HelperMissing: "W tej wersji aplikacji brakuje części, która czyta Zdjęcia.",
    ExportFolderGone:
      "Nie ma folderu na eksporty albo jego dysk jest odłączony. Podłącz dysk lub wybierz inny folder.",
    ExportFolderReadOnly:
      "MagpieCut nie może zapisywać w tym folderze. Zmień jego uprawnienia lub wybierz inny.",
    BrowserFailed:
      "Nie udało się przygotować przeglądarki do renderu. Sprawdź połączenie z internetem.",
    RenderFailed: "Renderowanie pliku MP4 nie powiodło się.",
    TimelineFailed: "Nie udało się zapisać pliku osi czasu.",
    Unexpected: "Wystąpił nieoczekiwany błąd.",
  },
  unreadableFiles: {
    title: (filenames) => {
      const names = filenames.slice(0, 3).map((name) => `„${name}”`);
      const rest = filenames.length - names.length;
      const list = joinPl.format(rest > 0 ? [...names, `jeszcze ${rest}`] : names);
      return filenames.length === 1
        ? `Plik ${list} jest uszkodzony lub niepełny.`
        : `Pliki ${list} są uszkodzone lub niepełne.`;
    },
    description: (count) =>
      count === 1
        ? "Usuń lub wymień ujęcia z tego pliku i spróbuj ponownie. Gdy będziesz mieć pełną kopię, możesz go wybrać jeszcze raz."
        : "Usuń lub wymień ujęcia z tych plików i spróbuj ponownie. Gdy będziesz mieć pełne kopie, możesz je wybrać jeszcze raz.",
  },
};
