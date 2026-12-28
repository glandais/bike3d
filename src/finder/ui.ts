import { create } from "../ui/controls.ts";
import { findChainringCombos } from "./finder.ts";
import {
  ORDERS,
  describeRatio,
  rateSkids,
  remarksOn,
  sortCombos,
  sprocketsOf,
  wantedGears,
  type Order,
} from "./describe.ts";
import { createFinderState, type FinderState, type Wishes } from "./wishes.ts";
import type { ChainringsCombo, FinderInputs, ValidCog } from "./types.ts";

/** Results shown at once */
const PAGE = 15;
/** To give an idea of the speed of a gear */
const CADENCE = 90;

type RangeName = "cs" | "ratio" | "cog" | "chainring" | "chainLinks";

interface RangeConfig {
  name: RangeName;
  label: string;
  /** Limits of the inputs */
  min: number;
  max: number;
  step: number;
}

const RANGES: RangeConfig[] = [
  {
    name: "cs",
    label: "Chainstay, both ends of the slot (mm)",
    min: 350,
    max: 450,
    step: 1,
  },
  {
    name: "ratio",
    label: "Gear ratios you want",
    min: 1.5,
    max: 5,
    step: 0.1,
  },
  {
    name: "cog",
    label: "Sprocket teeth",
    min: 10,
    max: 25,
    step: 1,
  },
  {
    name: "chainring",
    label: "Chainring teeth",
    min: 28,
    max: 70,
    step: 1,
  },
  {
    name: "chainLinks",
    label: "Chain length (links)",
    min: 80,
    max: 130,
    step: 1,
  },
];

export interface FoundDrivetrain {
  chainring: number;
  sprocket: number;
  links: number;
  chainstay: number;
}

/**
 * Finds the chainrings, sprockets and chains which fit a frame. It stays
 * beside the bike, which shows the chosen drivetrain.
 */
export class FinderUi {
  private readonly element: HTMLElement;
  private readonly apply: (found: FoundDrivetrain) => void;
  private readonly ranges = new Map<
    RangeName,
    [HTMLInputElement, HTMLInputElement]
  >();
  private readonly halfLink = create("input", { type: "checkbox" });
  private readonly wear = create("input", { type: "number" });
  private readonly count = create("select");
  private readonly results = create("div", { className: "results" });
  private readonly criteria = create("details", { open: true });
  private readonly order = create("select");
  private readonly wheelRadius: () => number;
  private inputs: FinderInputs | null = null;
  private combos: ChainringsCombo[] = [];

