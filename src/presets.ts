import { usualCockpit } from "./cockpit.ts";
import type { RoadDrivetrain } from "./groupsets.ts";
import type { BikeStyle, GeometryParams } from "./geometry.ts";
import {
  createState,
  type AxleSlot,
  type BikeModel,
  type RoadState,
  type State,
} from "./state.ts";
import { usualSaddleHeight } from "./saddle.ts";
import { calculateChainstay } from "./finder/finder.ts";
import type { Texts } from "./i18n/i18n.ts";

export interface Preset {
  name: string;
  kind: keyof Texts["presets"]["kinds"];
  size: string;
  year: number;
  style: BikeStyle;
  params: Readonly<GeometryParams>;
  /** Drawn like the real one, with its paint; otherwise as the custom bike */
  model?: BikeModel;
  paint?: string;
  /** Track ends, when they are known */
  slot?: Readonly<AxleSlot>;
  /** Teeth, on a track bike */
  chainring?: number;
  sprocket?: number;
  /** The closest one in the list of groupsets, on a road bike */
  drivetrain?: RoadDrivetrain;
  /** The gear it is shown in at first, on a road bike */
  gear?: Readonly<Pick<RoadState, "ring" | "cog">>;
}

/**
 * Real bikes, from their published charts (makers, shops, bikeinsights.com).
 * No chart gives the stack of the lower headset: it is deduced from the length
 * of the head tube. Forks measured along the steering axis were converted to
 * the straight line. The cranks of both Surly are assumed.
 */
