import type { BikeStyle } from "../geometry.ts";
import type { Explanation } from "../i18n/en.ts";
import type { Texts } from "../i18n/i18n.ts";
import { onLanguage, t } from "../i18n/i18n.ts";
import { create, type Refresh } from "./controls.ts";
import { explainButton } from "./explain.ts";
import { isDialogOpen } from "./keys.ts";
import { live } from "./texts.ts";

export type PageId = keyof Texts["parts"]["slots"];

/** A part, by its name, and what sets it apart */
export interface PartText {
  name: string;
  detail?: string;
}

export interface Option extends PartText {
  value: string;
  /** The one of the bike at first */
  own?: boolean;
  /** Why it does not fit; it does without it */
  reason?: string;
}

export interface Page {
  id: PageId;
  /** A line separates the groups in the list */
  group: "frame" | "cockpit" | "seat" | "wheels" | "drivetrain";
  only?: BikeStyle;
  /** What is on the bike */
  current: () => PartText;
  /** Without them, the part only has settings */
  options?: () => Option[];
  value?: () => string;
  choose?: (value: string) => void;
  note?: () => string;
  help?: () => Explanation;
}

interface Shown {
  page: Page;
  row: HTMLElement;
  pane: HTMLElement;
  settings: HTMLElement;
  refresh: Refresh;
}

function icon(name: string): SVGSVGElement {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("class", "icon");
  svg.setAttribute("aria-hidden", "true");
  const use = document.createElementNS(ns, "use");
  use.setAttribute("href", `#icon-${name}`);
  svg.append(use);
  return svg;
}

/** The ones which do not fit, by what prevents them */
function misfitList(options: Option[]): HTMLElement[] {
  const reasons = new Map<string, string[]>();
  for (const { reason, name } of options) {
    if (reason) reasons.set(reason, [...(reasons.get(reason) ?? []), name]);
  }
  return [...reasons].map(([reason, names]) =>
    create("li", {}, create("strong", {}, reason), names.join(", ")),
  );
}

/**
 * The parts of the bike: a list with a row for each one, which opens the page
 * where it is chosen and set.
 */
export class PartPages {
  private readonly shown: Shown[];
  private readonly list = create("div", { className: "part-list" });
  private open: Shown | null = null;
  private readonly onOpen: (id: PageId | null) => void;

  constructor(
    parent: HTMLElement,
    pages: Page[],
    /** Called with the page which opens, null for the list */
    onOpen: (id: PageId | null) => void,
  ) {
    this.onOpen = onOpen;
    parent.append(this.list);
    this.shown = pages.map((page, i) => {
      const shown = this.createPage(page);
      if (i && page.group !== pages[i - 1].group) {
        this.list.append(create("hr"));
      }
      this.list.append(shown.row);
      parent.append(shown.pane);
      return shown;
    });
    parent.addEventListener("keydown", (e) => {
      if (e.key !== "Escape" || !this.open || isDialogOpen()) return;
      e.preventDefault();
      this.show(null);
    });
  }

  /** Where the sizes of a part are set */
  settings(id: PageId): HTMLElement {
    return this.shown.find(({ page }) => page.id === id)!.settings;
  }

  refresh(style: BikeStyle): void {
    for (const { page, row, refresh } of this.shown) {
      row.hidden = page.only !== undefined && page.only !== style;
      if (!row.hidden) refresh();
    }
    if (this.open?.row.hidden) this.show(null, false);
  }

  show(id: PageId | null, focus = true): void {
    const { open: before } = this;
    const next = this.shown.find(({ page }) => page.id === id) ?? null;
    this.open = next;
    this.list.hidden = next !== null;
    document.documentElement.classList.toggle("part-open", next !== null);
    for (const shown of this.shown) shown.pane.hidden = shown !== next;
    const scroller = this.list.closest("#panes");
    if (next) {
      if (scroller) scroller.scrollTop = 0;
      if (focus) next.pane.querySelector<HTMLElement>(".back")!.focus();
    } else if (focus && before) {
      before.row.focus();
      before.row.scrollIntoView({ block: "nearest" });
    }
    this.onOpen(id);
  }

  private createPage(page: Page): Shown {
    const { id, help } = page;
    const title = () => t.parts.slots[id];
    const name = create("strong");
    const detail = create("small");
    const row = create(
      "button",
      { type: "button", className: "part-row" },
      create("span", { className: "slot" }, live(title)),
      name,
      detail,
      icon("next"),
    );
    row.addEventListener("click", () => this.show(id));

    const back = create(
      "button",
      { type: "button", className: "link back" },
      icon("back"),
      live(() => t.parts.list),
    );
    back.addEventListener("click", () => this.show(null));
    const note = create("p", { className: "hint" });
    const options = create("div", { className: "options" });
    options.setAttribute("role", "radiogroup");
    onLanguage(() => options.setAttribute("aria-label", title()));
    options.addEventListener("change", (e) => {
      page.choose?.((e.target as HTMLInputElement).value);
    });
    const summary = create("summary");
    const list = create("ul");
    const misfits = create("details", { className: "misfits" }, summary, list);
    const heading = create(
      "h3",
      {},
      live(() => t.parts.settings),
    );
    const settings = create("div");
    const pane = create(
      "section",
      { className: "part-page", hidden: true },
      back,
      create(
        "h2",
        {},
        live(title),
        ...(help ? [explainButton(title, help)] : []),
      ),
      note,
      options,
      misfits,
      heading,
      settings,
    );
    onLanguage(() => pane.setAttribute("aria-label", title()));

    let key = "";
    const refresh = () => {
      const current = page.current();
      name.textContent = current.name;
      detail.textContent = current.detail ?? "";
      note.textContent = page.note?.() ?? "";
      note.hidden = !note.textContent;
      const all = page.options?.() ?? [];
      const text = JSON.stringify(all);
      if (text !== key) {
        key = text;
        const focused = options.contains(document.activeElement);
        const fitting = all.filter(({ reason }) => !reason);
        options.replaceChildren(
          ...fitting.map((option) => this.createOption(id, option)),
        );
        options.hidden = !fitting.length;
        const others = misfitList(all);
        misfits.hidden = !others.length;
        summary.textContent = t.parts.misfits(all.length - fitting.length);
        list.replaceChildren(...others);
        this.check(options, page.value?.());
        if (focused) {
          options.querySelector<HTMLElement>("input:checked")?.focus();
        }
      } else this.check(options, page.value?.());
      // Alone, the settings need no title
      heading.hidden = options.hidden || !settings.children.length;
    };
    return { page, row, pane, settings, refresh };
  }

  private check(options: HTMLElement, value: string | undefined): void {
    for (const input of options.querySelectorAll("input")) {
      input.checked = input.value === value;
    }
  }

  private createOption(
    id: PageId,
    { value, name, detail, own }: Option,
  ): HTMLElement {
    const input = create("input", { type: "radio", name: `part-${id}`, value });
    return create(
      "label",
      { className: "option" },
      input,
      create("strong", {}, name),
      ...(own ? [create("em", {}, t.parts.own)] : []),
      ...(detail ? [create("small", {}, detail)] : []),
    );
  }
}