  constructor(
    element: HTMLElement,
    /** In mm */
    wheelRadius: () => number,
    apply: (found: FoundDrivetrain) => void,
    /** The track ends of the bike have to follow these limits */
    resizeSlot: (min: number, max: number) => void,
  ) {
    this.element = element;
    this.wheelRadius = wheelRadius;
    this.apply = apply;

    const form = create("form");
    for (const { name, label, min, max, step } of RANGES) {
      const input = (end: string) => {
        const field = create("input", { type: "number", required: true });
        Object.assign(field, { min, max, step });
        field.setAttribute("aria-label", `${label}, ${end}`);
        return field;
      };
      const inputs: [HTMLInputElement, HTMLInputElement] = [
        input("min"),
        input("max"),
      ];
      this.ranges.set(name, inputs);
      form.append(
        create("span", {}, label),
        create("span", {}, inputs[0], " to ", inputs[1]),
      );
    }
    Object.assign(this.wear, { min: 0, max: 2, step: 0.05, required: true });
    for (const n of [1, 2, 3]) this.count.add(new Option(String(n)));
    const row = (label: string, field: HTMLElement) =>
      form.append(create("label", { className: "row" }, label, field));
    row("Chain changed at a wear of (%)", this.wear);
    row("Chainrings, at most", this.count);
    row("Accept a half link", this.halfLink);
    form.append(
      create("button", { type: "submit", className: "primary" }, "Find"),
    );
    for (const input of this.ranges.get("cs")!) {
      input.addEventListener("change", () => {
        const [min, max] = this.ranges.get("cs")!;
        if (min.validity.valid && max.validity.valid) {
          resizeSlot(min.valueAsNumber, max.valueAsNumber);
        }
      });
    }
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      this.search();
    });

    const close = create("button", { type: "button", textContent: "×" });
    close.setAttribute("aria-label", "Close");
    close.addEventListener("click", () => this.toggle(false));
    element.append(
      create("header", {}, create("h2", {}, "Chainring finder"), close),
      create(
        "p",
        { className: "intro" },
        "Several gears with a single chain: change the chainring or the " +
          "sprocket, slide the wheel in its slot, and ride.",
      ),
      this.criteria,
      this.results,
    );
    this.criteria.append(
      create("summary", {}, "Your bike and your wishes"),
      form,
    );
    for (const [value, text] of Object.entries(ORDERS)) {
      this.order.add(new Option(text, value));
    }
    this.wishes = createFinderState().wishes;
    this.order.addEventListener("change", () => this.show(PAGE));
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") this.toggle(false);
    });
  }

  toggle(open = this.element.hidden === true): void {
    this.element.hidden = !open;
    if (open && !this.results.hasChildNodes()) this.search();
  }

  get state(): FinderState {
    return { open: !this.element.hidden, wishes: this.wishes };
  }

  restore({ open, wishes }: FinderState): void {
    this.wishes = wishes;
    this.results.replaceChildren();
    this.toggle(open);
  }

  private get wishes(): Wishes {
    const defaults = createFinderState().wishes;
    // A field may be empty while it is edited
    const read = (input: HTMLInputElement, other: number) =>
      input.validity.valid ? input.valueAsNumber : other;
    const range = (name: keyof typeof defaults & RangeName) => {
      const [min, max] = this.ranges.get(name)!;
      const [from, to] = defaults[name];
      return [read(min, from), read(max, to)] as [number, number];
    };
    return {
      ratio: range("ratio"),
      cog: range("cog"),
      chainring: range("chainring"),
      chainLinks: range("chainLinks"),
      wear: read(this.wear, defaults.wear),
      count: Number(this.count.value),
      halfLink: this.halfLink.checked,
      order: this.order.value as Order,
    };
  }

  private set wishes(wishes: Wishes) {
    for (const name of ["ratio", "cog", "chainring", "chainLinks"] as const) {
      this.ranges.get(name)!.forEach((input, end) => {
        input.valueAsNumber = wishes[name][end];
      });
    }
    this.wear.valueAsNumber = wishes.wear;
    this.count.value = String(wishes.count);
    this.halfLink.checked = wishes.halfLink;
    this.order.value = wishes.order;
  }

  /** Follows the track ends of the bike */
  setSlot(min: number, max: number): void {
    const [from, to] = this.ranges.get("cs")!;
    if (from.valueAsNumber === min && to.valueAsNumber === max) return;
    from.valueAsNumber = min;
    to.valueAsNumber = max;
    if (!this.inputs) return;
    if (this.element.hidden) this.results.replaceChildren();
    else this.search();
  }

  private getInputs(): FinderInputs {
    const [min, max] = [0, 1].map(
      (i) => (name: RangeName) => this.ranges.get(name)![i].valueAsNumber,
    );
    return {
      csMin: min("cs"),
      csMax: max("cs"),
      ratioMin: min("ratio"),
      ratioMax: max("ratio"),
      cogMin: min("cog"),
      cogMax: max("cog"),
      chainringMin: min("chainring"),
      chainringMax: max("chainring"),
      chainLinksMin: min("chainLinks"),
      chainLinksMax: max("chainLinks"),
      allowHalfLink: this.halfLink.checked,
      maxChainWear: this.wear.valueAsNumber / 100,
      chainringCount: Number(this.count.value),
    };
  }

  private search(): void {
    const reversed = RANGES.filter(({ name }) => {
      const [from, to] = this.ranges.get(name)!;
      return from.valueAsNumber > to.valueAsNumber;
    });
    if (reversed.length) {
      const names = reversed.map(({ label }) => label).join(", ");
      this.message(`The minimum is above the maximum: ${names}`);
      return;
    }
    this.inputs = this.getInputs();
    this.combos = findChainringCombos(this.inputs);
    if (!this.combos.length) {
      this.message("Nothing fits. Try wider ranges.");
      return;
    }
    this.criteria.open = false;
    this.show(PAGE);
  }

  private message(text: string): void {
    this.results.replaceChildren(create("p", {}, text));
  }

  private show(count: number): void {
    const combos = sortCombos(this.combos, this.order.value as Order);
    const sort = create("label", { className: "sort" }, "Sort by", this.order);
    this.results.replaceChildren(
      create("p", { className: "row" }, `${combos.length} sets of parts`, sort),
      ...combos.slice(0, count).map((c, i) => this.card(c, i === 0)),
    );
    if (combos.length > count) {
      const more = create("button", { type: "button" }, "Show more");
      more.addEventListener("click", () => this.show(count + PAGE));
      this.results.append(more);
    }
  }

  /** A set of parts: what to buy, what is good or not, then its gears */
  private card(combo: ChainringsCombo, open: boolean): HTMLElement {
    const inputs = this.inputs!;
    const gears = wantedGears(combo);
    const [lightest, biggest] = [gears[0], gears[gears.length - 1]];
    const range =
      gears.length === 1
        ? `1 gear: ${lightest.ratio.toFixed(2)}`
        : `${gears.length} gears, from ${lightest.ratio.toFixed(2)} to ${biggest.ratio.toFixed(2)}`;
    const plural = (n: number) => (n > 1 ? "s" : "");
    const sprockets = sprocketsOf(combo);
    const rings = combo.chainrings;
    const half = combo.chainLinks % 2 ? " (with a half link)" : "";

    const card = create("details", { className: "combo", open });
    card.append(
      create(
        "summary",
        {},
        create("strong", {}, range),
        this.ratioScale(gears, inputs),
        create(
          "span",
          { className: "parts" },
          `Chainring${plural(rings.length)} ${rings.join(" + ")} · ` +
            `sprocket${plural(sprockets.length)} ${sprockets.join(", ")} · ` +
            `chain of ${combo.chainLinks} links${half}`,
        ),
      ),
      create(
        "ul",
        { className: "remarks" },
        ...remarksOn(combo, inputs).map(({ good, text }) =>
          create("li", { className: good ? "good" : "bad" }, text),
        ),
      ),
      ...gears.map((c) => this.gearRow(c, combo.chainLinks)),
    );
    const others = combo.allCogs.filter((c) => !c.ratioValid);
    if (others.length) {
      card.append(
        create("p", {}, "These also fit, outside the ratios you want:"),
        ...others.map((c) => this.gearRow(c, combo.chainLinks)),
      );
    }
    return card;
  }

  /** The gears on the range of the wanted ratios, a color for each chainring */
  private ratioScale(gears: ValidCog[], inputs: FinderInputs): HTMLElement {
    const { ratioMin, ratioMax } = inputs;
    const scale = create("span", { className: "scale" });
    scale.setAttribute("aria-hidden", "true");
    const rings = [...new Set(gears.map((c) => c.chainring))].sort();
    for (const { ratio, chainring, cog } of gears) {
      const dot = create("i", { title: `${chainring}×${cog}` });
      const position = (ratio - ratioMin) / (ratioMax - ratioMin || 1);
      dot.style.left = `${100 * position}%`;
      dot.dataset.ring = String(rings.indexOf(chainring));
      scale.append(dot);
    }
    return scale;
  }

  private gearRow(gear: ValidCog, links: number): HTMLElement {
    const { chainring, cog, ratio, chainstay, chainstayWeared } = gear;
    const development = (ratio * 2 * Math.PI * this.wheelRadius()) / 1000;
    const speed = (development * CADENCE * 60) / 1000;
    const both = gear.skidPatchesAmbidextrous;
    const skids = rateSkids(both);
    const row = create(
      "button",
      { type: "button", className: "gear", title: "Put it on the bike" },
      create("strong", {}, `${chainring}×${cog}`),
      create(
        "span",
        {},
        describeRatio(ratio),
        create(
          "small",
          {},
          `${ratio.toFixed(2)} · ${development.toFixed(1)} m per turn · ${speed.toFixed(0)} km/h at ${CADENCE} rpm`,
        ),
      ),
      create("span", { className: `skids ${skids.rating}` }, skids.text),
      this.slot(chainstay, chainstayWeared),
    );
    if (gear.skidPatchesSingleLegged !== both) {
      row.children[2].append(
        create(
          "small",
          {},
          `${gear.skidPatchesSingleLegged} with the same foot forward`,
        ),
      );
    }
    row.addEventListener("click", () => {
      this.results.querySelector(".applied")?.classList.remove("applied");
      row.classList.add("applied");
      this.apply({
        chainring,
        sprocket: cog,
        links,
        chainstay: Math.round(chainstay * 100) / 100,
      });
    });
    return row;
  }

  /** Where the axle is in its slot, and how far it goes as the chain wears */
  private slot(chainstay: number, worn: number): HTMLElement {
    const { csMin, csMax } = this.inputs!;
    const length = csMax - csMin || 1;
    const percent = (v: number) => (100 * (v - csMin)) / length;
    const axle = create("i");
    axle.style.left = `${percent(chainstay)}%`;
    axle.style.width = `${percent(worn) - percent(chainstay)}%`;
    return create(
      "span",
      { className: "slot" },
      create("span", { className: "track" }, axle),
      create(
        "small",
        {},
        `Axle ${(chainstay - csMin).toFixed(0)} mm from the front, ${(worn - csMin).toFixed(0)} with a worn chain`,
      ),
    );
  }
}
