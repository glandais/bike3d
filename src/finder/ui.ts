import { create } from "../ui/controls.ts";
import { findChainringCombos } from "./finder.ts";
import type { ChainringsCombo, FinderInputs, ValidCog } from "./types.ts";

const MAX_RESULTS = 100;

type RangeName = "cs" | "ratio" | "cog" | "chainring" | "chainLinks";

interface RangeConfig {
  name: RangeName;
  label: string;
  /** Limits of the inputs */
  min: number;
  max: number;
  step: number;
  /** Default values */
  from: number;
  to: number;
}

const RANGES: RangeConfig[] = [
  {
    name: "cs",
    label: "Chainstay (mm)",
    min: 350,
    max: 450,
    step: 1,
    from: 381,
    to: 396,
  },
  {
    name: "ratio",
    label: "Target ratio",
    min: 1.5,
    max: 5,
    step: 0.1,
    from: 2.6,
    to: 3.4,
  },
  {
    name: "cog",
    label: "Sprocket teeth",
    min: 10,
    max: 25,
    step: 1,
    from: 13,
    to: 21,
  },
  {
    name: "chainring",
    label: "Chainring teeth",
    min: 28,
    max: 70,
    step: 1,
    from: 46,
    to: 55,
  },
  {
    name: "chainLinks",
    label: "Chain links",
    min: 80,
    max: 130,
    step: 1,
    from: 80,
    to: 130,
  },
];

const COLUMNS: [string, string][] = [
  ["Chainrings", ""],
  ["Links", ""],
  ["Ratios", ""],
  ["Score", ""],
  ["Cov", "Coverage: how much of the target ratio range is achieved"],
  ["Cnt", "Count: number of available ratios (log scale)"],
  ["Even", "Evenness: how evenly spaced the ratios are"],
  ["Reuse", "Reusability: sprockets shared across chainrings"],
  ["Gap", "Largest gap between two ratios"],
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
  private readonly wear = create("input", { type: "number", value: "0.75" });
  private readonly count = create("select");
  private readonly results = create("div", { className: "results" });

  constructor(element: HTMLElement, apply: (found: FoundDrivetrain) => void) {
    this.element = element;
    this.apply = apply;

    const form = create("form");
    for (const { name, label, min, max, step, from, to } of RANGES) {
      const input = (value: number, end: string) => {
        const field = create("input", { type: "number", required: true });
        Object.assign(field, { min, max, step, value });
        field.setAttribute("aria-label", `${label}, ${end}`);
        return field;
      };
      const inputs: [HTMLInputElement, HTMLInputElement] = [
        input(from, "min"),
        input(to, "max"),
      ];
      this.ranges.set(name, inputs);
      form.append(
        create("span", {}, label),
        create("span", {}, inputs[0], " to ", inputs[1]),
      );
    }
    Object.assign(this.wear, { min: 0, max: 2, step: 0.05, required: true });
    for (const n of [1, 2, 3]) this.count.add(new Option(String(n)));
    this.count.value = "2";
    const row = (label: string, field: HTMLElement) =>
      form.append(create("label", { className: "row" }, label, field));
    row("Max chain wear (%)", this.wear);
    row("Number of chainrings", this.count);
    row("Half links (odd link counts)", this.halfLink);
    form.append(
      create("button", { type: "submit", className: "primary" }, "Find"),
    );
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      this.search();
    });

    const close = create("button", { type: "button", textContent: "×" });
    close.setAttribute("aria-label", "Close");
    close.addEventListener("click", () => this.toggle(false));
    element.append(
      create("header", {}, create("h2", {}, "Chainring finder"), close),
      form,
      this.results,
    );
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") this.toggle(false);
    });
  }

  toggle(open = this.element.hidden === true): void {
    this.element.hidden = !open;
    if (open && !this.results.hasChildNodes()) this.search();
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
    const combos = findChainringCombos(this.getInputs());
    if (!combos.length) {
      this.message("No valid combination. Try wider ranges.");
      return;
    }
    const head = create(
      "tr",
      {},
      ...COLUMNS.map(([name, title]) => create("th", { title }, name)),
    );
    const table = create("table", {}, create("thead", {}, head));
    for (const combo of combos.slice(0, MAX_RESULTS)) {
      table.append(this.comboRows(combo));
    }
    this.results.replaceChildren(table);
    if (combos.length > MAX_RESULTS) {
      this.results.append(
        create("p", {}, `Best ${MAX_RESULTS} of ${combos.length} results`),
      );
    }
  }

  private message(text: string): void {
    this.results.replaceChildren(create("p", {}, text));
  }

  /** One line, and its sprockets once opened */
  private comboRows(combo: ChainringsCombo): HTMLElement {
    const percent = (v: number) => (v * 100).toFixed(0) + "%";
    const ratios = combo.allCogs
      .filter((c) => c.ratioValid)
      .map((c) => c.ratio);
    const from = Math.min(...ratios).toFixed(2);
    const to = Math.max(...ratios).toFixed(2);
    const toggle = create("button", { type: "button", className: "toggle" });
    toggle.textContent = combo.chainrings.join(", ") + "T";
    toggle.setAttribute("aria-expanded", "false");
    const row = create(
      "tr",
      { className: "combo" },
      create("td", {}, toggle),
      ...[
        String(combo.chainLinks),
        `${combo.ratioCount} (${from} – ${to})`,
        percent(combo.score),
        percent(combo.coverageScore),
        percent(combo.countScore),
        percent(combo.evennessScore),
        percent(combo.reusabilityScore),
        combo.maxGap.toFixed(2),
      ].map((text) => create("td", {}, text)),
    );
    const body = create("tbody", {}, row);
    row.addEventListener("click", () => {
      const open = body.classList.toggle("open");
      toggle.setAttribute("aria-expanded", String(open));
      if (!open) {
        body.replaceChildren(row);
        return;
      }
      for (const cog of combo.allCogs) {
        body.append(this.cogRow(cog, combo.chainLinks));
      }
    });
    return body;
  }

  private cogRow(cog: ValidCog, links: number): HTMLElement {
    const { chainring, chainstay } = cog;
    const button = create("button", {
      type: "button",
      className: cog.ratioValid ? "cog" : "cog outside",
      title: cog.ratioValid ? "" : "Outside the target ratios",
    });
    button.textContent = [
      `${chainring} × ${cog.cog}`,
      `ratio ${cog.ratio.toFixed(2)}`,
      `chainstay ${chainstay.toFixed(1)} mm, worn ${cog.chainstayWeared.toFixed(1)}`,
      `skids ${cog.skidPatchesSingleLegged} / ${cog.skidPatchesAmbidextrous}`,
    ].join(" · ");
    button.addEventListener("click", () => {
      this.results.querySelector(".applied")?.classList.remove("applied");
      button.classList.add("applied");
      this.apply({
        chainring,
        sprocket: cog.cog,
        links,
        chainstay: Math.round(chainstay * 100) / 100,
      });
    });
    return create("tr", {}, create("td", { colSpan: COLUMNS.length }, button));
  }
}
