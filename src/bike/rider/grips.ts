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
  /** Moves a point of the inside of a finger out of the bar, if it is in it */
  clear?: (p: THREE.Vector3) => THREE.Vector3;
}

export const FINGER = 8.4;
/** Between the middles of two fingers */
const PITCH = 19;
/** From the middle of a bar to the wrist */
const PALM = 74;
/** From the wrist to the middle of the knuckles, along a bar or a hood */
const HAND = 84;
/** How far the wrist goes along a bar, to stay in line with the forearm */
const SLIDE = 30;
/** How far the hand turns around a bar from its usual place, degrees */
const TURN = 40;

const { clamp, degToRad } = THREE.MathUtils;

/** A hand on its place, for the direction of its forearm, towards the wrist */
export type GripFor = (forearm: THREE.Vector3) => Grip;

/** Angle between a forearm and the back of its hand, degrees: 0 is straight */
export function wristBend(
  { wrist, fingers }: Pick<Grip, "wrist" | "fingers">,
  forearm: THREE.Vector3,
): number {
  const knuckles = fingers[1][0].clone().lerp(fingers[2][0], 0.5);
  return THREE.MathUtils.radToDeg(knuckles.sub(wrist).angleTo(forearm));
}

/**
 * Around a bar: along it from the index to the little finger, and usually
 * towards the wrist, which goes in line with the forearm as far as it can
 */
