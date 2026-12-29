import type { BikeStyle } from "../geometry.ts";
import type { Explanation } from "../i18n/en.ts";
import { onLanguage } from "../i18n/i18n.ts";
import { explainButton } from "./explain.ts";
import { parseNumber } from "./number.ts";
import { live } from "./texts.ts";

export function byId<T extends HTMLElement = HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing element #${id}`);
  return element as T;
}

export function create<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  properties: Partial<HTMLElementTagNameMap[K]> = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const element = Object.assign(document.createElement(tag), properties);
  element.append(...children);
  return element;
}

/** Shows the current value of the state */
export type Refresh = () => void;

interface Control<T> {
  /** In the current language */
  label: () => string;
  get: () => T;
  set: (value: T) => void;
  /** Kind of bike with this control, both by default */
  only?: BikeStyle;
  /** Whether it can be chosen now, always by default */
  shown?: () => boolean;
  /** What the field is, when its label does not say it all */
  help?: () => Explanation;
}

type Limit = number | (() => number);

export interface SliderOptions extends Control<number> {
  min: Limit;
  max: Limit;
  step?: Limit;
  format?: (value: number) => string;
}

let controls = 0;
const nextId = () => `control-${++controls}`;

/** The label of a field and its help, which is not a part of the label */
export function fieldName(
  id: string,
  label: () => string,
  help?: () => Explanation,
): HTMLElement {
  return create(
    "span",
    { className: "name" },
    create("label", { htmlFor: id }, live(label)),
    ...(help ? [explainButton(label, help)] : []),
  );
}

/** A slider, and a field to write the exact value */
export function slider(
  parent: HTMLElement,
  {
    label,
    min,
    max,
    step = 1,
    format = String,
    get,
    set,
    only,
    shown,
    help,
  }: SliderOptions,
): Refresh {
  const input = create("input", { type: "range", id: nextId() });
  const field = create("input", {
    type: "text",
    className: "value",
    autocomplete: "off",
  });
  onLanguage(() => field.setAttribute("aria-label", label()));
  const value = (limit: Limit) =>
    typeof limit === "function" ? limit() : limit;
  // The keyboard of a phone has no minus sign with the digits
  field.inputMode = value(min) < 0 ? "text" : "decimal";
  const row = create(
    "div",
    { className: "slider" },
    fieldName(input.id, label, help),
    field,
    input,
  );
  if (only) row.dataset.only = only;
  parent.append(row);
  const write = () => {
    field.value = format(get());
    // The keys of the page still work while nothing else is typed
    field.dataset.shown = field.value;
    input.setAttribute("aria-valuetext", field.value);
  };
  const refresh = () => {
    if (shown) row.hidden = !shown();
    Object.assign(input, {
      min: value(min),
      max: value(max),
      step: value(step),
    });
    input.valueAsNumber = get();
    write();
  };
  input.addEventListener("input", () => {
    set(input.valueAsNumber);
    write();
  });
  /** The slider keeps the value within its limits, on a step */
  const enter = (entered: number) => {
    input.valueAsNumber = entered;
    set(input.valueAsNumber);
    refresh();
  };
  field.addEventListener("focus", () => field.select());
  field.addEventListener("change", () => {
    const entered = parseNumber(field.value);
    if (entered === null) write();
    else enter(entered);
  });
  field.addEventListener("keydown", (e) => {
    const direction = { ArrowUp: 1, ArrowDown: -1 }[e.key];
    if (direction) {
      e.preventDefault();
      const from = parseNumber(field.value) ?? get();
      enter(from + direction * value(step) * (e.shiftKey ? 10 : 1));
      field.select();
    }
    if (e.key === "Escape") {
      write();
      field.blur();
      // It would also close the finder
      e.stopPropagation();
    }
  });
  return refresh;
}

export function checkbox(
  parent: HTMLElement,
  { label, get, set, only, shown, help }: Control<boolean>,
): Refresh {
  const input = create("input", { type: "checkbox" });
  const row = create(
    "div",
    { className: "check" },
    create("label", {}, input, live(label)),
    ...(help ? [explainButton(label, help)] : []),
  );
  if (only) row.dataset.only = only;
  parent.append(row);
  input.addEventListener("change", () => set(input.checked));
  return () => {
    if (shown) row.hidden = !shown();
    input.checked = get();
  };
}

export interface SelectOptions extends Control<string> {
  /** Value and text; may depend on the state */
  options: () => [string, string][];
}

export function select(
  parent: HTMLElement,
  { label, options, get, set, only, shown, help }: SelectOptions,
): Refresh {
  const input = create("select", { id: nextId() });
  const row = create(
    "div",
    { className: "select" },
    fieldName(input.id, label, help),
    input,
  );
  if (only) row.dataset.only = only;
  parent.append(row);
  input.addEventListener("change", () => set(input.value));
  return () => {
    if (shown) row.hidden = !shown();
    input.replaceChildren(
      ...options().map(([value, text]) => new Option(text, value)),
    );
    input.value = get();
  };
}
