import type * as THREE from "three";
import type { Materials } from "../materials.ts";
import { CLAMP_RADIUS, type HalfBar, addBar, addGrips } from "../metal/bars.ts";
import type { LeverShape } from "../metal/brakes.ts";
import { thinner } from "../rider/bar-place.ts";
import type { PostShape, SaddleShape } from "../metal/seat.ts";
import { type StemShape, tapered } from "../metal/stem.ts";
import { v3 } from "../shapes.ts";
import { SADDLE_BRAND } from "./artwork.ts";

export const POST: PostShape = {
  radius: 13.6,
  setback: 2,
  head: [
    [-22, -2],
    [-22, -8],
    [-12, -17],
    [12, -17],
    [22, -8],
    [22, -2],
  ],
  top: -12,
  bolts: [
    { x: -20, from: 7, to: -12 },
    { x: 22, from: 7, to: -11 },
  ],
  material: "crank",
  bolt: "polished",
};

export const SADDLE: SaddleShape = {
  top: [
    [-110, 54],
    [-102, 60],
    [-85, 58],
    [-50, 52],
    [0, 50],
    [80, 52],
    [120, 49],
    [145, 40],
    [158, 26],
  ],
  bottom: [
    [-110, 40],
    [-85, 25],
    [-40, 14],
    [-5, 15],
    [20, 22],
    [60, 29],
    [100, 29],
    [158, 21],
  ],
  width: [
    [-110, 52],
    [-90, 70],
    [-60, 72],
    [-25, 52],
    [10, 32],
    [60, 23],
    [115, 20],
    [158, 16],
  ],
  rail: "anodized",
  marks: (saddle) => {
    saddle.both(SADDLE_BRAND, v3(24, 36), v3(0.995, 0.1), [11, 32]);
  },
};

export const STEM: StemShape = {
  length: 115,
  lean: -5.5,
  base: 14,
  half: 21,
  radius: 17.8,
  extension: tapered([15, 14.4], [16.4, 16.4], 13),
  face: 21,
  bolts: [21, 14],
  bolt: "polished",
};

/** Bent backwards, and a bit upwards */
export const BAR: HalfBar = [
  [0, 0, 0],
  [0, 0, 42],
  [2, 3, 78],
  [-2, 8, 122],
  [-20, 8, 165],
  [-56, 5, 210],
  [-122, 0, 288],
];

export const LEVERS: LeverShape = { end: 135, drop: 42 };

/** Half sizes of the bar, then of its grips */
export const GIRTH = thinner(
  CLAMP_RADIUS,
  [11.1, 46, 90],
  [15.6, (length) => length - 122],
);

/** Its bare bar and its grips; the levers are put by the bike */
export function addFlat(
  group: THREE.Group,
  m: Materials,
  bar: THREE.Vector3,
  half: HalfBar,
): void {
  addBar(group, m, bar, {
    half,
    radius: 11.1,
    taper: [46, 90],
    bare: "polished",
  });
  addGrips(group, m, bar, half, { length: 122, radius: 15.6, rings: 0 });
}
