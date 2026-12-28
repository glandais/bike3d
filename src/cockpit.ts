import type { BikeStyle } from "./geometry.ts";
import type { BikeModel } from "./state.ts";

/* Stem and bar of a bike: their sizes, and what each frame accepts */

/** drop, flat: a stem with a bar; integrated: both in one piece of carbon */
export type CockpitKind = "drop" | "flat" | "integrated";

export interface BarSizes {
  /**
   * Between the middles of the tube, where the levers are; without them at the
   * front of the bend. A flat bar is measured from end to end, mm
   */
  barWidth: number;
  /** From the tops to the front of the bend, mm; 0 on a flat bar */
  barReach: number;
  /** Of the drops, outwards, in degrees */
  barFlare: number;
}

export interface Cockpit extends BarSizes {
  kind: CockpitKind;
  /** Height of the spacers under the stem, mm */
  spacers: number;
  /** From the steerer to the bar, mm */
  stemLength: number;
  /** From the square to the steerer, upwards, in degrees */
  stemAngle: number;
}

export type CockpitSize = Exclude<keyof Cockpit, "kind">;
export type Limits = readonly [min: number, max: number, step: number];

export interface CockpitRules {
  /** The one of the bike */
  usual: Readonly<Cockpit>;
  kinds: readonly CockpitKind[];
  /** Tallest stack of spacers, mm: 0 when there cannot be any */
  spacers: number;
  length: Limits;
  angle: Limits;
  /** quill: it goes into the steerer; own: only made for this frame */
  stem: "any" | "quill" | "own";
}

/** Bars which can replace the one of a bike */
export const DROP_SIZES: BarSizes = {
  barWidth: 418,
  barReach: 70,
  barFlare: 5,
};
export const FLAT_SIZES: BarSizes = {
  barWidth: 600,
  barReach: 0,
  barFlare: 0,
};
export const INTEGRATED_SIZES: BarSizes = {
  barWidth: 410,
  barReach: 72,
  barFlare: 5,
};
/** One piece: its angle cannot be chosen */
const INTEGRATED_ANGLE = -8;

const ALL: CockpitKind[] = ["drop", "flat", "integrated"];
/** The cables stay outside: nothing goes through a one-piece cockpit */
const STEEL: CockpitKind[] = ["drop", "flat"];

const rules = (
  [spacers, most]: [usual: number, most: number],
  [stemLength, stemAngle]: [number, number],
  [barWidth, barReach, barFlare]: [number, number, number],
  kinds = ALL,
  more: Partial<CockpitRules> = {},
): CockpitRules => ({
  usual: {
    kind: barReach ? "drop" : "flat",
    spacers,
    stemLength,
    stemAngle,
    barWidth,
    barReach,
    barFlare,
  },
  kinds,
  spacers: most,
  length: [70, 140, 1],
  angle: [-20, 20, 0.1],
  stem: "any",
  ...more,
});

/**
 * As they are drawn. Specialized publishes the highest stack of the Tarmac and
 * the sizes of the stem of the Venge; the other limits are assumed.
 */
export const COCKPITS: Record<
  Exclude<BikeModel, "custom"> | BikeStyle,
  CockpitRules
> = {
  track: rules([0, 0], [108, -25], [390, 84, 11], STEEL, {
    stem: "quill",
    length: [70, 130, 1],
    angle: [-30, 10, 0.1],
  }),
  road: rules([15, 60], [100, -6], [418, 70, 5]),
  "look-875": rules([0, 40], [104, -7], [384, 67, 10]),
  langster: rules([0, 40], [98, -8], [418, 93, 2]),
  "tipo-pista": rules([0, 40], [112, -8], [408, 84, 1]),
  "big-block": rules([38, 60], [102, -6], [604, 0, 0], STEEL),
  steamroller: rules([33, 60], [115, 5.5], [576, 0, 0], STEEL),
  "tarmac-sl8": rules([0, 35], [96, -6], [410, 82, 4]),
  venge: rules([0, 30], [108, -6], [416, 87, 4], ["drop"], {
    stem: "own",
    length: [80, 140, 1],
    angle: [-12, -6, 6],
  }),
  scultura: rules([0, 40], [103, -6], [412, 80, 5]),
  teammachine: rules([0, 30], [101, -8], [412, 84, 5]),
  pacer: rules([34, 60], [107, -5.6], [412, 77, 6], STEEL),
};

export const cockpitRules = (
  style: BikeStyle,
  model: BikeModel,
): CockpitRules => COCKPITS[model === "custom" ? style : model];

/** The cockpit of a bike at first, or with another kind of bar */
export function usualCockpit(
  style: BikeStyle,
  model: BikeModel,
  kind?: CockpitKind,
): Cockpit {
  const { usual } = cockpitRules(style, model);
  if (!kind || kind === usual.kind) return { ...usual };
  if (kind === "flat") return { ...usual, kind, ...FLAT_SIZES };
  if (kind === "drop") return { ...usual, kind, ...DROP_SIZES };
  return { ...usual, kind, stemAngle: INTEGRATED_ANGLE, ...INTEGRATED_SIZES };
}

/** Another kind of bar at the same place, as much as possible */
export function changeKind(
  style: BikeStyle,
  model: BikeModel,
  { kind: before, spacers, stemLength, stemAngle }: Cockpit,
  kind: CockpitKind,
): Cockpit {
  const next = usualCockpit(style, model, kind);
  const free = before !== "integrated" && kind !== "integrated";
  return {
    ...next,
    spacers,
    stemLength,
    stemAngle: free ? stemAngle : next.stemAngle,
  };
}

/** What can be chosen; the same minimum and maximum when nothing can */
export function cockpitLimits(
  style: BikeStyle,
  model: BikeModel,
  { kind }: Pick<Cockpit, "kind">,
): Record<CockpitSize, Limits> {
  const { spacers, length, angle } = cockpitRules(style, model);
  const flat = kind === "flat";
  return {
    spacers: [0, spacers, 1],
    stemLength: length,
    stemAngle:
      kind === "integrated" ? [INTEGRATED_ANGLE, INTEGRATED_ANGLE, 1] : angle,
    barWidth: flat ? [480, 800, 2] : [340, 480, 2],
    barReach: flat ? [0, 0, 1] : [60, 110, 1],
    barFlare: flat ? [0, 0, 1] : [0, 25, 1],
  };
}
