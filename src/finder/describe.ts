import { decimal, t } from "../i18n/i18n.ts";
import type { ChainringsCombo, FinderInputs, ValidCog } from "./types.ts";

/* Puts the numbers of the finder in the words of a fixed gear rider */

export function describeRatio(ratio: number): string {
  if (ratio < 2.3) return t.ratios.veryLight;
  if (ratio < 2.65) return t.ratios.light;
  if (ratio < 2.95) return t.ratios.allRound;
  if (ratio < 3.25) return t.ratios.fast;
  if (ratio < 3.6) return t.ratios.big;
  return t.ratios.huge;
}

export type Rating = "good" | "fair" | "bad";

/** A skid always wears the same spots of the tire: the more, the better */
export function rateSkids(patches: number): { rating: Rating; text: string } {
  const spots = t.skids.spots(patches);
  if (patches <= 3) return { rating: "bad", text: t.skids.bad(spots) };
  if (patches <= 8) return { rating: "fair", text: spots };
  return { rating: "good", text: t.skids.good(spots) };
}

/** Sprockets of the wanted gears, smallest first */
export const sprocketsOf = (combo: ChainringsCombo): number[] =>
  [
    ...new Set(combo.allCogs.filter((c) => c.ratioValid).map((c) => c.cog)),
  ].sort((a, b) => a - b);

export const wantedGears = (combo: ChainringsCombo): ValidCog[] =>
  combo.allCogs.filter((c) => c.ratioValid).sort((a, b) => a.ratio - b.ratio);

export interface Remark {
  good: boolean;
  text: string;
}

/** What is good and what is not in a set of parts */
export function remarksOn(
  combo: ChainringsCombo,
  inputs: FinderInputs,
): Remark[] {
  const remarks: Remark[] = [];
  const good = (text: string) => remarks.push({ good: true, text });
  const bad = (text: string) => remarks.push({ good: false, text });
  const gears = wantedGears(combo);

  if (gears.length === 1) {
    bad(t.remarks.single);
  } else if (combo.coverageScore >= 0.85) {
    good(t.remarks.covers);
  } else {
    const [first, last] = [gears[0].ratio, gears[gears.length - 1].ratio];
    if (first - inputs.ratioMin > inputs.ratioMax - last) {
      bad(t.remarks.noLighter(decimal(first, 2)));
    } else {
      bad(t.remarks.noBigger(decimal(last, 2)));
    }
  }

  // One tooth more at the back is a step of 5 to 7%
  let step = 0;
  let from = gears[0];
  let to = gears[0];
  for (let i = 1; i < gears.length; i++) {
    const change = gears[i].ratio / gears[i - 1].ratio - 1;
    if (change > step) [step, from, to] = [change, gears[i - 1], gears[i]];
  }
  const name = (c: ValidCog) => `${c.chainring}×${c.cog}`;
  if (step > 0.1) {
    bad(t.remarks.jump(name(from), name(to)));
  } else if (gears.length > 2 && combo.evennessScore >= 0.7) {
    good(t.remarks.regular);
  }

  const twins = gears.filter((c, i) =>
    gears.some((other, j) => j < i && c.ratio / other.ratio < 1.015),
  ).length;
  if (twins) {
    bad(twins === 1 ? t.remarks.twins : t.remarks.severalTwins);
  }

  if (combo.chainrings.length > 1 && combo.reusabilityScore >= 0.5) {
    good(t.remarks.reusable);
  }
  const kind = gears.filter((c) => c.skidPatchesAmbidextrous > 8).length;
  if (kind === gears.length) good(t.remarks.kind);
  const harsh = gears.filter((c) => c.skidPatchesAmbidextrous <= 3);
  if (harsh.length) {
    bad(t.remarks.harsh(harsh.map(name).join(", ")));
  }
  return remarks;
}

export type Order = "best" | "gears" | "parts" | "skids";

export const ORDERS: readonly Order[] = ["best", "gears", "parts", "skids"];

const parts = (combo: ChainringsCombo) =>
  combo.chainrings.length + sprocketsOf(combo).length;

/** Average number of skid spots, a lot of them not being much better */
function skids(combo: ChainringsCombo): number {
  const gears = wantedGears(combo);
  const total = gears.reduce(
    (sum, c) => sum + Math.min(c.skidPatchesAmbidextrous, 16),
    0,
  );
  return total / gears.length;
}

/** The combos come with the best score first, which decides between equals */
export function sortCombos(
  combos: ChainringsCombo[],
  order: Order,
): ChainringsCombo[] {
  const sorted = [...combos];
  // A lonely gear needs few parts, but it is not what is asked for
  const several = (c: ChainringsCombo) => (c.ratioCount > 1 ? 0 : 1);
  if (order === "gears") sorted.sort((a, b) => b.ratioCount - a.ratioCount);
  if (order === "parts") {
    sorted.sort((a, b) => several(a) - several(b) || parts(a) - parts(b));
  }
  if (order === "skids") {
    sorted.sort((a, b) => several(a) - several(b) || skids(b) - skids(a));
  }
  return sorted;
}
