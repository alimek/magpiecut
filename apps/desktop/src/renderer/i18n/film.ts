import { pluralPl, pluralEn } from "../rules/edit-rules.ts";

export const enFilm = {
  title: "What film are we making?",
  prompt: "Describe the film you want to make",
  examples: ["The best of this summer", "A minute for grandma", "Only drone shots, to music"],
  source: "Source",
  all: "Whole library",
  useFile: (name: string) => "Use the file “" + name + "” in this film.",
  model: "Model",
  choose: "Choose a model",
  library: "Open Library",
  empty: "Add photos or videos to your library first.",
  waiting: "Describe some footage from this source first.",
  ready: (n: number) =>
    n +
    " " +
    pluralEn(n, "file described and ready.", "files described and ready.") +
    " The AI chooses from them on its own.",
  preview: "Your film will appear here when the first version is ready.",
  latest: "Jump to latest message",
  ask: "Ask, or say what to change",
  answer: "Answer, or ask for something else",
  decide: "You decide",
  stop: "Stop",
  stopped: "Stopped. Edit your message or send it again.",
  limit: "This tool reached its usage limit. Choose another model or try again later.",
  signedOut: "Sign in to this tool again or choose another model.",
  missing: "This tool isn’t available. Choose another model or set one up in Settings.",
  gone: "The model is unavailable. Check your server and choose a working model in Settings.",
  retry: "Edit your message or send it again.",
  long: "Shorten your message to 4,000 characters.",
  search: "Searched the library",
  found: (m: number, f: number) =>
    m + " " + pluralEn(m, "moment", "moments") + " in " + f + " " + pluralEn(f, "file", "files"),
  read: (n: number) => "Read descriptions for " + n + " " + pluralEn(n, "file", "files"),
  look: "Looked closer",
  edits: (n: number) => "Made " + n + " " + pluralEn(n, "change", "changes"),
  shots: (n: number, f: number) =>
    "Chose " +
    n +
    " " +
    pluralEn(n, "shot", "shots") +
    " from " +
    f +
    " " +
    pluralEn(f, "file", "files"),
  readyVersion: (n: number, duration: string) => "Version " + n + " is ready · " + duration,
  took: (s: number) => s + " " + pluralEn(s, "second", "seconds"),
  add: (label: string) => "Add “" + label + "”",
  rename: "Rename film",
  remove: "Delete film",
  confirm: (name: string) =>
    "Delete “" + name + "” and all its versions? Your originals stay where they are.",
  name: "Film name",
  shot: "Shot",
  speed: "Speed",
  colour: "Color",
  movement: "Movement",
  sound: "Shot sound",
  transition: "Into the next shot",
  duration: "Duration (s)",
  artwork: (label: string) => "Overlay for “" + label + "” (up to 1,000 characters)",
  draw: (tool: string) => "Make picture with " + tool,
  level: "Music level",
  fadeIn: "Fade in",
  fadeOut: "Fade out",
  mute: "Muted",
  custom: "Custom",
  soundIn: "Fade sound in",
  soundOut: "Fade sound out",
  brightness: "Brightness",
  contrast: "Contrast",
  saturation: "Saturation",
  warmth: "Warmth",
  unavailable: "This source is unavailable. Reconnect it in Library or choose another source.",
  default: "As recorded",
  auto: "Automatic",
  no: "None",
  straight: "Straight cut",
  looks: { sunset: "Warm", cool: "Cool", mono: "Black and white" },
  moves: {
    push: "Push in",
    pull: "Pull back",
    panLeft: "Pan left",
    panRight: "Pan right",
    static: "Still",
  },
  transitions: { dissolve: "Dissolve", dipBlack: "Dip to black", dipWhite: "Dip to white" },
  find: "Search footage",
  insert: "Insert after",
  replace: "Replace",
  append: "Add at end",
  noHits: "No matching footage",
  more: "More results",
  resize: "Scene length (s)",
};
export const plFilm: typeof enFilm = {
  title: "Jaki film robimy?",
  prompt: "Opisz film, który chcesz zrobić",
  examples: ["Najlepsze chwile tego lata", "Minuta dla babci", "Tylko ujęcia z drona, do muzyki"],
  source: "Źródło",
  all: "Cała biblioteka",
  useFile: (name: string) => "Użyj w filmie pliku „" + name + "”.",
  model: "Model",
  choose: "Wybierz model",
  library: "Otwórz bibliotekę",
  empty: "Najpierw dodaj zdjęcia lub filmy do biblioteki.",
  waiting: "Najpierw opisz materiały z tego źródła.",
  ready: (n) =>
    n +
    " " +
    pluralPl(n, "opisany plik", "opisane pliki", "opisanych plików") +
    ". AI samodzielnie wybierze materiały.",
  preview: "Gdy pierwsza wersja będzie gotowa, zobaczysz tu swój film.",
  latest: "Przejdź do ostatniej wiadomości",
  ask: "Zapytaj lub napisz, co zmienić",
  answer: "Odpowiedz lub poproś o coś innego",
  decide: "Zdecyduj za mnie",
  stop: "Zatrzymaj",
  stopped: "Zatrzymano. Popraw wiadomość lub wyślij ją ponownie.",
  limit: "Limit tego narzędzia został wyczerpany. Wybierz inny model lub spróbuj później.",
  signedOut: "Zaloguj się ponownie w narzędziu lub wybierz inny model.",
  missing: "To narzędzie jest niedostępne. Wybierz inny model lub skonfiguruj go w ustawieniach.",
  gone: "Model jest niedostępny. Sprawdź serwer i wybierz działający model w ustawieniach.",
  retry: "Popraw wiadomość lub wyślij ją ponownie.",
  long: "Skróć wiadomość do 4000 znaków.",
  search: "Przeszukano bibliotekę",
  found: (m, f) =>
    m +
    " " +
    pluralPl(m, "fragment", "fragmenty", "fragmentów") +
    " w " +
    f +
    " " +
    (f === 1 ? "pliku" : "plikach"),
  read: (n) =>
    "Odczytano opisy materiałów (" + n + " " + pluralPl(n, "plik", "pliki", "plików") + ")",
  look: "Sprawdzono szczegóły",
  edits: (n) => "Wprowadzono " + n + " " + pluralPl(n, "zmianę", "zmiany", "zmian"),
  shots: (n, f) =>
    "Wybrano " +
    n +
    " " +
    pluralPl(n, "ujęcie", "ujęcia", "ujęć") +
    " z " +
    f +
    " " +
    (f === 1 ? "pliku" : "plików"),
  readyVersion: (n, duration) => "Wersja " + n + " gotowa · " + duration,
  took: (s) => s + " " + pluralPl(s, "sekunda", "sekundy", "sekund"),
  add: (label) => "Dodaj „" + label + "”",
  rename: "Zmień nazwę filmu",
  remove: "Usuń film",
  confirm: (name) =>
    "Usunąć film „" + name + "” i wszystkie jego wersje? Oryginały pozostaną na miejscu.",
  name: "Nazwa filmu",
  shot: "Ujęcie",
  speed: "Prędkość",
  colour: "Kolor",
  movement: "Ruch",
  sound: "Dźwięk ujęcia",
  transition: "Do następnego ujęcia",
  duration: "Czas trwania (s)",
  artwork: (label: string) => "Grafika do ujęcia „" + label + "” (do 1000 znaków)",
  draw: (tool: string) => "Utwórz grafikę · " + tool,
  level: "Głośność muzyki",
  fadeIn: "Rozjaśnienie",
  fadeOut: "Ściemnienie",
  mute: "Wyciszenie",
  custom: "Własne",
  soundIn: "Narastanie dźwięku",
  soundOut: "Wyciszenie dźwięku",
  brightness: "Jasność",
  contrast: "Kontrast",
  saturation: "Nasycenie",
  warmth: "Ciepło",
  unavailable: "To źródło jest niedostępne. Podłącz je ponownie w bibliotece lub wybierz inne.",
  default: "Jak w oryginale",
  auto: "Automatycznie",
  no: "Brak",
  straight: "Cięcie proste",
  looks: { sunset: "Ciepły", cool: "Chłodny", mono: "Czarno-biały" },
  moves: {
    push: "Zbliżenie",
    pull: "Oddalenie",
    panLeft: "W lewo",
    panRight: "W prawo",
    static: "Bez ruchu",
  },
  transitions: { dissolve: "Przenikanie", dipBlack: "Przez czerń", dipWhite: "Przez biel" },
  find: "Szukaj w materiałach",
  insert: "Wstaw po",
  replace: "Zastąp",
  append: "Dodaj na końcu",
  noHits: "Brak pasujących materiałów",
  more: "Więcej wyników",
  resize: "Długość sceny (s)",
};
