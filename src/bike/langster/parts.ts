import * as THREE from "three";
import { COCKPITS, type Cockpit } from "../../cockpit.ts";
import { barFit } from "../bar-fit.ts";
import type { Materials } from "../materials.ts";
import { CLAMP_RADIUS, addBar, addTape } from "../metal/bars.ts";
import { mergeMeshes } from "../tubes.ts";
import type { HalfBar } from "../metal/bars.ts";
import type { PostShape, SaddleShape } from "../metal/seat.ts";
import { type HalfTube, thinner } from "../rider/bar-place.ts";
import { type StemShape, tapered } from "../metal/stem.ts";

export const POST: PostShape = {
  radius: 13.6,
  setback: 20,
  head: [
    [-22, -4],
    [-20, -10],
    [-4, -14],
    [10, -26],
    [38, -30],
    [36, -8],
    [24, -5],
    [16, -4],
  ],
  top: -16,
  bolts: [
    { x: -16, from: 7, to: -14 },
    { x: 14, from: 7, to: -9, hidden: true },
  ],
  hinge: [25, -17],
  material: "crank",
  bolt: "black",
};

export const SADDLE: SaddleShape = {
  top: [
    [-122, 40],
    [-114, 47],
    [-60, 45],
    [0, 45],
    [50, 47],
    [90, 48.5],
    [120, 45],
    [140, 40],
    [153, 35],
  ],
  bottom: [
    [-122, 36],
    [-100, 25],
    [-75, 17],
    [-55, 8.5],
    [-35, 8.5],
    [0, 17],
    [50, 27],
    [90, 28],
    [120, 24],
    [153, 23],
  ],
  width: [
    [-122, 52],
    [-100, 67],
    [-72, 71],
    [-40, 56],
    [-5, 34],
    [50, 23],
    [110, 20],
    [153, 17],
  ],
  rail: "polished",
};

export const STEM: StemShape = {
  length: 98,
  lean: 8,
  base: 26.5,
  half: 21,
  radius: 18,
  extension: tapered([17, 17.5], [15.5, 15.5], 11),
  face: 21,
  bolts: [21.5, 14],
};

const { usual: USUAL } = COCKPITS.langster;
export const BAR: HalfBar = [
  [0, 0, 0],
  [0, 0, 60],
  [0, 0, 135],
  [4, 0, 166],
  [20, 0, 190],
  [50, -3, 203],
  [70, -12, 206],
  [85, -30, 208],
  [93, -54, 209],
  [87, -76, 210],
  [70, -100, 211],
  [45, -122, 212],
  [10, -140, 213],
  [-20, -150, 213],
  [-52, -156, 213],
];

/** Its bar, whose tape is on the drops only */
export function addDrops(
  group: THREE.Group,
  m: Materials,
  bar: THREE.Vector3,
  cockpit: Cockpit,
): HalfTube {
  const half = BAR.map(barFit(BAR, USUAL, cockpit));
  const parts = new THREE.Group();
  addBar(parts, m, bar, {
    half,
    radius: 11.9,
    taper: [42, 90],
    bare: "crank",
  });
  // On the drops only
  const taped =
    356 +
    (cockpit.barWidth - USUAL.barWidth) / 2 +
    cockpit.barReach -
    USUAL.barReach;
  addTape(parts, m, bar, half, {
    from: taped,
    radius: 13.6,
    turns: 13,
    relief: 0.4,
    material: "whiteTape",
    plug: "whiteTape",
  });
  group.add(mergeMeshes(parts));
  const girth = thinner(CLAMP_RADIUS, [11.9, 42, 90], [13.9, () => taped]);
  return { half, girth };
}
