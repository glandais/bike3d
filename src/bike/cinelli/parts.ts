import * as THREE from "three";
import { COCKPITS, type Cockpit } from "../../cockpit.ts";
import { barFit } from "../bar-fit.ts";
import type { Materials } from "../materials.ts";
import { CLAMP_RADIUS, addBar, addTape, printTape } from "../metal/bars.ts";
import { mergeMeshes } from "../tubes.ts";
import type { HalfBar } from "../metal/bars.ts";
import type { PostShape, SaddleShape } from "../metal/seat.ts";
import { type HalfTube, thinner } from "../rider/bar-place.ts";
import { type StemShape, tapered } from "../metal/stem.ts";
import { v3 } from "../shapes.ts";
import { SMALL_BRAND, WHITE_EMBLEM } from "./artwork.ts";

export const POST: PostShape = {
  radius: 13.6,
  setback: 30,
  head: [
    [-17, -2],
    [-18, -12],
    [-10, -21],
    [4, -23],
    [18, -17],
    [30, -24],
    [44, -20],
    [43, -8],
    [22, -3],
  ],
  top: -9,
  bolts: [{ x: 0, from: 7, to: -23 }],
  material: "crank",
  bolt: "polished",
};

export const SADDLE: SaddleShape = {
  top: [
    [-130, 55],
    [-120, 60],
    [-95, 58],
    [-45, 50],
    [25, 46],
    [75, 44],
    [110, 40],
    [135, 31],
    [146, 25],
  ],
  bottom: [
    [-130, 47],
    [-100, 30],
    [-70, 18],
    [-45, 10],
    [-15, 12],
    [15, 22],
    [50, 25],
    [80, 23],
    [146, 15],
  ],
  width: [
    [-130, 54],
    [-105, 68],
    [-75, 70],
    [-40, 54],
    [-5, 33],
    [50, 23],
    [105, 20],
    [146, 17],
  ],
  rail: "polished",
  marks: (saddle) => {
    saddle.both(SMALL_BRAND, v3(100, 31), v3(0.98, -0.2), [9.6]);
    // On the round sides, seen from above
    for (const side of [1, -1]) {
      const u = v3(side, 0, 0);
      const w = v3(0, 0.72, 0.69 * side).normalize();
      saddle.print(
        WHITE_EMBLEM,
        v3(-72, 44, side * 44),
        [u, w.clone().cross(u)],
        [30, 58],
      );
    }
  },
};

export const STEM: StemShape = {
  length: 112,
  lean: 8,
  base: 31.6,
  half: 22.5,
  radius: 17.6,
  extension: tapered([14.4, 14.4], [16, 16], 14.4),
  face: 21,
  bolts: [21.5, 14],
  bolt: "polished",
};

export const BAR: HalfBar = [
  [0, 0, 0],
  [0, 0, 60],
  [0, 0, 128],
  [4, 0, 160],
  [22, 1, 185],
  [48, -3, 198],
  [70, -20, 202],
  [84, -53, 204],
  [77, -84, 205],
  [55, -112, 206],
  [27, -128, 206],
  [0, -137, 206],
  [-28, -143, 206],
];

/** Tape: start and radius */
export const [TAPED, TAPE] = [92, 15.4];

/** Its bar and its cork tape, with the brand on it */
export function addDrops(
  group: THREE.Group,
  m: Materials,
  bar: THREE.Vector3,
  cockpit: Cockpit,
): HalfTube {
  const { usual } = COCKPITS["tipo-pista"];
  const half = BAR.map(barFit(BAR, usual, cockpit));
  const parts = new THREE.Group();
  addBar(parts, m, bar, {
    half,
    radius: 11.9,
    taper: [40, 88],
    bare: "crank",
  });
  addTape(parts, m, bar, half, {
    from: TAPED,
    radius: TAPE,
    turns: 17,
    relief: 0.8,
    material: "corkTape",
    plug: "polished",
  });
  group.add(mergeMeshes(parts));
  printTape(group, bar, half, SMALL_BRAND, {
    from: TAPED + 24,
    radius: TAPE + 0.25,
    height: 8,
    pitch: 23,
  });
  const girth = thinner(
    CLAMP_RADIUS,
    [11.9, 40, 88],
    [TAPE + 0.4, () => TAPED],
  );
  return { half, girth };
}
