import {
  COCKPITS,
  FLAT_SIZES,
  INTEGRATED_SIZES,
  changeKind,
  cockpitRules,
  usualCockpit,
  type BarSizes,
  type Cockpit,
  type CockpitKind,
} from "./cockpit.ts";
import type { BikeStyle } from "./geometry.ts";
import type { BikeModel } from "./state.ts";

/*
 * The parts which can be chosen one by one, and what fits together. They are
 * the ones of the known bikes: a part has the name of the bike it comes from,
 * track and road for the ones of the custom bikes.
 */

export type Origin = Exclude<BikeModel, "custom"> | BikeStyle;

/** flat and integrated: the ones which can replace the bar of any bike */
export type BarName = Origin | "flat" | "integrated";
/** rim, disc: the ones of a road bike with these brakes */
export type WheelName = "classic" | "carbon" | "disc" | "rim";
/** On a track bike; the one of a road bike comes with its drivetrain */
export type CranksetName = "classic" | "solid";
/** clipless: for a road shoe; spd: for a gravel or mountain bike shoe */
export type PedalName = "toeclips" | "clipless" | "spd";

export interface Parts {
  stem: Origin;
  bar: BarName;
  seatpost: Origin;
  saddle: Origin;
  wheels: WheelName;
  crankset: CranksetName;
  pedals: PedalName;
}

export type PartSlot = keyof Parts;
export type PartName = Parts[PartSlot];

/** Only the parts which are not the ones of the frame at first */
export type OtherParts = Partial<Parts>;

interface FrameRules {
  /** quill: the stem goes into the steerer; own: only made for this frame */
  steerer: "threadless" | "quill" | "own";
  /** round: 27.2 mm; own: a shape or a diameter which no other frame has */
  post: "round" | "own";
  brakes: "none" | "rim" | "disc";
  /** Carbon wheels, crankset on a disc and clipless pedals at first */
  modern?: boolean;
}

export const FRAMES: Record<Origin, FrameRules> = {
  track: { steerer: "quill", post: "round", brakes: "none" },
  road: { steerer: "threadless", post: "own", brakes: "disc" },
  "look-875": {
    steerer: "threadless",
    post: "own",
    brakes: "none",
    modern: true,
  },
  langster: {
    steerer: "threadless",
    post: "round",
    brakes: "none",
    modern: true,
  },
  "tipo-pista": { steerer: "threadless", post: "round", brakes: "none" },
  "big-block": { steerer: "threadless", post: "round", brakes: "rim" },
  steamroller: { steerer: "threadless", post: "round", brakes: "rim" },
  "tarmac-sl8": { steerer: "own", post: "own", brakes: "disc" },
  venge: { steerer: "own", post: "own", brakes: "disc" },
  scultura: { steerer: "threadless", post: "round", brakes: "disc" },
  teammachine: { steerer: "threadless", post: "own", brakes: "disc" },
  pacer: { steerer: "threadless", post: "round", brakes: "rim" },
};

const ORIGINS = Object.keys(FRAMES) as Origin[];

/** Their foot has the shape of the cover of their frame, or goes into it */
const OWN_STEMS: readonly Origin[] = [
  "track",
  "tarmac-sl8",
  "venge",
  "scultura",
];
/** Track drops: there is no straight part for the levers */
const TRACK_DROPS: readonly BarName[] = [
  "track",
  "look-875",
  "langster",
  "tipo-pista",
];
/** With brake levers, but without shifters */
const FLAT_BARS: readonly BarName[] = ["big-block", "steamroller"];
/** The Venge has the saddle of the Tarmac */
const SADDLES = ORIGINS.filter((name) => name !== "venge");

/** Every part which exists; the links need their order: new ones at the end */
export const CATALOGUE: {
  readonly [S in PartSlot]: readonly Parts[S][];
} = {
  stem: ORIGINS,
  bar: ["flat", "integrated", ...ORIGINS],
  seatpost: ORIGINS,
  saddle: SADDLES,
  wheels: ["classic", "carbon", "disc", "rim"],
  crankset: ["classic", "solid"],
  pedals: ["toeclips", "clipless", "spd"],
};