export const PRESETS: readonly Preset[] = [
  {
    name: "Look 875 Madison RS",
    kind: "velodrome",
    size: "M",
    year: 2020,
    style: "track",
    model: "look-875",
    paint: "#08090b",
    // Its published chainstay is with the axle at the front, from photos
    slot: { min: 380, max: 422 },
    chainring: 50,
    sprocket: 15,
    params: {
      stack: 510,
      reach: 410,
      chainStay: 380,
      bbDrop: 50,
      seattubeCT: 550,
      seattubeAngle: 73.5,
      headtubeAngle: 73,
      forkLength: 370.5,
      forkOffset: 43,
      lowerHeadset: 0.2,
      tireWidth: 23,
      crankLength: 170,
    },
  },
  {
    name: "Specialized Langster",
    kind: "aluminium",
    size: "54",
    year: 2016,
    style: "track",
    model: "langster",
    paint: "#c4121a",
    slot: { min: 391, max: 413 },
    chainring: 48,
    sprocket: 17,
    params: {
      stack: 517,
      reach: 390,
      chainStay: 395,
      bbDrop: 53,
      seattubeCT: 500,
      seattubeAngle: 74,
      headtubeAngle: 73,
      forkLength: 371.7,
      forkOffset: 45,
      lowerHeadset: 0,
      tireWidth: 23,
      crankLength: 167.5,
    },
  },
  {
    name: "Cinelli Tipo Pista",
    kind: "street",
    size: "M",
    year: 2018,
    style: "track",
    model: "tipo-pista",
    paint: "#bcc1c5",
    slot: { min: 391, max: 413 },
    chainring: 48,
    sprocket: 17,
    params: {
      stack: 542,
      reach: 400,
      chainStay: 392,
      bbDrop: 55,
      seattubeCT: 530,
      seattubeAngle: 74.4,
      headtubeAngle: 73.5,
      forkLength: 368.7,
      forkOffset: 35,
      lowerHeadset: 1.3,
      tireWidth: 25,
      crankLength: 165,
    },
  },
  {
    name: "All-City Big Block",
    kind: "steel",
    size: "55",
    year: 2021,
    style: "track",
    model: "big-block",
    paint: "#0c0d0f",
    slot: { min: 390, max: 414 },
    chainring: 46,
    sprocket: 17,
    params: {
      stack: 567,
      reach: 408,
      chainStay: 396,
      bbDrop: 58,
      seattubeCT: 550,
      seattubeAngle: 74.5,
      headtubeAngle: 74.5,
      forkLength: 375,
      forkOffset: 32,
      lowerHeadset: 13.5,
      tireWidth: 28,
      crankLength: 165,
    },
  },
  {
    name: "Surly Steamroller",
    kind: "allRound",
    size: "56",
    year: 2018,
    style: "track",
    model: "steamroller",
    paint: "#c49b04",
    slot: { min: 398, max: 422 },
    chainring: 45,
    sprocket: 18,
    params: {
      stack: 558.8,
      reach: 402.3,
      chainStay: 398,
      bbDrop: 70,
      seattubeCT: 560,
      seattubeAngle: 73.5,
      headtubeAngle: 73.5,
      forkLength: 375,
      forkOffset: 38,
      lowerHeadset: 12,
      tireWidth: 32,
      crankLength: 170,
    },
  },
  {
    name: "Specialized Tarmac SL8",
    kind: "race",
    size: "54",
    year: 2024,
    style: "road",
    model: "tarmac-sl8",
    paint: "#5c5a56",
    drivetrain: { groupset: "sram-red", rings: 4, cassette: "10-28" },
    // 54 × 12
    gear: { ring: 1, cog: 2 },
    params: {
      stack: 544,
      reach: 384,
      chainStay: 410,
      bbDrop: 72,
      seattubeCT: 473,
      seattubeAngle: 74,
      headtubeAngle: 73,
      forkLength: 372.6,
      forkOffset: 44,
      lowerHeadset: 0,
      tireWidth: 26,
      crankLength: 172.5,
    },
  },
  {
    name: "Specialized Venge",
    kind: "aero",
    size: "54",
    year: 2020,
    style: "road",
    model: "venge",
    paint: "#d2d7de",
    drivetrain: { groupset: "shimano-dura-ace", rings: 2, cassette: "11-28" },
    // 54 × 12
    gear: { ring: 1, cog: 1 },
    params: {
      stack: 534,
      reach: 387,
      chainStay: 410,
      bbDrop: 72,
      seattubeCT: 495,
      seattubeAngle: 74,
      headtubeAngle: 73,
      forkLength: 365.7,
      forkOffset: 44,
      lowerHeadset: 0.5,
      tireWidth: 26,
      crankLength: 172.5,
    },
  },
  {
    name: "Merida Scultura Endurance",
    kind: "endurance",
    size: "M",
    year: 2025,
    style: "road",
    model: "scultura",
    paint: "#b5782d",
    drivetrain: { groupset: "shimano-105", rings: 0, cassette: "11-36" },
    params: {
      stack: 584,
      reach: 380,
      chainStay: 418,
      bbDrop: 66,
      seattubeCT: 510,
      seattubeAngle: 73.5,
      headtubeAngle: 73,
      forkLength: 383,
      forkOffset: 47.7,
      lowerHeadset: 0,
      tireWidth: 32,
      crankLength: 170,
    },
  },
  {
    name: "BMC Teammachine SLR",
    kind: "climbing",
    size: "54",
    year: 2023,
    style: "road",
    model: "teammachine",
    paint: "#dedad0",
    drivetrain: { groupset: "shimano-105", rings: 0, cassette: "11-34" },
    params: {
      stack: 550,
      reach: 386,
      chainStay: 410,
      bbDrop: 69,
      seattubeCT: 504,
      seattubeAngle: 73.5,
      headtubeAngle: 72.3,
      forkLength: 368,
      forkOffset: 43,
      lowerHeadset: 8.1,
      tireWidth: 25,
      crankLength: 172.5,
    },
  },
  {
    name: "Surly Pacer",
    kind: "steel",
    size: "56",
    year: 2017,
    style: "road",
    model: "pacer",
    paint: "#a90f18",
    drivetrain: { groupset: "shimano-tiagra", rings: 0, cassette: "12-28" },
    params: {
      stack: 556,
      reach: 395,
      chainStay: 415,
      bbDrop: 72,
      seattubeCT: 560,
      seattubeAngle: 73,
      headtubeAngle: 73,
      forkLength: 376,
      forkOffset: 45,
      lowerHeadset: 10.6,
      tireWidth: 28,
      crankLength: 172.5,
    },
  },
];

/**
 * Track ends around the published chainstay. Their length is not published: this
 * is the usual one.
 */
export const slotAround = (chainstay: number) => ({
  min: Math.round(chainstay) - 8,
  max: Math.round(chainstay) + 12,
});

/** Chains which can be chosen, in links */
export const MIN_LINKS = 80;
export const MAX_LINKS = 130;

