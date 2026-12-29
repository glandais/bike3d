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
import type { Controls } from "./road/hoods.ts";
import { HYDRAULIC_LEVER } from "./metal/hydraulic-lever.ts";
import { CABLE_LEVER } from "./metal/levers.ts";
import { SHIFTER_CABLE, createShifter } from "./metal/shifters.ts";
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
const leverKind = (rimBrakes: boolean) =>
  rimBrakes ? CABLE_LEVER : HYDRAULIC_LEVER;
/** From the lever to the shifter with a cable, along the bar, and how much lower */
const SHIFTER = 25.3;
const SHIFTER_DROP = 29;
/** Its main lever just misses the clamp of the brake lever, rad */
const PUSHED = 0.07;
/** The same for the shifter without a cable, and its half length */
const PADS = 27;
const POD = 15;

const shifterFrame = (
  half: HalfBar,
  bar: THREE.Vector3,
  { z, drop }: LeverShape,
) => {
  const frame = leverFrame(half, bar, { z, drop: drop + SHIFTER_DROP });
  frame.p.addScaledVector(frame.dir, -SHIFTER);
  return frame;
};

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
  rimBrakes = false,
): Held {
  const { half, levers } = fitted(sizes);
  if (!shifter)
    return leverCable(half, bar, levers, side, leverKind(rimBrakes));
  const { p, dir, ahead } = shifterFrame(half, bar, levers);
  const place = new THREE.Matrix4().makeBasis(
    dir,
    ahead,
    dir.clone().cross(ahead),
  );
  const point = SHIFTER_CABLE.point.clone().applyMatrix4(place).add(p);
  const direction = SHIFTER_CABLE.direction.clone().applyMatrix4(place);
  return {
    point: bar.clone().add(point.setZ(side * point.z)),
    direction: direction.setZ(side * direction.z),
  };
}

/** Puts a part of each side on the bar; x: outwards, y: ahead */
function place(
  part: THREE.Object3D,
  side: number,
  { p, dir, ahead }: ReturnType<typeof leverFrame>,
): THREE.Object3D {
  const [x, y] = [dir, ahead].map((v) => v.clone().setZ(side * v.z));
  x.multiplyScalar(side);
  part.applyMatrix4(
    new THREE.Matrix4()
      .makeBasis(x, y, x.clone().cross(y))
      .setPosition(p.x, p.y, side * p.z),
  );
  return part;
}

/** Without a cable: two pads under the bar, for the thumb */
function addPads(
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
    box([0, 2, -29.7], [9, 15, 1.6], 1.4),
  );
  const frame = leverFrame(half, v3(), levers);
  frame.p.addScaledVector(frame.dir, -PADS);
  for (const side of [1, -1]) {
    const part = new Part();
    part.solid(sculpt(pod, [-18, -17, -32, 18, 29, 17], 0.8), m.molded);
    part.solid(
      sculpt(paddles, [-14, -27, -35, 14, 20, -20], 0.8),
      m.leverBlade,
    );
    group.add(place(part, side, frame));
  }
}

/** Centered on the stem; road: with its brakes, its shifters and a computer */
export function createFlatBar(
  m: Materials,
  sizes: BarSizes,
  {
    road,
    clamp,
  }: {
    road?: {
      gps: GpsScreen;
      gears: Controls["gears"];
      /** Its levers pull a cable, the others push the oil of disc brakes */
      rimBrakes: boolean;
    };
    clamp?: number;
  } = {},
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
    addLevers(parts, m, center, half, levers, leverKind(road.rimBrakes));
    const { gears } = road;
    if (gears) {
      for (const side of [1, -1]) {
        const count = side > 0 ? gears.right : gears.left;
        if (!count) continue;
        const frame = shifterFrame(half, center, levers);
        parts.add(place(createShifter(m, side, count, PUSHED), side, frame));
      }
    } else addPads(parts, m, half, levers);
  }
  const group = new THREE.Group().add(mergeMeshes(parts));
  if (road) {
    const computer = new Part();
    addComputer(computer, m, road.gps);
    group.add(computer);
  }
  return group;
}
