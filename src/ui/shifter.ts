import { onLanguage, t } from "../i18n/i18n.ts";
import type { RoadParts } from "../sim/road/parts.ts";
import { create } from "./controls.ts";
import { isDialogOpen } from "./keys.ts";
import { live } from "./texts.ts";

export interface Gear {
  /** Indexes from the smallest sprocket */
  ring: number;
  cog: number;
}

/**
 * The gears of the road bike: a button for each sprocket, and the arrow keys.
 * Up and down: harder and easier; left and right: small and big chainring.
 */
export class Shifter {
  private readonly rings = create("span", { className: "sprockets rings" });
  private readonly cogs = create("span", { className: "sprockets" });
  private readonly select: (gear: Gear) => void;
  private gear: Gear = { ring: 0, cog: 0 };
  private count: Gear = { ring: 0, cog: 0 };
  private key = "";

  constructor(element: HTMLElement, select: (gear: Gear) => void) {
    this.select = select;
    const step = (
      text: () => string,
      label: () => string,
      ring: number,
      cog: number,
    ) => {
      const button = create("button", { type: "button" }, live(text));
      onLanguage(() => {
        button.title = label();
        button.setAttribute("aria-label", label());
      });
      button.addEventListener("click", () => this.shift(ring, cog));
      return button;
    };
    element.append(
      create(
        "span",
        {},
        live(() => t.gears.front),
      ),
      this.rings,
      create(
        "span",
        {},
        live(() => t.gears.rear),
      ),
      step(
        () => t.gears.easier,
        () => t.gears.easierTitle,
        0,
        1,
      ),
      this.cogs,
      step(
        () => t.gears.harder,
        () => t.gears.harderTitle,
        0,
        -1,
      ),
    );
    const keys: Record<string, [number, number]> = {
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
    };
    document.addEventListener("keydown", (e) => {
      const change = keys[e.key];
      const { target } = e;
      const busy =
        (target instanceof HTMLInputElement && target.type !== "checkbox") ||
        target instanceof HTMLSelectElement;
      if (!change || busy || element.hidden || e.ctrlKey || e.altKey) return;
      if (e.defaultPrevented || isDialogOpen()) return;
      e.preventDefault();
      this.shift(...change);
    });
  }

  private shift(ring: number, cog: number): void {
    const clamp = (v: number, count: number) =>
      Math.min(Math.max(v, 0), count - 1);
    this.select({
      ring: clamp(this.gear.ring + ring, this.count.ring),
      cog: clamp(this.gear.cog + cog, this.count.cog),
    });
  }

  /** current: where the chain is, wanted: where it goes */
  show(parts: RoadParts, wanted: Gear, current: Gear): void {
    this.gear = wanted;
    const teeth = [parts.chainrings, parts.cassette].map((sprockets) =>
      sprockets.map((s) => s.teeth),
    );
    const key = JSON.stringify(teeth);
    if (key !== this.key) {
      this.key = key;
      this.count = { ring: teeth[0].length, cog: teeth[1].length };
      this.fill(this.rings, teeth[0], (ring) => ({ ...this.gear, ring }));
      this.fill(this.cogs, teeth[1], (cog) => ({ ...this.gear, cog }));
      // The easiest gear is at the left, as on the chainrings
      this.cogs.append(...[...this.cogs.children].reverse());
    }
    const mark = (parent: HTMLElement, wanted: number, current: number) => {
      for (const button of parent.children as HTMLCollectionOf<HTMLElement>) {
        const i = Number(button.dataset.index);
        const pressed = String(i === wanted);
        if (button.getAttribute("aria-pressed") !== pressed) {
          button.setAttribute("aria-pressed", pressed);
        }
        button.classList.toggle("engaged", i === current);
      }
    };
    mark(this.rings, wanted.ring, current.ring);
    mark(this.cogs, wanted.cog, current.cog);
  }

  private fill(
    parent: HTMLElement,
    teeth: number[],
    gear: (index: number) => Gear,
  ): void {
    parent.replaceChildren(
      ...teeth.map((t, i) => {
        const button = create("button", { type: "button" }, String(t));
        button.dataset.index = String(i);
        button.addEventListener("click", () => this.select(gear(i)));
        return button;
      }),
    );
  }
}