function around(
  center: THREE.Vector3,
  along: THREE.Vector3,
  back: THREE.Vector3,
  radius: number,
  forearm: THREE.Vector3,
): Grip {
  const d = along.clone().normalize();
  const across = (v: THREE.Vector3) =>
    v.clone().addScaledVector(d, -v.dot(d)).normalize();
  const usual = across(back);
  const wanted = across(forearm.clone().negate());
  const turn = Math.atan2(
    usual.clone().cross(wanted).dot(d),
    usual.dot(wanted),
  );
  const most = degToRad(TURN);
  const w = usual.applyAxisAngle(d, clamp(turn, -most, most));
  const slope = -forearm.dot(d) / Math.max(0.2, -forearm.dot(w));
  const slide = clamp(PALM * slope, -SLIDE, SLIDE);
  // Up for a hand on the tops, outwards for one in the drops
  const u = w.clone().cross(d);
  /** angle: from the back of the hand to the fingers, degrees */
  const on = (s: number, angle: number, r: number) => {
    const a = degToRad(angle);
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
      .addScaledVector(d, slide)
      .addScaledVector(u, radius + 12),
    fingers: [-1.5, -0.5, 0.5, 1.5].map((i) =>
      [-12, 28, 65, 105, 145, 185, 225].map((a, k) =>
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

/** Where the wrist can be behind the knuckles: up, and outwards */
interface Room {
  up: [number, number];
  out: [number, number];
  /** Around a bar, the wrist only has to be this far: it can be beside it */
  far?: number;
}

/** The wrist in line with the forearm, in the axes of a place, if it has room */
function behind(
  fingers: Path[],
  forearm: THREE.Vector3,
  { up, out, far = 0 }: Room,
): THREE.Vector3 {
  const knuckles = fingers[1][0].clone().lerp(fingers[2][0], 0.5);
  const z = clamp(knuckles.z - HAND * forearm.z, ...out);
  const over = Math.sqrt(Math.max(0, far ** 2 - z ** 2));
  const y = clamp(knuckles.y - HAND * forearm.y, Math.max(up[0], over), up[1]);
  const [dy, dz] = [y - knuckles.y, z - knuckles.z];
  return v3(knuckles.x - Math.sqrt(HAND ** 2 - dy ** 2 - dz ** 2), y, z);
}

/** On the hood of a lever, from the middle of the palm, in its axes */
const ON_HOOD = {
  fingers: [
    [
      [32, 16, 26],
      [50, 0, 30],
      [67, -18, 24],
      [76, -30, 8],
      [73, -37, -8],
    ],
    [
      [25, 5, 31],
      [40, -14, 34],
      [57, -33, 27],
      [68, -46, 10],
      [65, -53, -6],
    ],
    [
      [14, -6, 32],
      [23, -26, 33],
      [27, -42, 20],
      [21, -50, 2],
    ],
    [
      [1, -14, 29],
      [6, -32, 29],
      [8, -46, 17],
      [4, -51, 1],
    ],
  ],
  thumb: [
    [-20, 14, -14],
    [4, 6, -29],
    [26, -5, -29],
    [42, -16, -25],
  ],
};
/** The palm lies on the hood and on the bar behind it */
const HOOD_ROOM: Room = { up: [19, 52], out: [2, 30] };

function onHood({ hood, bar }: NonNullable<Holds["lever"]>): GripFor {
  const lever = new THREE.Object3D();
  lever.position.set(...bar.lever);
  lever.rotation.set(-(bar.tilt ?? 0), 0, bar.angle + (hood.pitch ?? 0));
  lever.updateMatrix();
  const back = lever.quaternion.clone().invert();
  const [x, y] = hood.palm;
  const place = (p: THREE.Vector3) =>
    p.clone().add(v3(x, y)).applyMatrix4(lever.matrix);
  const fingers = ON_HOOD.fingers.map((path) => path.map((p) => v3(...p)));
  return (forearm) => ({
    wrist: place(
      behind(fingers, forearm.clone().applyQuaternion(back), HOOD_ROOM),
    ),
    fingers: fingers.map((path) => path.map(place)),
    thumb: ON_HOOD.thumb.map((p) => place(v3(...p))),
  });
}

/**
 * On the bend of a track bar, which goes forwards under the palm: along the bar
 * from the middle of the hand, and around it, from its top to the outside, deg
 */
const ON_BEND = {
  knuckles: [
    [34, 8],
    [24, 42],
    [10, 76],
    [-6, 108],
  ],
  /** From the knuckle to the tip */
  finger: [
    [0, 0],
    [16, 18],
    [27, 45],
    [32, 75],
    [31, 100],
  ],
  thumb: [
    [-16, -35],
    [6, -72],
    [26, -98],
    [44, -110],
  ],
};

/** at: on the points of a bar, which are at the same distance */
function onBend(points: Path, at: number, radius: number): GripFor {
  const step = points[0].distanceTo(points[1]);
  /** Forwards along the bar, up, and outwards */
  const axes = (i: number) => {
    const d = points[i + 1]
      .clone()
      .sub(points[i - 1])
      .normalize();
    const out = v3(0, 0, 1).addScaledVector(d, -d.z).normalize();
    return { d, up: out.clone().cross(d), out };
  };
  const on = ([s, angle]: number[], r: number) => {
    const i = clamp(Math.round(at + s / step), 1, points.length - 2);
    const { up, out } = axes(i);
    const a = degToRad(angle);
    return points[i]
      .clone()
      .addScaledVector(up, r * Math.cos(a))
      .addScaledVector(out, r * Math.sin(a));
  };
  const r = radius + FINGER;
  const fingers = ON_BEND.knuckles.map(([s, a]) =>
    ON_BEND.finger.map(([t, b], k) => on([s + t, a + b], r + (k ? 0 : 5))),
  );
  const { d, up, out } = axes(at);
  const frame = new THREE.Matrix4()
    .makeBasis(d, up, out)
    .setPosition(points[at]);
  const back = frame.clone().invert();
  const inside = fingers.map((path) =>
    path.map((p) => p.clone().applyMatrix4(back)),
  );
  const room: Room = { up: [0, radius + 50], out: [-10, 66], far: radius + 14 };
  return (forearm) => ({
    wrist: behind(
      inside,
      forearm.clone().transformDirection(back),
      room,
    ).applyMatrix4(frame),
    fingers,
    thumb: ON_BEND.thumb.map((p, k) => on(p, r + [12, 5, 0, 0][k])),
  });
}

/** Height of the axis of a forearm above the bar where it lies */
const FOREARM = 40;

export function gripOf(
  { half, radius, flat, lever }: Holds,
  hands: Hands,
): GripFor {
  const curve = curveThrough(half.map((p) => v3(...p)));
  const points = curve.getSpacedPoints(300);
  const end = points[points.length - 1];
  const step = points[0].distanceTo(points[1]);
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
  const clear = (q: THREE.Vector3) => {
    const near = points.reduce((a, b) =>
      b.distanceTo(q) < a.distanceTo(q) ? b : a,
    );
    const out = q.clone().sub(near);
    const far = Math.max(out.length(), radius + FINGER);
    return near.clone().addScaledVector(out.normalize(), far);
  };
  // The end of the tops, where the bend starts
  const corner = flat ? end.z : until(({ x }) => x > 0.12 * front).p.z;

  if (hands === "paws") {
    const rest = until(({ z }) => z > Math.min(0.75 * corner, 105)).p.clone();
    rest.y += radius + FOREARM;
    // Closed on nothing: it only gives the shape of the hand
    return (forearm) => ({
      ...around(v3(), v3(0, -1), v3(-1), 9, forearm),
      rest,
    });
  }
  if (flat && hands !== "tops") {
    const { p, along } = until(({ z }) => z > end.z - 46);
    return (forearm) => around(p, along, v3(-1, 0.55), radius, forearm);
  }
  if (hands === "tops") {
    // On a flat bar, between the stem and the levers, which are after the grips
    const z = flat ? Math.max(end.z - 215, 72) : Math.min(corner - 38, 125);
    const { p, along } = until((q) => q.z > z);
    return (forearm) => ({
      ...around(p, along, v3(-1, 0.55), radius, forearm),
      clear,
    });
  }
  if (hands === "drops") {
    const { p, along } = until(({ y }) => y < 0.74 * end.y);
    // The bar is not straight there: the thumb would go through its bend
    return (forearm) => {
      const grip = around(p, along, v3(-1, 0.25), radius, forearm);
      return { ...grip, clear, thumb: grip.thumb.map(clear) };
    };
  }
  if (lever) return onHood(lever);
  // The same place of a track bar, without levers: where it starts to go down
  const i = points.findIndex(
    ({ x, y }, i) => x > 0.5 * front && points[i + 1].y - y < -0.12 * step,
  );
  const bend = onBend(points, clamp(i, 1, points.length - 2), radius);
  return (forearm) => ({ ...bend(forearm), clear });
}
