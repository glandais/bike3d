import { currentLanguage, onLanguage, t } from "../i18n/i18n.ts";

/** A text which follows the language; for the elements which stay */
export function live(text: () => string): Text {
  const node = document.createTextNode("");
  onLanguage(() => (node.data = text()));
  return node;
}

/** The text at a path such as views.side, null when there is none */
export function textAt(path: string): string | null {
  const found = path
    .split(".")
    .reduce<unknown>((o, key) => (o as Record<string, unknown>)?.[key], t);
  return typeof found === "string" ? found : null;
}

/** The texts of index.html: data-text, data-title and data-label give paths */
export function translatePage(): void {
  const show = (
    name: "text" | "title" | "label",
    set: (element: HTMLElement, text: string) => void,
  ) => {
    for (const element of document.querySelectorAll<HTMLElement>(
      `[data-${name}]`,
    )) {
      const text = textAt(element.dataset[name]!);
      if (text !== null) set(element, text);
    }
  };
  onLanguage(() => {
    document.documentElement.lang = currentLanguage();
    show("text", (element, text) => (element.textContent = text));
    show("title", (element, text) => (element.title = text));
    show("label", (element, text) => element.setAttribute("aria-label", text));
  });
}
