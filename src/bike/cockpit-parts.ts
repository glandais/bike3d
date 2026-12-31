import * as THREE from "three";
import { COCKPITS, type Cockpit, DROP_SIZES } from "../cockpit.ts";
import { type BikeGeometry, headTubeTop } from "../geometry.ts";
import type { BarName, Origin, Parts } from "../parts.ts";
import {
  BAR as BIG_BLOCK_BAR,
  GIRTH as BIG_BLOCK_GIRTH,
  LEVERS as BIG_BLOCK_LEVERS,
  STEM as BIG_BLOCK_STEM,
  addFlat as addBigBlockBar,
} from "./allcity/parts.ts";
import { barFit } from "./bar-fit.ts";
import { BAR as TEAMMACHINE_BAR, STEM as BMC_STEM } from "./bmc/cockpit.ts";
import {
  STEM as TIPO_PISTA_STEM,
  addDrops as addTipoPistaDrops,
} from "./cinelli/parts.ts";
import {
  STEM as LANGSTER_STEM,
  addDrops as addLangsterDrops,
} from "./langster/parts.ts";
import { HALF, addLookDrops, createLookStem } from "./look/cockpit.ts";
import type { Materials } from "./materials.ts";
import { BAR as SCULTURA_BAR } from "./merida/parts.ts";
import type { HalfBar } from "./metal/bars.ts";
import type { LeverShape } from "./metal/brakes.ts";
import {
  type StemShape,
  createStem as createMetalStem,
  fitStem,
  stemBar,
  stemFoot,
} from "./metal/stem.ts";
import { BAR as PACER_BAR, STEM as PACER_STEM } from "./pacer/cockpit.ts";
import type { HalfTube, Holds } from "./rider/bar-place.ts";
import {
  type BarShape,
  CUSTOM_BAR,
  STEM_HEIGHT,
  createStem as createRoadStem,
  fitBar,
} from "./road/cockpit.ts";
import {
  BAR as STEAMROLLER_BAR,
  GIRTH as STEAMROLLER_GIRTH,
  LEVERS as STEAMROLLER_LEVERS,
  STEM as STEAMROLLER_STEM,
  addFlat as addSteamrollerBar,
} from "./surly/parts.ts";
import { BAR as TARMAC_BAR } from "./tarmac/parts.ts";
import { BAR as VENGE_BAR } from "./venge/parts.ts";

/* Stems and bars, which go from a bike to another one */

export type CockpitParts = Pick<Parts, "stem" | "bar">;

/** The ones which are clamped on any steerer */
const STEMS: Partial<Record<Origin, StemShape>> = {
  langster: LANGSTER_STEM,
  "tipo-pista": TIPO_PISTA_STEM,
  "big-block": BIG_BLOCK_STEM,
  steamroller: STEAMROLLER_STEM,
  teammachine: BMC_STEM,
  pacer: PACER_STEM,
};

/** What a frame gives to a stem */
interface StemSeat {
  /** Height above the head tube, without spacers */
  base: number;
  /** The spacers are drawn with the cover of the headset */
  covered?: boolean;
}

const stemShape = (name: Origin): StemShape => {
  const shape = STEMS[name];
  if (shape) return shape;
  // Only its clamp matters: they are drawn in another way
  const half = name === "look-875" ? HALF : STEM_HEIGHT / 2;
  return { ...LANGSTER_STEM, half };
};

/** Even when the fork is too long for the head tube */
const drawn = (g: BikeGeometry): BikeGeometry => ({ ...g, s: headTubeTop(g) });

/** Where a stem holds the bar, and the middle of its clamp on the steerer */
export function stemPlace(
  g: BikeGeometry,
  cockpit: Cockpit,
  name: Origin,
  base: number,
): { shape: StemShape; bar: THREE.Vector3; foot: THREE.Vector3 } {
  const shape = { ...fitStem(stemShape(name), cockpit), base };
  const place = drawn(g);
  return { shape, bar: stemBar(place, shape), foot: stemFoot(place, shape) };
}

export function createStemPart(
  m: Materials,
  g: BikeGeometry,
  cockpit: Cockpit,
  name: Origin,
  { base, covered }: StemSeat,
): { stem: THREE.Group; bar: THREE.Vector3 } {
  const { shape, bar } = stemPlace(g, cockpit, name, base);
  const spacers = covered ? 0 : cockpit.spacers;
  const from = base + cockpit.spacers - spacers;
  const sizes = { ...cockpit, spacers };
  const place = drawn(g);
  if (name === "look-875") return createLookStem(m, place, sizes, from);
  if (name === "road") {
    const stem = new THREE.Group().add(createRoadStem(m, place, sizes, from));
    return { stem, bar };
  }
  return createMetalStem(m, place, { ...shape, spacers, base: from });
}

/** Drop bars with levers, as they are drawn */
const DROPS: Partial<Record<BarName, BarShape>> = {
  road: CUSTOM_BAR,
  "tarmac-sl8": TARMAC_BAR,
  venge: VENGE_BAR,
  scultura: SCULTURA_BAR,
  teammachine: TEAMMACHINE_BAR,
  pacer: PACER_BAR,
};

/** A drop bar with levers, with the sizes of a cockpit */
export function dropsOf(name: BarName, cockpit: Cockpit): BarShape {
  const shape = DROPS[name];
  return shape
    ? fitBar(shape, COCKPITS[name as Origin].usual, cockpit)
    : fitBar(CUSTOM_BAR, DROP_SIZES, cockpit);
}

type AddBar = (
  group: THREE.Group,
  m: Materials,
  bar: THREE.Vector3,
  cockpit: Cockpit,
) => HalfTube;

/** Track drops, without levers */
export const TRACK_DROPS: Partial<Record<BarName, AddBar>> = {
  "look-875": addLookDrops,
  langster: addLangsterDrops,
  "tipo-pista": addTipoPistaDrops,
};

interface FlatBar {
  half: HalfBar;
  girth: NonNullable<Holds["girth"]>;
  levers: LeverShape;
  add: (
    group: THREE.Group,
    m: Materials,
    bar: THREE.Vector3,
    half: HalfBar,
  ) => void;
}

/** The ones of a bike, with its levers */
export function flatOf(name: BarName, cockpit: Cockpit): FlatBar | null {
  if (name !== "big-block" && name !== "steamroller") return null;
  const [half, girth, levers, add] =
    name === "big-block"
      ? [BIG_BLOCK_BAR, BIG_BLOCK_GIRTH, BIG_BLOCK_LEVERS, addBigBlockBar]
      : [
          STEAMROLLER_BAR,
          STEAMROLLER_GIRTH,
          STEAMROLLER_LEVERS,
          addSteamrollerBar,
        ];
  const { usual } = COCKPITS[name];
  return { half: half.map(barFit(half, usual, cockpit)), girth, levers, add };
}