/** Why a part does not fit a frame: see the texts of the site */
export type Misfit =
  | "quillFrame"
  | "ownStem"
  | "otherStem"
  | "thinClamp"
  | "ownBar"
  | "outsideCables"
  | "noLevers"
  | "noShifters"
  | "ownPost"
  | "otherPost"
  | "noBrakeTrack";

/** It only goes on the frame it comes from */
export const isOwnStem = (name: Origin): boolean => OWN_STEMS.includes(name);

/** Room for the levers of the brakes on a drop bar */
export const hasLevers = (name: BarName): boolean =>
  !TRACK_DROPS.includes(name);

const frameOf = (style: BikeStyle, model: BikeModel): Origin =>
  model === "custom" ? style : model;

export const barKind = (name: BarName): CockpitKind => {
  if (name === "flat" || name === "integrated") return name;
  return COCKPITS[name].usual.kind;
};

/** As the bar is drawn */
export function barSizes(name: BarName): BarSizes {
  if (name === "flat") return FLAT_SIZES;
  if (name === "integrated") return INTEGRATED_SIZES;
  const { barWidth, barReach, barFlare } = COCKPITS[name].usual;
  return { barWidth, barReach, barFlare };
}

/** The parts of a frame at first, with a kind of bar */
export function ownParts(
  style: BikeStyle,
  model: BikeModel,
  kind: CockpitKind = usualCockpit(style, model).kind,
): Parts {
  const frame = frameOf(style, model);
  const { brakes, modern } = FRAMES[frame];
  let bar: BarName = frame;
  if (barKind(frame) !== kind) bar = kind === "drop" ? "road" : kind;
  let wheels: WheelName = modern ? "carbon" : "classic";
  if (style === "road") wheels = brakes === "rim" ? "rim" : "disc";
  return {
    stem: frame,
    bar,
    seatpost: frame,
    saddle: frame === "venge" ? "tarmac-sl8" : frame,
    wheels,
    crankset: modern ? "solid" : "classic",
    pedals: modern || style === "road" ? "clipless" : "toeclips",
  };
}

const CHECKS: {
  [S in PartSlot]: (
    name: Parts[S],
    frame: Origin,
    style: BikeStyle,
  ) => Misfit | null;
} = {
  stem: (name, frame) => {
    if (name === frame) return null;
    const { steerer } = FRAMES[frame];
    if (steerer === "quill") return "quillFrame";
    if (steerer === "own") return "ownStem";
    return isOwnStem(name) ? "otherStem" : null;
  },
  bar: (name, frame, style) => {
    if (name === frame) return null;
    if (name === "track" || (frame === "track" && name !== "flat")) {
      return "thinClamp";
    }
    if (!COCKPITS[frame].kinds.includes(barKind(name))) {
      return frame === "venge" ? "ownBar" : "outsideCables";
    }
    if (frame === "venge") return "ownBar";
    const { brakes } = FRAMES[frame];
    const bare = !hasLevers(name);
    if (brakes !== "none" && bare) return "noLevers";
    if (style === "track" && brakes !== "none" && name === "flat") {
      return "noLevers";
    }
    if (style === "road" && FLAT_BARS.includes(name)) return "noShifters";
    return null;
  },
  seatpost: (name, frame) => {
    if (name === frame) return null;
    if (FRAMES[frame].post === "own") return "ownPost";
    return FRAMES[name].post === "own" ? "otherPost" : null;
  },
  saddle: () => null,
  wheels: (name, frame) =>
    name === "carbon" && FRAMES[frame].brakes === "rim" ? "noBrakeTrack" : null,
  crankset: () => null,
  pedals: () => null,
};

/** null when it fits */
export const misfit = <S extends PartSlot>(
  slot: S,
  name: Parts[S],
  style: BikeStyle,
  model: BikeModel,
): Misfit | null => CHECKS[slot](name, frameOf(style, model), style);

