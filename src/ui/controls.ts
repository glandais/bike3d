import type { BikeStyle } from "../geometry.ts";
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

export function slider(
  parent: HTMLElement,
  { label, min, max, step = 1, format = String, get, set, only }: SliderOptions,
): Refresh {
  const output = create("output");
  const input = create("input", { type: "range" });
  const value = (limit: Limit) =>
    typeof limit === "function" ? limit() : limit;
  Object.assign(input, { step });
  const row = create(
    "label",
    { className: "slider" },
    live(label),
    output,
    input,
  );
  if (only) row.dataset.only = only;
  parent.append(row);
  const refresh = () => {
    Object.assign(input, { min: value(min), max: value(max) });
    input.valueAsNumber = get();
    output.textContent = format(get());
  };
  input.addEventListener("input", () => {
    set(input.valueAsNumber);
    output.textContent = format(get());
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

export function color(
  parent: HTMLElement,
  { label, get, set }: Control<string>,
): Refresh {
  const input = create("input", { type: "color" });
  parent.append(create("label", { className: "check" }, input, live(label)));
  input.addEventListener("input", () => set(input.value));
  return () => (input.value = get());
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
