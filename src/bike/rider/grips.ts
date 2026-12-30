import * as THREE from "three";
import type { Hands } from "../../rider.ts";
import { curveThrough, v3 } from "../shapes.ts";
import type { Holds } from "./bar-place.ts";

/*
 * Right hand on a bar, from the middle of its stem clamp: the same size for all
 * the riders, as the bars and the levers are drawn for a usual adult hand
 */

type Path = THREE.Vector3[];

export interface Grip {
  wrist: THREE.Vector3;
  /** From the index to the little finger, each from its knuckle to its tip */
  fingers: Path[];
  /** From the palm to its tip */
  thumb: Path;
  /** Middle of a forearm which lies on the bar */
  rest?: THREE.Vector3;
}

export const FINGER = 8.4;
/** Between the middles of two fingers */
const PITCH = 19;
/** From the middle of a bar to the wrist */
const PALM = 74;

/**
 * Around a bar: along it from the index to the little finger, towards the
 * wrist, and towards the back of the hand, over the bar
 */
function around(
  center: THREE.Vector3,
  along: THREE.Vector3,
  back: THREE.Vector3,
  radius: number,
): Grip {
  const d = along.clone().normalize();
  const w = back.clone().addScaledVector(d, -back.dot(d)).normalize();
  // Up for a hand on the tops, outwards for one in the drops
  const u = w.clone().cross(d);
  /** angle: from the back of the hand to the fingers, degrees */
  const on = (s: number, angle: number, r: number) => {
    const a = THREE.MathUtils.degToRad(angle);
    return center
      .clone()
      .addScaledVector(d, s)
      .addScaledVector(u, r * Math.cos(a))
      .addScaledVector(w, -r * Math.sin(a));
  };
  const r = radius + FINGER;
  return {
    wrist: center
      .clone()
      .addScaledVector(w, PALM)
      .addScaledVector(u, radius + 12),
    fingers: [-1.5, -0.5, 0.5, 1.5].map((i) =>
      [-12, 28, 65, 105, 145, i > 1 ? 165 : 185].map((a, k) =>
        on(i * PITCH, a, r + (k ? 0 : 5)),
      ),
    ),
    thumb: [
      on(-1.9 * PITCH, -62, r + 20),
      on(-2.2 * PITCH, -100, r + 4),
      on(-2.1 * PITCH, -145, r),
      on(-1.8 * PITCH, -185, r),
    ],
  };
}

/** On the hood of a lever, from the middle of the palm, in its axes */
const ON_HOOD = {
  wrist: [-62, 33, 9],
  fingers: [
    [
      [30, 8, 27],
      [48, -8, 30],
      [66, -22, 24],
      [76, -32, 8],
      [73, -38, -8],
    ],
    [
      [20, -2, 31],
      [36, -20, 34],
      [55, -37, 27],
      [68, -48, 10],
      [65, -54, -6],
    ],
    [
      [8, -11, 31],
      [18, -30, 33],
      [24, -44, 20],
      [20, -50, 2],
    ],
    [
      [-4, -17, 28],
      [2, -34, 29],
      [6, -47, 17],
      [3, -51, 1],
    ],
  ],
  thumb: [
    [-20, 14, -14],
    [4, 6, -29],
    [26, -5, -29],
    [42, -16, -25],
  ],
} satisfies Record<string, unknown>;

function onHood({ hood, bar }: NonNullable<Holds["lever"]>): Grip {
  const lever = new THREE.Object3D();
  lever.position.set(...bar.lever);
  lever.rotation.set(-(bar.tilt ?? 0), 0, bar.angle + (hood.pitch ?? 0));
  lever.updateMatrix();
  const [x, y] = hood.palm;
  const place = (p: number[]) =>
    v3(p[0] + x, p[1] + y, p[2]).applyMatrix4(lever.matrix);
  return {
    wrist: place(ON_HOOD.wrist),
    fingers: ON_HOOD.fingers.map((path) => path.map(place)),
    thumb: ON_HOOD.thumb.map(place),
  };
}

/** Height of the axis of a forearm above the bar where it lies */
const FOREARM = 40;

export function gripOf(
  { half, radius, flat, lever }: Holds,
  hands: Hands,
): Grip {
  const curve = curveThrough(half.map((p) => v3(...p)));
  const points = curve.getSpacedPoints(300);
  const end = points[points.length - 1];
  /** The last point before a condition */
  const until = (stop: (p: THREE.Vector3) => boolean) => {
    const i = points.findIndex(stop);
    const at = Math.min(Math.max(i < 0 ? 300 : i, 1), 299);
    const along = points[at + 1]
      .clone()
      .sub(points[at - 1])
      .normalize();
    return { p: points[at], along };
  };
  const front = Math.max(...points.map(({ x }) => x));
  // The end of the tops, where the bend starts
  const corner = flat ? end.z : until(({ x }) => x > 0.12 * front).p.z;

  if (hands === "paws") {
    const rest = until(({ z }) => z > Math.min(0.75 * corner, 105)).p.clone();
    rest.y += radius + FOREARM;
    // Closed on nothing: it only gives the shape of the hand
    const fist = around(v3(), v3(0, -1), v3(-1), 9);
    return { ...fist, rest };
  }
  if (flat && hands !== "tops") {
    const { p, along } = until(({ z }) => z > end.z - 46);
    return around(p, along, v3(-1, 0.55), radius);
  }
  if (hands === "tops") {
    const z = flat ? 0.62 * end.z : Math.min(corner - 38, 125);
    const { p, along } = until((q) => q.z > z);
    return around(p, along, v3(-1, 0.55), radius);
  }
  if (hands === "drops") {
    const { p, along } = until(({ y }) => y < 0.74 * end.y);
    return around(p, along, v3(-1, 0.25), radius);
  }
  if (lever) return onHood(lever);
  // The same place of a track bar, without levers: its bends
  const { p, along } = until(({ y }) => y < 0.14 * end.y);
  return around(p, along, v3(-0.8, 0.7, 0.15), radius);
}
