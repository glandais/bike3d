import { en } from "./en.ts";
import { fr } from "./fr.ts";

export type Texts = typeof en;

const TEXTS = { en, fr } satisfies Record<string, Texts>;

export type Language = keyof typeof TEXTS;

/** Each one in its own language */
export const LANGUAGES: [Language, string][] = [
  ["en", "English"],
  ["fr", "Français"],
];

/** Where the choice of the visitor is kept; nothing until there is one */
const STORAGE_KEY = "bike3d-language";

let language: Language = "en";

/** The texts in the current language: to read each time, not to keep */
export let t: Texts = en;

const listeners: (() => void)[] = [];

export const currentLanguage = (): Language => language;

export const isLanguage = (code: unknown): code is Language =>
  typeof code === "string" && Object.hasOwn(TEXTS, code);

/** The first language of the browser which is known: fr-CA gives fr */
export function preferredLanguage(codes: readonly string[]): Language {
  for (const code of codes) {
    const base = code.toLowerCase().split("-")[0];
    if (isLanguage(base)) return base;
  }
  return "en";
}

/** Calls it now, then after each change of the language */
export function onLanguage(show: () => void): void {
  listeners.push(show);
  show();
}

export function setLanguage(next: Language): void {
  language = next;
  t = TEXTS[next];
  for (const show of listeners) show();
}

/** The language which was chosen here, or else the one of the browser */
export function startLanguage(): void {
  let chosen: string | null = null;
  try {
    chosen = localStorage.getItem(STORAGE_KEY);
  } catch {
    // The storage is blocked
  }
  setLanguage(
    isLanguage(chosen) ? chosen : preferredLanguage(navigator.languages),
  );
}

export function chooseLanguage(next: Language): void {
  try {
    localStorage.setItem(STORAGE_KEY, next);
  } catch {
    // The storage is blocked: the choice is lost with the page
  }
  setLanguage(next);
}

/** A number as it is written in the current language */
export function decimal(value: number, digits?: number): string {
  const text = digits === undefined ? String(value) : value.toFixed(digits);
  return language === "fr" ? text.replace(".", ",") : text;
}
