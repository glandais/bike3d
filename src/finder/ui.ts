import { decimal, onLanguage, t } from "../i18n/i18n.ts";
import { byId, create, fieldName } from "../ui/controls.ts";
import { explainButton } from "../ui/explain.ts";
import { isDialogOpen } from "../ui/keys.ts";
import { live } from "../ui/texts.ts";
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
  /** Limits of the inputs */
  min: number;
  max: number;
  step: number;
}

const RANGES: RangeConfig[] = [
  {
    name: "cs",
    min: 350,
    max: 450,
    step: 1,
  },
  {
    name: "ratio",
    min: 1.5,
    max: 5,
    step: 0.1,
  },
  {
    name: "cog",
    min: 10,
    max: 25,
    step: 1,
  },
  {
    name: "chainring",
    min: 28,
    max: 70,
    step: 1,
  },
  {
    name: "chainLinks",
    min: 80,
    max: 130,
    step: 1,
  },
];

const gearName = (chainring: number, sprocket: number, links: number) =>
  `${chainring}×${sprocket}, ${links}`;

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
  private readonly resultsHelp = explainButton(
    () => t.finder.results,
    () => t.about.finder.results,
  );
  private readonly orderHelp = explainButton(
    () => t.finder.sortBy,
    () => t.about.finder.order,
  );
  private readonly wheelRadius: () => number;
  private inputs: FinderInputs | null = null;
  private combos: ChainringsCombo[] = [];
  /** The gear of the bike */
  private mounted = "";
  /** Shows the results again, in another language */
  private render = () => {};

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
    for (const { name, min, max, step } of RANGES) {
      const input = (end: "min" | "max") => {
        const field = create("input", {
          type: "number",
          id: `finder-${name}-${end}`,
          required: true,
        });
        Object.assign(field, { min, max, step });
        onLanguage(() =>
          field.setAttribute(
            "aria-label",
            `${t.finder.ranges[name]}, ${t.finder[end]}`,
          ),
        );
        return field;
      };
      const inputs: [HTMLInputElement, HTMLInputElement] = [
        input("min"),
        input("max"),
      ];
      this.ranges.set(name, inputs);
      form.append(
        fieldName(
          inputs[0].id,
          () => t.finder.ranges[name],
          () => t.about.finder[name],
        ),
        create(
          "span",
          {},
          inputs[0],
          live(() => ` ${t.finder.to} `),
          inputs[1],
        ),
      );
    }
    Object.assign(this.wear, { min: 0, max: 2, step: 0.05, required: true });
    for (const n of [1, 2, 3]) this.count.add(new Option(String(n)));
    for (const key of ["wear", "count", "halfLink"] as const) {
      const field = this[key];
      field.id = `finder-${key}`;
      form.append(
        fieldName(
          field.id,
          () => t.finder[key],
          () => t.about.finder[key],
        ),
        field,
      );
    }
    form.append(
      create(
        "button",
        { type: "submit", className: "primary" },
        live(() => t.finder.find),
      ),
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

    const close = create("button", {
      type: "button",
      className: "icon-button",
      textContent: "×",
    });
    onLanguage(() => close.setAttribute("aria-label", t.close));
    close.addEventListener("click", () => this.toggle(false));
    element.append(
      create(
        "header",
        {},
        create(
          "h2",
          {},
          live(() => t.finder.title),
        ),
        close,
      ),
      create(
        "p",
        { className: "intro" },
        live(() => t.finder.intro),
      ),
      this.criteria,
      this.results,
    );
    this.criteria.append(
      create(
        "summary",
        {},
        live(() => t.finder.criteria),
      ),
      form,
    );
    for (const value of ORDERS) {
      this.order.append(
        create(
          "option",
          { value },
          live(() => t.finder.orders[value]),
        ),
      );
    }
    this.wishes = createFinderState().wishes;
    this.order.addEventListener("change", () => this.show(PAGE));
    onLanguage(() => {
      if (this.results.hasChildNodes()) this.render();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key !== "Escape" || e.defaultPrevented || isDialogOpen()) return;
      this.toggle(false);
    });
  }

  toggle(open = this.element.hidden === true): void {
    const { element } = this;
    const focused = element.contains(document.activeElement);
    element.hidden = !open;
    // Once the settings are back, on a small screen
    if (!open && focused) setTimeout(() => byId("open-finder").focus());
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

  /** Marks the gear which is on the bike */
  setMounted(chainring: number, sprocket: number, links: number): void {
    this.mounted = gearName(chainring, sprocket, links);
    for (const row of this.results.querySelectorAll<HTMLElement>(".gear")) {
      const mounted = row.dataset.gear === this.mounted;
      row.setAttribute("aria-pressed", String(mounted));
    }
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
      this.message(() =>
        t.finder.reversed(
          reversed.map(({ name }) => t.finder.ranges[name]).join(", "),
        ),
      );
      return;
    }
    this.inputs = this.getInputs();
    this.combos = findChainringCombos(this.inputs);
    if (!this.combos.length) {
      this.message(() => t.finder.nothing);
      return;
    }
    this.criteria.open = false;
    this.show(PAGE);
  }

  private message(text: () => string): void {
    this.render = () => this.message(text);
    this.results.replaceChildren(create("p", {}, text()));
  }

  private show(count: number): void {
    this.render = () => this.show(count);
    const combos = sortCombos(this.combos, this.order.value as Order);
    const sort = create("label", {}, t.finder.sortBy, this.order);
    this.results.replaceChildren(
      create(
        "p",
        { className: "row" },
        create("span", {}, t.finder.sets(combos.length), this.resultsHelp),
        create("span", {}, sort, this.orderHelp),
      ),
      ...combos.slice(0, count).map((c, i) => this.card(c, i === 0)),
    );
    if (combos.length > count) {
      const more = create("button", { type: "button" }, t.finder.more);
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
        ? t.finder.oneGear(decimal(lightest.ratio, 2))
        : t.finder.gears(
            gears.length,
            decimal(lightest.ratio, 2),
            decimal(biggest.ratio, 2),
          );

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
          t.finder.parts(
            combo.chainrings,
            sprocketsOf(combo),
            combo.chainLinks,
          ),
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
        create("p", {}, t.finder.others),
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
      { type: "button", className: "gear", title: t.finder.apply },
      create("strong", {}, `${chainring}×${cog}`),
      create(
        "span",
        {},
        describeRatio(ratio),
        create(
          "small",
          {},
          t.finder.gear(
            decimal(ratio, 2),
            decimal(development, 1),
            speed.toFixed(0),
            CADENCE,
          ),
        ),
      ),
      create("span", { className: `skids ${skids.rating}` }, skids.text),
      this.slot(chainstay, chainstayWeared),
    );
    if (gear.skidPatchesSingleLegged !== both) {
      row.children[2].append(
        create("small", {}, t.finder.sameFoot(gear.skidPatchesSingleLegged)),
      );
    }
    row.dataset.gear = gearName(chainring, cog, links);
    row.setAttribute("aria-pressed", String(row.dataset.gear === this.mounted));
    row.addEventListener("click", () => {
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
        t.finder.axle(
          (chainstay - csMin).toFixed(0),
          (worn - csMin).toFixed(0),
        ),
      ),
    );
  }
}
