import { detectSystemLanguage } from "../rules/edit-rules.ts";
import type { Language } from "../rules/edit-rules.ts";
import { en } from "./en.ts";
import { pl } from "./pl.ts";
import type { Messages } from "./types.ts";

const CATALOG: Record<Language, Messages> = { en, pl };

export function getMessages(language: Language): Messages {
  return CATALOG[language];
}

export function getInitialLanguage(): Language {
  if (typeof window !== "undefined") {
    try {
      const saved = window.localStorage.getItem("magpiecut.language");
      if (saved === "en" || saved === "pl") {
        return saved;
      }
    } catch {
      // Ignore storage access errors in sandboxed contexts
    }
    const langs =
      navigator.languages && navigator.languages.length > 0
        ? navigator.languages
        : [navigator.language];
    return detectSystemLanguage(langs);
  }
  return "en";
}

export function persistLanguage(language: Language): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    window.localStorage.setItem("magpiecut.language", language);
  } catch {
    // Ignore storage access errors
  }
}

export type { Messages } from "./types.ts";
export type { Language } from "../rules/edit-rules.ts";
