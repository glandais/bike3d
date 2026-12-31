import type * as THREE from "three";
import type { Materials } from "../materials.ts";
import { CLAMP_RADIUS, type HalfBar, addBar, addGrips } from "../metal/bars.ts";
import type { LeverShape } from "../metal/brakes.ts";
import { thinner } from "../rider/bar-place.ts";
import type { PostShape, SaddleShape } from "../metal/seat.ts";
import { type StemShape, tapered } from "../metal/stem.ts";
import { v3 } from "../shapes.ts";
import { SHIELD } from "./artwork.ts";

export const POST: PostShape = {
  radius: 13.6,
  setback: 0,
  head: [
    [-20, -2],
    [-20, -8],
    [-11, -18],
    [11, -18],
    [20, -8],
    [20, -2],
  ],
  top: -13,
  bolts: [
    { x: -19, from: 7, to: -12 },
    { x: 20, from: 7, to: -11 },
  ],
  material: "crank",
  bolt: "polished",
};

export const SADDLE: SaddleShape = {
  top: [
    [-122, 50],
    [-112, 60],
    [-70, 53],
    [-20, 50],
    [60, 52],
    [110, 50],
    [140, 40],
    [153, 24],
  ],
  bottom: [
    [-122, 46],
    [-100, 38],
    [-60, 17],
    [-38, 6],
    [-10, 8],
    [30, 22],
    [80, 29],
    [108, 23],
    [153, 20],
  ],
  width: [
    [-122, 52],
    [-100, 70],
    [-70, 71],
    [-35, 52],
    [0, 33],
    [55, 23],
    [110, 20],
    [153, 16],
  ],
  rail: "polished",
  marks: (saddle) => {
    saddle.both(SHIELD, v3(-74, 37), v3(1), [16]);
  },
};

export const STEM: StemShape = {
  length: 102,
  lean: 6,
  base: 14,
  half: 21.5,
  radius: 17.8,
  extension: tapered([15.6, 14.6], [16.4, 16.4], 13),
  face: 21,
  bolts: [21, 14],
};

export const BAR: HalfBar = [
  [0, 0, 0],
  [0, 0, 48],
  [-3, 5, 72],
  [-9, 17, 108],
  [-16, 22, 138],
  [-34, 23, 200],
  [-68, 24, 302],
];

export const LEVERS: LeverShape = { end: 127, drop: 32 };

/** Half sizes of the bar, then of its grips */
export const GIRTH = thinner(
  CLAMP_RADIUS,
  [11.1, 46, 100],
  [15.4, (length) => length - 113],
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
    taper: [46, 100],
    bare: "crank",
  });
  addGrips(group, m, bar, half, { length: 113, radius: 15.4, rings: 2 });
}