/** Slots whose part can be chosen on a kind of bike */
export function partsFor<S extends PartSlot>(
  slot: S,
  style: BikeStyle,
  model: BikeModel,
): readonly Parts[S][] {
  const own = ownParts(style, model)[slot];
  const all = CATALOGUE[slot].filter((name) => {
    if (slot !== "wheels") return true;
    // Neither the hubs nor the brakes are the same
    return style === "track"
      ? name === "classic" || name === "carbon"
      : name === own;
  });
  // The one of the frame comes first
  return [own, ...all.filter((name) => name !== own)];
}

export interface Fitted {
  model: BikeModel;
  cockpit: Cockpit;
  parts: OtherParts;
}

/** What is on the bike */
export function mountedParts(
  style: BikeStyle,
  {
    model,
    cockpit,
    parts,
  }: Pick<Fitted, "model" | "parts"> & {
    cockpit: Pick<Cockpit, "kind">;
  },
): Parts {
  const { bar } = parts;
  const mounted = { ...ownParts(style, model, cockpit.kind), ...parts };
  // The kind of the cockpit has the last word
  if (bar && barKind(bar) !== cockpit.kind) {
    mounted.bar = ownParts(style, model, cockpit.kind).bar;
  }
  return mounted;
}

/** The same parts, without the ones which the frame has anyway */
export function otherParts(
  style: BikeStyle,
  model: BikeModel,
  kind: CockpitKind,
  mounted: Parts,
): OtherParts {
  const own = ownParts(style, model, kind);
  return Object.fromEntries(
    Object.entries(mounted).filter(
      ([slot, name]) => own[slot as PartSlot] !== name,
    ),
  );
}

/** Puts a part which fits; another bar comes with its own sizes */
export function mountPart<S extends PartSlot>(
  style: BikeStyle,
  bike: Fitted,
  slot: S,
  name: Parts[S],
): void {
  const mounted = { ...mountedParts(style, bike), [slot]: name };
  if (slot === "bar") {
    const bar = name as BarName;
    bike.cockpit = {
      ...changeKind(style, bike.model, bike.cockpit, barKind(bar)),
      ...barSizes(bar),
    };
  }
  bike.parts = otherParts(style, bike.model, bike.cockpit.kind, mounted);
}

const within = (
  v: number,
  [min, max, step]: readonly [number, number, number],
) => {
  const kept = min + Math.round((v - min) / step) * step;
  return Math.round(Math.min(Math.max(kept, min), max) * 100) / 100;
};

/**
 * Another frame under the same parts. The ones which do not fit are replaced by
 * its own: tells which.
 */
export function mountFrame(
  style: BikeStyle,
  bike: Fitted,
  model: BikeModel,
): PartSlot[] {
  const before = mountedParts(style, bike);
  const { kinds, spacers, length, angle } = cockpitRules(style, model);
  const kept =
    misfit("bar", before.bar, style, model) === null &&
    kinds.includes(barKind(before.bar));
  const own = ownParts(style, model);
  const mounted: Parts = { ...before, bar: kept ? before.bar : own.bar };
  const replaced: PartSlot[] = kept ? [] : ["bar"];
  const keep = <S extends PartSlot>(slot: S) => {
    // The brakes are the ones of the frame: its wheels follow them
    const fits = partsFor(slot, style, model).includes(before[slot]);
    if (fits && misfit(slot, before[slot], style, model) === null) return;
    mounted[slot] = own[slot];
    replaced.push(slot);
  };
  keep("stem");
  keep("seatpost");
  keep("saddle");
  keep("wheels");
  const kind = barKind(mounted.bar);
  const { cockpit } = bike;
  const usual = usualCockpit(style, model, kind);
  bike.cockpit = {
    ...cockpit,
    ...(kept ? {} : barSizes(mounted.bar)),
    kind,
    spacers: Math.min(cockpit.spacers, spacers),
    stemLength: within(cockpit.stemLength, length),
    stemAngle:
      kind === "integrated"
        ? usual.stemAngle
        : within(cockpit.stemAngle, angle),
  };
  bike.model = model;
  bike.parts = otherParts(style, model, kind, mounted);
  return replaced;
}
