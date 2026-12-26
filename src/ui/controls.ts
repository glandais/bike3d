import type { BikeStyle } from "../geometry.ts";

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
  label: string;
  get: () => T;
  set: (value: T) => void;
  /** Kind of bike with this control, both by default */
  only?: BikeStyle;
}

export interface SliderOptions extends Control<number> {
  min: number;
  max: number;
  step?: number;
  format?: (value: number) => string;
}

export function slider(
  parent: HTMLElement,
  { label, min, max, step = 1, format = String, get, set, only }: SliderOptions,
): Refresh {
  const output = create("output");
  const input = create("input", { type: "range" });
  Object.assign(input, { min, max, step });
  const row = create("label", { className: "slider" }, label, output, input);
  if (only) row.dataset.only = only;
  parent.append(row);
  const refresh = () => {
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
  const row = create("label", { className: "check" }, input, label);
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
  parent.append(create("label", { className: "check" }, input, label));
  input.addEventListener("input", () => set(input.value));
  return () => (input.value = get());
}
