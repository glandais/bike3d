import type { BikeStyle } from "../geometry.ts";
import { onLanguage } from "../i18n/i18n.ts";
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
}

type Limit = number | (() => number);

export interface SliderOptions extends Control<number> {
  min: Limit;
  max: Limit;
  step?: number;
  format?: (value: number) => string;
}

let sliders = 0;

/** A slider, and a field to write the exact value */
export function slider(
  parent: HTMLElement,
  { label, min, max, step = 1, format = String, get, set, only }: SliderOptions,
): Refresh {
  const input = create("input", { type: "range", id: `slider-${++sliders}` });
  const field = create("input", {
    type: "text",
    className: "value",
    autocomplete: "off",
  });
  onLanguage(() => field.setAttribute("aria-label", label()));
  const value = (limit: Limit) =>
    typeof limit === "function" ? limit() : limit;
  Object.assign(input, { step });
  // The keyboard of a phone has no minus sign with the digits
  field.inputMode = value(min) < 0 ? "text" : "decimal";
  const row = create(
    "div",
    { className: "slider" },
    create("label", { htmlFor: input.id }, live(label)),
    field,
    input,
  );
  if (only) row.dataset.only = only;
  parent.append(row);
  const write = () => {
    field.value = format(get());
    input.setAttribute("aria-valuetext", field.value);
  };
  const refresh = () => {
    Object.assign(input, { min: value(min), max: value(max) });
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
      enter(from + direction * step * (e.shiftKey ? 10 : 1));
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
  { label, get, set, only }: Control<boolean>,
): Refresh {
  const input = create("input", { type: "checkbox" });
  const row = create("label", { className: "check" }, input, live(label));
  if (only) row.dataset.only = only;
  parent.append(row);
  input.addEventListener("change", () => set(input.checked));
  return () => (input.checked = get());
}

export interface SelectOptions extends Control<string> {
  /** Value and text; may depend on the state */
  options: () => [string, string][];
}

export function select(
  parent: HTMLElement,
  { label, options, get, set, only }: SelectOptions,
): Refresh {
  const input = create("select");
  const row = create("label", { className: "select" }, live(label), input);
  if (only) row.dataset.only = only;
  parent.append(row);
  input.addEventListener("change", () => set(input.value));
  return () => {
    input.replaceChildren(
      ...options().map(([value, text]) => new Option(text, value)),
    );
    input.value = get();
  };
}