export interface ChainFit {
  links: number;
  chainstay: number;
}

/** Chainstay for a tensioned chain, to 1/100 mm; wear: 0.01 for 1% */
export function tightChainstay(
  chainring: number,
  sprocket: number,
  links: number,
  wear: number,
): number | null {
  const tight = calculateChainstay(chainring, sprocket, links, wear);
  return tight && Math.round(tight * 100) / 100;
}

/**
 * Chain and place of the wheel which give the right tension within the track
 * ends. The chain is kept when sliding the wheel is enough. Otherwise it gets
 * the even number of links which moves the wheel the least, or a half link when
 * the track ends are too short for that. Null when nothing fits.
 */
export function tightenChain(
  {
    chainring,
    sprocket,
    links,
    wear,
  }: Record<"chainring" | "sprocket" | "links" | "wear", number>,
  slot: Readonly<AxleSlot>,
  chainstay: number,
): ChainFit | null {
  const fit = (links: number): ChainFit | null => {
    const tight = tightChainstay(chainring, sprocket, links, wear);
    return tight !== null && tight >= slot.min && tight <= slot.max
      ? { links, chainstay: tight }
      : null;
  };
  const closest = (first: number): ChainFit | null => {
    let best: ChainFit | null = null;
    for (let links = first; links <= MAX_LINKS; links += 2) {
      const found = fit(links);
      if (!found) continue;
      const move = Math.abs(found.chainstay - chainstay);
      if (!best || move < Math.abs(best.chainstay - chainstay)) best = found;
    }
    return best;
  };
  return fit(links) ?? closest(MIN_LINKS) ?? closest(MIN_LINKS + 1);
}

/**
 * Even number of links whose tensioned chain is the closest to a chainstay, and
 * the chainstay it gives: the wheel slides in the track ends.
 */
export function fitChain(
  chainring: number,
  sprocket: number,
  chainstay: number,
): ChainFit {
  let best = { links: 0, chainstay: Infinity };
  for (let links = MIN_LINKS; links <= MAX_LINKS; links += 2) {
    const fitted = calculateChainstay(chainring, sprocket, links, 0);
    if (
      fitted !== null &&
      Math.abs(fitted - chainstay) < Math.abs(best.chainstay - chainstay)
    ) {
      best = { links, chainstay: Math.round(fitted * 100) / 100 };
    }
  }
  return best;
}

/** The state with a real bike and its drivetrain, or with the custom ones */
export function startState(style: BikeStyle, preset?: Preset): State {
  const state = createState(style);
  if (preset) putPreset(state, preset);
  return state;
}

/** The real bike of each style which is shown at first */
const FIRST_BIKES: Record<BikeStyle, string> = {
  track: "Look 875 Madison RS",
  road: "Specialized Tarmac SL8",
};

/** The state when the page is opened without a link, or after a reset */
export function defaultState(style: BikeStyle = "track"): State {
  const state = createState(style);
  for (const name of Object.values(FIRST_BIKES)) {
    putPreset(state, PRESETS.find((p) => p.name === name)!);
  }
  return state;
}

/** Puts a real bike and its drivetrain; the bike of the other style stays */
export function putPreset(state: State, preset: Preset): void {
  const bike = state.bikes[preset.style];
  const { params, paint = bike.paint, model = "custom" } = preset;
  Object.assign(bike, {
    model,
    paint,
    params: { ...params },
    cockpit: usualCockpit(preset.style, model),
    parts: {},
    saddleHeight: usualSaddleHeight(preset.style, model),
    preset: preset.name,
  });
  if (preset.chainring && preset.sprocket) {
    const { chainring, sprocket, slot } = preset;
    const { links, chainstay } = fitChain(
      chainring,
      sprocket,
      slot ? (slot.min + slot.max) / 2 : params.chainStay,
    );
    Object.assign(state, { chainring, sprocket, links, wear: 0 });
    bike.params.chainStay = chainstay;
    state.slot = slot ? { ...slot } : slotAround(params.chainStay);
  }
  if (preset.drivetrain) {
    const { ring, cog } = createState().road;
    delete state.road.crankset;
    delete state.road.derailleur;
    Object.assign(state.road, preset.drivetrain, preset.gear ?? { ring, cog });
  }
}
