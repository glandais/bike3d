import * as THREE from "three";
import { type BarSizes, FLAT_SIZES } from "../cockpit.ts";
import { barFit } from "./bar-fit.ts";
import type { Held } from "./housings.ts";
import type { Materials } from "./materials.ts";
import { CLAMP_RADIUS, type HalfBar, addBar, addGrips } from "./metal/bars.ts";
import {
  type LeverShape,
  addLevers,
  leverCable,
  leverFrame,
} from "./metal/brakes.ts";
import { BarPlace, thinner } from "./rider/bar-place.ts";
import type { GpsScreen } from "./road/gps-screen.ts";
import type { Shifters } from "./road/hoods.ts";
import { addComputer } from "./road/mount.ts";
import { createPod } from "./metal/shift-pod.ts";
import { createSwitch } from "./metal/shift-switch.ts";
import { HYDRAULIC_LEVER } from "./metal/hydraulic-lever.ts";
import { CABLE_LEVER } from "./metal/levers.ts";
import { SHIFTER_CABLE, createShifter } from "./metal/shifters.ts";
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
/** The first finger, 75 mm from the end of the bar, is in the hook of the blade */
const LEVERS: LeverShape = { end: 127, drop: 36 };
/**
 * Further from the end with the shifter of a cable, whose main lever goes along
 * the bar up to the grip: 75 mm is still in the hook
 */
const TRIGGER_LEVERS: LeverShape = { ...LEVERS, end: 136 };
const leversOf = (kind?: Shifters["kind"]): LeverShape =>
  kind === "trigger" ? TRIGGER_LEVERS : LEVERS;
/** The grips go up to the clamp of the brake, or to this lever */
const gripLength = (kind?: Shifters["kind"]): number =>
  kind === undefined ? 122 : kind === "trigger" ? 104 : 113;
const leverKind = (rimBrakes: boolean) =>
  rimBrakes ? CABLE_LEVER : HYDRAULIC_LEVER;
/** From the lever to each shifter, along the bar, and how much lower, degrees */
const SHIFTERS: Record<Shifters["kind"], { inside: number; lower: number }> = {
  trigger: { inside: 27, lower: 30 },
  switch: { inside: 18, lower: 10 },
  pod: { inside: 15, lower: -4 },
};
/** The main lever of the one with a cable misses the clamp of the brake, rad */
const PUSHED = 0.1;

const shifterFrame = (
  half: HalfBar,
  bar: THREE.Vector3,
  { end, drop }: LeverShape,
  kind: Shifters["kind"],
) => {
  const { inside, lower } = SHIFTERS[kind];
  const frame = leverFrame(half, bar, { end, drop: drop + lower });
  frame.p.addScaledVector(frame.dir, -inside);
  return frame;
};

/** Points of its right half */
export const flatPoints = (sizes: BarSizes): HalfBar =>
  BAR.map(barFit(BAR, FLAT_SIZES, sizes));

/** Where the hose of a brake, or the housing of a shifter with a cable, starts */
export function flatOutlet(
  sizes: BarSizes,
  bar: THREE.Vector3,
  side: number,
  {
    shifter,
    rimBrakes,
    cable,
  }: {
    shifter: boolean;
    rimBrakes: boolean;
    /** The derailleurs are pulled by cables */
    cable: boolean;
  },
): Held {
  const half = flatPoints(sizes);
  const levers = leversOf(cable ? "trigger" : undefined);
  if (!shifter)
    return leverCable(half, bar, levers, side, leverKind(rimBrakes));
  const { p, dir, ahead } = shifterFrame(half, bar, levers, "trigger");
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

function createShifters(
  m: Materials,
  { kind, left, right }: Shifters,
  half: HalfBar,
): THREE.Object3D[] {
  const frame = shifterFrame(half, v3(), leversOf(kind), kind);
  const create = {
    trigger: (side: number, gears: number) =>
      createShifter(m, side, gears, PUSHED),
    switch: (side: number) => createSwitch(m, side),
    pod: (side: number) => createPod(m, side),
  }[kind];
  return [1, -1].flatMap((side) => {
    const gears = side > 0 ? right : left;
    return gears ? [place(create(side, gears), side, frame)] : [];
  });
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
      shifters: Shifters;
      /** Its levers pull a cable, the others push the oil of disc brakes */
      rimBrakes: boolean;
    };
    clamp?: number;
  } = {},
): THREE.Group {
  const half = flatPoints(sizes);
  const parts = new THREE.Group();
  const center = v3();
  addBar(parts, m, center, {
    half,
    radius: 11.1,
    taper: [46, 100],
    bare: "crank",
    clamp,
  });
  const length = gripLength(road?.shifters.kind);
  addGrips(parts, m, center, half, { length, radius: 15.4, rings: 1 });
  if (road) {
    const finish = {
      ...m,
      leverBody: m.brakeBody,
      leverBlade: m.brakeBlade,
      brushed: m.brakeCap,
    };
    const kind = leverKind(road.rimBrakes);
    const levers = leversOf(road.shifters.kind);
    addLevers(parts, finish, center, half, levers, kind);
    parts.add(...createShifters(m, road.shifters, half));
  }
  const girth = thinner(
    clamp ?? CLAMP_RADIUS,
    [11.1, 46, 100],
    [15.4, (whole) => whole - length],
  );
  const place = new BarPlace({ half, radius: 15.4, girth, flat: true });
  const group = new THREE.Group().add(mergeMeshes(parts), place);
  if (road) {
    const computer = new Part();
    addComputer(computer, m, road.gps);
    group.add(computer);
  }
  return group;
}
