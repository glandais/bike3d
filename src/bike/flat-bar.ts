import * as THREE from "three";
import { type BarSizes, FLAT_SIZES } from "../cockpit.ts";
import { barFit } from "./bar-fit.ts";
import type { Held } from "./housings.ts";
import type { Materials } from "./materials.ts";
import { type HalfBar, addBar, addGrips } from "./metal/bars.ts";
import {
  type LeverShape,
  addLevers,
  leverCable,
  leverFrame,
} from "./metal/brakes.ts";
import { addComputer } from "./road/cockpit.ts";
import type { GpsScreen } from "./road/gps-screen.ts";
import { barrel, box, carve, melt, sculpt } from "./sculpt.ts";
import { Part, v3 } from "./shapes.ts";
import { mergeMeshes } from "./tubes.ts";

/* Flat bar which can replace the drop bar of a bike */

/** Bent backwards a bit */
const BAR: HalfBar = [
  [0, 0, 0],
  [0, 0, 60],
  [-1, 1, 110],
  [-8, 2, 180],
  [-17, 3, 240],
  [-27, 4, 300],
];
const LEVERS: LeverShape = { z: 160, drop: 36 };
/** From the lever to the shifter, along the bar */
const SHIFTER = 27;
/** Half length of the shifter */
const POD = 15;

function fitted(sizes: BarSizes): { half: HalfBar; levers: LeverShape } {
  const fit = barFit(BAR, FLAT_SIZES, sizes);
  return {
    half: BAR.map(fit),
    levers: { ...LEVERS, z: fit([0, 0, LEVERS.z])[2] },
  };
}

/** Points of its right half */
export const flatPoints = (sizes: BarSizes): HalfBar => fitted(sizes).half;

/** Where the hose of a brake, or the housing of a shifter, starts */
export function flatOutlet(
  sizes: BarSizes,
  bar: THREE.Vector3,
  side: number,
  shifter = false,
): Held {
  const { half, levers } = fitted(sizes);
  if (!shifter) return leverCable(half, bar, levers, side);
  const { p, dir, ahead } = leverFrame(half, bar, levers);
  const up = dir.clone().cross(ahead);
  p.addScaledVector(dir, -SHIFTER - POD - 1)
    .addScaledVector(ahead, 14)
    .addScaledVector(up, -21);
  return {
    point: bar.clone().add(v3(p.x, p.y, side * p.z)),
    direction: v3(-dir.x, -dir.y, -side * dir.z),
  };
}

/** Under the bar, x: along it, y: ahead; the thumb pushes both paddles */
function addShifters(
  group: THREE.Group,
  m: Materials,
  half: HalfBar,
  levers: LeverShape,
): void {
  const pod = carve(
    0.5,
    melt(
      3,
      barrel([-5, 0, 0], [5, 0, 0], 14.4, 1.6),
      box([0, 11, -21], [POD, 15, 7.5], 5),
    ),
    barrel([-30, 0, 0], [30, 0, 0], 11.2, 0.1),
  );
  const paddles = melt(
    1,
    box([0, -12, -24.5], [11, 12, 1.8], 1.6),
    box([0, 2, -30.5], [9, 15, 1.6], 1.4),
  );
  const { p, dir, ahead } = leverFrame(half, v3(), levers);
  p.addScaledVector(dir, -SHIFTER);
  for (const side of [1, -1]) {
    const [x, y] = [dir, ahead].map((v) => v.clone().setZ(side * v.z));
    x.multiplyScalar(side);
    const part = new Part();
    part.solid(sculpt(pod, [-18, -17, -32, 18, 29, 17], 0.8), m.molded);
    part.solid(
      sculpt(paddles, [-14, -27, -35, 14, 20, -20], 0.8),
      m.leverBlade,
    );
    part.applyMatrix4(
      new THREE.Matrix4()
        .makeBasis(x, y, x.clone().cross(y))
        .setPosition(p.x, p.y, side * p.z),
    );
    group.add(part);
  }
}

/** Centered on the stem; road: with its brakes, its shifters and a computer */
export function createFlatBar(
  m: Materials,
  sizes: BarSizes,
  { road, clamp }: { road?: GpsScreen; clamp?: number } = {},
): THREE.Group {
  const { half, levers } = fitted(sizes);
  const parts = new THREE.Group();
  const center = v3();
  addBar(parts, m, center, {
    half,
    radius: 11.1,
    taper: [46, 100],
    bare: "crank",
    clamp,
  });
  addGrips(parts, m, center, half, { length: 122, radius: 15.4, rings: 1 });
  if (road) {
    addLevers(parts, m, center, half, levers);
    addShifters(parts, m, half, levers);
  }
  const group = new THREE.Group().add(mergeMeshes(parts));
  if (road) {
    const computer = new Part();
    addComputer(computer, m, road);
    group.add(computer);
  }
  return group;
}
