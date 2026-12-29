import { pluralPl } from "../rules/edit-rules.ts";
import type { Messages } from "./types.ts";

const dateTime = new Intl.DateTimeFormat("pl", { dateStyle: "medium", timeStyle: "short" });

export const pl: Messages = {
  app: {
    name: "MagpieCut",
    savedLocally: "Zapisano na tym Macu",
    navAriaLabel: "Etapy pracy nad filmem",
    settingsLabel: "Ustawienia",
    versionLabel: (version) => `Wersja ${version}`,
    nav: {
      film: "Film",
      footage: "Materiały",
      edit: "Montaż",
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
    photos: "Photos",
    disk: "Dysk",
    livePhoto: "Live",
    photo: "Zdjęcie",
  },
  contextMenu: {
    openFilm: "Otwórz film",
    newFilm: "Nowy film",
    inspectClip: "Pokaż szczegóły",
    describeClip: "Opisz to ujęcie",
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
    downloadAndDescribe: (count) => `Pobierz i opisz (${count} w iCloud)`,
    skipCloud: (localCount) => `Pomiń iCloud, opisz ${localCount} z tego Maca`,
  },
  tools: {
    names: {
      claude: "Claude",
      codex: "Codex",
      antigravity: "Antigravity",
    },
    roles: {
      scriptAndEdit: "Scenariusz i montaż",
      describe: "Opisy ujęć",
      pictures: "Obrazy",
      voiceOver: "Lektor",
      music: "Muzyka",
    },
    macosVoice: "Głosy macOS",
    musicFile: "Plik audio",
    checking: "Sprawdzanie…",
    noneInstalledTitle: "Brak zainstalowanego narzędzia AI",
    noneInstalledDescription:
      "Zainstaluj Claude Code, Codex albo Antigravity, aby MagpieCut mógł opisywać materiały i układać montaż.",
    oneToolNote: (toolName) =>
      `${toolName} jest jedynym zainstalowanym narzędziem i obsługuje wszystkie kroki AI.`,
  },
  consent: {
    title: "Zanim MagpieCut użyje narzędzi AI",
    description: "Sprawdź, jakie dane trafią do każdego z narzędzi.",
    whoGetsWhatHeading: "Kto co dostaje",
    dataSentBullet:
      "Wybrane pomniejszone klatki oraz opisy ujęć są wysyłane do firmy stojącej za wybranym narzędziem.",
    copiesNoticeBullet:
      "Codex i Antigravity zachowują kopie wygenerowanych obrazów we własnych folderach, a Antigravity zapisuje rozmowy.",
    originalsUntouchedBullet:
      "Pełne oryginały zostają w Apple Photos lub na dysku do czasu montażu albo eksportu.",
    confirm: "Kontynuuj",
    changeTools: "Zmień narzędzia",
  },
  settings: {
    title: "Ustawienia",
    description: "Wybierz narzędzia AI dla poszczególnych etapów oraz język aplikacji.",
    languageLabel: "Język",
    languageEn: "English",
    languagePl: "Polski",
    toolsHeading: "Narzędzia AI",
    describeRole: "Opisywanie materiałów",
    planRole: "Scenariusz i poprawki montażu",
    picturesRole: "Generowanie obrazów",
    noToolsInstalled: "Nie znaleziono obsługiwanych narzędzi AI na tym Macu.",
  },
  closeUnsaved: {
    title: "Zamknąć bez zapisania?",
    message: "Ostatnich zmian w tym filmie nie udało się zapisać.",
    confirmLabel: "Zamknij mimo to",
    cancelLabel: "Nie zamykaj",
  },
  newFilm: {
    shapeLocked: "Ustalony przez pierwszy montaż",
    sidebarHeading: "Twoje filmy",
    newFilmButton: "Nowy film",
    noCutYet: "Nowy, bez montażu",
    emptyLibraryTitle: "Nie masz jeszcze filmów",
    emptyLibraryDescription: "Opisz pomysł i wybierz materiały z Photos albo z dysku.",
    damagedProjectsTitle: (count) =>
      `Nie udało się odczytać ${count} ${pluralPl(count, "pliku projektu", "plików projektu", "plików projektu")}`,
    damagedProjectsDescription:
      "Uszkodzone pliki zostały nietknięte na dysku. Przywróć je z kopii zapasowej, jeśli są potrzebne.",
    saveFailedTitle: "Nie udało się zapisać zmian",
    saveFailedDescription:
      "Tytuł i opis są nadal tutaj. Spróbuj zapisać ponownie, zanim przejdziesz do innego filmu.",
    heading: "Jaki film robimy?",
    titlePlaceholder: "Tytuł filmu",
    titleLabel: "Tytuł filmu",
    promptPlaceholder: "Opisz historię, nastrój i tempo, jakie ma mieć ten film.",
    promptHint: "Możesz też wkleić gotowy tekst lektora.",
    promptAriaLabel: "Opis filmu",
    photosRowTitle: (count) =>
      `Photos: ${count} ${pluralPl(count, "wybrany plik", "wybrane pliki", "wybranych plików")}`,
    photosRowNone: "Photos: nie wybrano plików",
    photosRowSubtitle: "Miniatury są lokalne; w Photos nic nie zmieniamy",
    changeSelection: "Zmień wybór",
    chooseFromPhotos: "Wybierz z Photos",
    diskRowTitle: (count) => `Dysk: ${count} ${pluralPl(count, "plik", "pliki", "plików")}`,
    diskRowNone: "Dysk: nie dodano plików",
    diskRowSubtitle: "Oryginały zostają na miejscu do czasu skopiowania do filmu",
    addFromDisk: "Dodaj z dysku",
    lengthLabel: "Długość",
    lengthOptions: {
      auto: "Auto",
      s30: "30 s",
      s60: "60 s",
      s90: "90 s",
      m3: "3 min",
    },
    aspectLabel: "Format",
    paceLabel: "Styl montażu",
    paceOptions: {
      calm: "Spokojny",
      dynamic: "Dynamiczny",
      onBeat: "Pod rytm",
    },
    voiceLabel: "Lektor",
    voiceOptions: {
      en: "Po angielsku",
      pl: "Po polsku",
      none: "Bez lektora",
    },
    describeSummary: (toDescribe, reused) =>
      `Do opisania ${pluralPl(toDescribe, "jest", "są", "jest")} ${toDescribe} ${pluralPl(toDescribe, "nowy plik", "nowe pliki", "nowych plików")}${reused > 0 ? `, ${reused} mamy z innych filmów` : ""}. Do AI trafiają tylko pomniejszone klatki, a w Photos nic nie zmieniamy.`,
    allDescribedSummary: (count) =>
      `Wszystkie ${count} ${pluralPl(count, "wybrany plik jest opisany", "wybrane pliki są opisane", "wybranych plików jest opisanych")}. Możesz przejrzeć materiały lub ułożyć film.`,
    noFootageSummary: "Wybierz materiały z Photos lub dodaj pliki z dysku, aby zacząć.",
    describeCta: (count) => `Opisz ${count} ${pluralPl(count, "plik", "pliki", "plików")}`,
    openFootageCta: "Przejrzyj materiały",
    buildFilmCta: "Ułóż film",
    photosDeniedTitle: "Brak dostępu do Apple Photos",
    photosDeniedDescription:
      "Włącz dostęp w Ustawieniach systemowych albo dodaj pliki bezpośrednio z dysku.",
    photosLimitedTitle: "Ograniczony dostęp do Photos",
    photosLimitedDescription:
      "MagpieCut widzi tylko wybrane elementy. Możesz rozszerzyć wybór albo dodać pliki z dysku.",
    grantPhotosAccess: "Przyznaj dostęp do Photos",
    unusableFilesToast: (count) =>
      `Pominięto ${count} ${pluralPl(count, "plik", "pliki", "plików")} w nieobsługiwanym formacie.`,
  },
  pickPhotos: {
    title: "Co z Photos trafi do filmu?",
    searchPlaceholder: "Szukaj albumu lub daty",
    searchAriaLabel: "Szukaj albumów",
    inThisFilm: "W tym filmie",
    otherAlbums: "Pozostałe albumy",
    albumCount: (selected, total) => `${selected} z ${total}`,
    albumSelectedSummary: (selected, total) => `${selected} z ${total} wybranych`,
    loadingAlbum: "Ładowanie albumu…",
    openAlbumHint: "Kliknij album po lewej, aby przejrzeć jego zawartość.",
    deselectAlbum: "Odznacz album",
    selectAlbum: "Zaznacz album",
    describedBadge: "Opisane",
    filters: {
      all: "Wszystkie",
      videos: "Filmy",
      livePhotos: "Live Photos",
      photos: "Zdjęcia",
      undescribed: "Jeszcze nieopisane",
    },
    footerSelected: (selected, toDescribe) => `${selected} wybranych, ${toDescribe} do opisania`,
    footerDetails: (alreadyDescribed, cloudOnly) =>
      `${alreadyDescribed} opisanych. ${cloudOnly} z wczytanych jest tylko w iCloud.`,
    qualityLabel: "Jakość do opisu",
    qualityAuto: "Automatyczna",
    qualityHigh: "Wysoka",
    qualityHint: "Lepszą wersję pobieramy tylko, gdy AI nie jest pewne opisu.",
    useSelected: (count) => `Użyj ${count} wybranych`,
    emptyTitle: "Brak pasujących plików",
    emptyDescription: "Wybierz inny album lub wyczyść aktywny filtr.",
    accessNeededTitle: "Przyznaj dostęp do Apple Photos",
    accessNeededDescription:
      "MagpieCut czyta miniatury i pobiera oryginały dopiero dla ujęć użytych w filmie.",
    allowPhotos: "Włącz dostęp do Photos",
  },
  footage: {
    searchPlaceholder: "Szukaj w opisach",
    searchAriaLabel: "Szukaj w opisach materiałów",
    filters: {
      all: "Wszystkie",
      videos: "Filmy",
      photos: "Zdjęcia",
      skipped: "Odrzucone",
    },
    describedProgress: (done, total) => `Opisano ${done} z ${total}`,
    describingProgress: (done, total) => `Opisywanie ${done} z ${total}…`,
    addFootage: "Dodaj materiały",
    describeRemaining: (count) => `Opisz pozostałe (${count})`,
    nothingDescribedTitle: "Nic jeszcze nie opisano",
    nothingDescribedDescription:
      "Opisz wybrane pliki, aby MagpieCut znalazł mocne momenty i ułożył film.",
    emptyTitle: "Brak pasujących materiałów",
    emptyDescription: "Wyczyść wyszukiwanie albo dodaj kolejne pliki do filmu.",
    inspectorAriaLabel: "Szczegóły ujęcia",
    inspectorEmpty: "Wybierz ujęcie, aby zobaczyć opis i momenty.",
    notDescribedYet: "Jeszcze nieopisane",
    momentsHeading: "Momenty w ujęciu",
    momentQuality: {
      strong: "Mocny",
      good: "Dobry",
      skip: "Pomiń",
    },
    meta: {
      recorded: "Nagrano",
      fileId: "Nazwa pliku",
      source: "Źródło",
      original: "Oryginał",
      inCloud: "W iCloud",
      onThisMac: "Na tym Macu",
    },
    footerNote: "Zapisujemy opis i ID. Oryginał pobierzemy dopiero, gdy ujęcie trafi do filmu.",
    buildFilm: "Ułóż film",
    buildingFilm: "Układanie filmu…",
  },
  edit: {
    tabs: {
      script: "Scenariusz",
      footage: "Materiały",
      audio: "Dźwięk",
    },
    noCutTitle: "Brak montażu",
    noCutDescription: "Opisz materiały i ułóż pierwszą wersję, aby przejść do montażu.",
    previewMeta: (height, fps) => `Podgląd ${height}p, ${fps} kl./s`,
    prevScene: "Poprzednia scena",
    nextScene: "Następna scena",
    play: "Odtwórz",
    pause: "Wstrzymaj",
    mute: "Wycisz podgląd",
    unmute: "Włącz dźwięk podglądu",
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
    conversationTitle: "Rozmowa o filmie",
    versionLabel: (version) => `Wersja ${version}`,
    versionReady: (version, duration, detail) => `Wersja ${version} gotowa: ${duration}, ${detail}`,
    versionShorter: (seconds) => `krótsza o ${seconds} s`,
    versionLonger: (seconds) => `dłuższa o ${seconds} s`,
    versionScenesAndShots: (scenes, shots) =>
      `${scenes} ${pluralPl(scenes, "scena", "sceny", "scen")}, ${shots} ${pluralPl(shots, "ujęcie", "ujęcia", "ujęć")}`,
    revertToVersion: (version) => `Cofnij do wersji ${version}`,
    promptPlaceholder: "Napisz, co zmienić",
    promptAriaLabel: "Poproś o zmianę w montażu",
    sendLabel: "Wyślij poprawkę",
    thinkingLabel: "Poprawianie montażu…",
    thinkingWithElapsed: (elapsed) => `Poprawianie montażu… ${elapsed}`,
    suggestions: {
      shortenScene: (name) => `Skróć scenę „${name}”`,
      shorterOverall: "Skróć cały film",
      fasterPace: "Szybsze cięcia",
      slowerPace: "Spokojniejsze tempo",
    },
    recordScriptLaneInvite: "Tekst lektora gotowy — kliknij, aby wybrać głos i nagrać",
    tracks: {
      captions: "Napisy",
      video: "Obraz",
      graphics: "Grafika",
      voiceover: "Lektor",
      music: "Muzyka",
    },
    timelineAriaLabel: "Oś czasu filmu",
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
      suggestedKeywords: "Podpowiedzi słów do wyszukania",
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
    mp4Title: "Gotowy film MP4",
    mp4Description: (resolution, codec, contents) => {
      const extras: Array<string> = [];
      if (contents.hasVoice) {
        extras.push("lektorem");
      }
      if (contents.hasMusic) {
        extras.push("muzyką");
      }
      if (contents.hasTitles) {
        extras.push("napisami");
      }
      if (extras.length === 0) {
        return `${resolution}, ${codec}. Renderuje się na tym Macu.`;
      }
      const joined =
        extras.length === 1 ? extras[0] : `${extras.slice(0, -1).join(", ")} i ${extras.at(-1)}`;
      return `${resolution}, ${codec}, z ${joined}. Renderuje się na tym Macu.`;
    },
    davinciTitle: "Projekt do DaVinci Resolve",
    davinciDescription: "Oś czasu do dalszego montażu. Wystarczy darmowa wersja.",
    finalcutTitle: "Projekt do Final Cut Pro",
    finalcutDescription: "Ta sama oś czasu w wariancie dla Final Cut.",
    resolutionLabel: "Rozdzielczość",
    codecLabel: "Kodek",
    includedHeading: "Znajdziesz w DaVinci",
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
    finishItems: ["Korekcja kolorów", "Efekty i przejścia DaVinci", "Końcowy render"],
    exportButton: "Eksportuj",
    destinationHint: (filmName) => `~/Movies/MagpieCut/${filmName}`,
  },
  exportedDialog: {
    title: "Film i projekt są gotowe",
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
    graphicsDetail: (contents) =>
      contents.hasGraphics && contents.hasTitles
        ? "Grafiki i napisy z przezroczystym tłem"
        : contents.hasGraphics
          ? "Grafiki z przezroczystym tłem"
          : "Napisy z przezroczystym tłem",
    howToOpenHeading: "Jak otworzyć w DaVinci",
    howToOpenBody:
      "Wybierz File → Import → Timeline i wskaż plik .fcpxml. Nie usuwaj folderu Media, bo projekt z niego korzysta. Oryginały w Photos zostają bez zmian.",
    showInFinder: "Pokaż w Finderze",
    backToEdit: "Wróć do montażu",
  },
  jobStages: {
    describing: "Opisywanie materiałów",
    planning: "Układanie montażu",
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
    InvalidVideo: "Ta zmiana spowodowałaby nieprawidłową ścieżkę wideo.",
    VoiceMissing: "Wybrany głos systemowy nie jest dostępny na tym Macu.",
    NothingSpoken: "Nagranie lektora nie zawierało mowy.",
    VoiceFileUnusable:
      "Nie udało się użyć tego nagrania. Wybierz plik MP3, M4A, WAV, AIFF lub FLAC do 5 minut.",
    VoiceSourceFailed:
      "Narzędzie z tym głosem przerwało pracę. Spróbuj ponownie lub wybierz inny głos.",
    VoiceLineRejected: "Nie udało się nagrać jednej z kwestii lektora.",
    NoVoiceScript: "Ta wersja nie ma tekstu lektora do nagrania.",
    MusicUnusable: "Nie udało się użyć tego pliku muzycznego. Wybierz MP3, M4A, WAV lub AIFF.",
    Busy: "Inne zadanie już trwa. Poczekaj aż się zakończy lub je anuluj.",
    StorageFailed: "Nie udało się zapisać danych projektu na dysku.",
    NewerFile:
      "Ten plik zapisano w nowszej wersji MagpieCut. Uaktualnij aplikację, aby go otworzyć.",
    MediaChanged:
      "Plik się zmienił. Wybierz go ponownie do nowej wersji filmu lub przywróć oryginał.",
    ShapeLocked: "Po pierwszym montażu możesz zmienić format obrazu tylko w nowym filmie.",
    DamagedFile: "Plik projektu lub opisu jest uszkodzony i nie można go odczytać.",
    ProjectMissing: "Nie znaleziono tego filmu.",
    CutMissing: "Nie znaleziono wskazanej wersji montażu.",
    ToolMissing: "Brak skonfigurowanego narzędzia AI dla tego kroku.",
    ToolFailed:
      "Narzędzie AI zakończyło pracę błędem. Spróbuj ponownie albo zmień narzędzie w Ustawieniach.",
    ToolTimedOut: "Narzędzie AI nie odpowiedziało na czas. Spróbuj ponownie.",
    FootageNotDescribed: "Najpierw opisz materiały, zanim ułożysz montaż.",
    CutNotPlanned: "Najpierw ułóż pierwszą wersję montażu.",
    NoPhotosAccess: "Dostęp do Apple Photos jest wyłączony.",
    MediaGone: "Jeden z wybranych plików nie jest już dostępny.",
    NotOnThisMac: "To ujęcie jest jeszcze w iCloud i trzeba je najpierw pobrać.",
    DownloadFailed: "Nie udało się pobrać oryginału z iCloud.",
    MediaUnreadable: "Nie udało się odczytać jednego z plików multimedialnych.",
    WriteFailed: "Nie udało się zapisać plików wyjściowych. Sprawdź wolne miejsce na dysku.",
    HelperFailed: "Pomocnik Apple Photos zakończył pracę błędem.",
    HelperMissing: "Brakuje pomocnika Apple Photos w tej wersji aplikacji.",
    BrowserFailed:
      "Nie udało się przygotować przeglądarki do renderu. Sprawdź połączenie z internetem.",
    RenderFailed: "Renderowanie pliku MP4 nie powiodło się.",
    TimelineFailed: "Nie udało się zapisać pliku osi czasu.",
    Unexpected: "Wystąpił nieoczekiwany błąd.",
  },
};
