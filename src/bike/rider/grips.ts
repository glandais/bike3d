import * as THREE from "three";
import type { Hands } from "../../rider.ts";
import { v3 } from "../shapes.ts";
import type { Holds } from "./bar-place.ts";
import { type Axes, KNUCKLES, type Palm, layPalm } from "./hand.ts";
import {
  type Surface,
  type Surfaces,
  barPoints,
  leverPlace,
  surfacesOf,
} from "./surface.ts";

/*
 * Right hand on a bar, from the middle of its stem clamp: where its palm lies.
 * The fingers then close on the surface: see `mhr/fingers.ts`
 */

export interface Grip extends Palm {
  /**
   * What each finger closes on, from the index to the little finger. curled: it
   * goes under it, instead of over what is in front
   */
  fingers: { on: Surface; curled: boolean }[];
  /** The same for the thumb */
  under: Surface;
  /** Where the end of the thumb would like to be */
  thumb: THREE.Vector3;
  /** The thumb closes behind it: its normal goes to the back of the hand */
  palm: THREE.Plane;
  /** Middle of a forearm which lies on the bar */
  rest?: THREE.Vector3;
}

/** How far the hand turns around a bar from its usual place, degrees */
const TURN = 40;
/**
 * How far it turns on a bar to stay in line with the forearm: the bar goes from
 * the root of the index to the heel of the hand, and less the other way, degrees
 */
const SLANT = [-10, 24] as const;
/** Where a bar goes through the palm: behind the knuckles, mm */
const ROOT = 15;
/** From the middle of the hand to the thumb, along a bar, mm */
const BESIDE = 34;
/** Usual thickness of the palm there, mm */
const THICK = 17;

const { clamp, degToRad, radToDeg } = THREE.MathUtils;

/** A hand on its place, for the direction of its forearm, towards the wrist */
export type GripFor = (forearm: THREE.Vector3) => Grip;

/** Angle between a forearm and the back of its hand, degrees: 0 is straight */
export function wristBend(
  { wrist, knuckles }: Palm,
  forearm: THREE.Vector3,
): number {
  const middle = v3();
  for (const p of knuckles) middle.addScaledVector(p, 1 / knuckles.length);
  return radToDeg(middle.sub(wrist).angleTo(forearm));
}

/** Of a tube around which the hand is closed */
interface Tube {
  p: THREE.Vector3;
  /** From the index to the little finger */
  along: THREE.Vector3;
  radius: number;
  /** Further along it, on the other side of the hand from the little finger */
  beside: THREE.Vector3;
}

/** Around a bar; back: usually towards the wrist, which follows the forearm */
function around(
  { p, along, radius, beside }: Tube,
  back: THREE.Vector3,
  surface: Surface,
  scale: number,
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
  // Up for a hand on the tops, outwards for one in the drops
  const out = w.clone().cross(d);
  const slope = Math.atan2(-forearm.dot(d), Math.max(0.2, -forearm.dot(w)));
  const slant = clamp(slope, degToRad(SLANT[0]), degToRad(SLANT[1]));
  const axes: Axes = {
    forwards: w.clone().negate().applyAxisAngle(out, slant),
    index: d.clone().negate().applyAxisAngle(out, slant),
    back: out,
  };
  const far = radius / scale + THICK;
  const laid = layPalm(axes, [[-ROOT, 0, -far], p], surface, scale);
  // Under the bar, beside the index
  const thumb = beside
    .clone()
    .addScaledVector(w, 0.2 * (radius + 9))
    .addScaledVector(out, -(radius + 9));
  const fingers = KNUCKLES.map(() => ({ on: surface, curled: false }));
  const side = new THREE.Plane().setFromNormalAndCoplanarPoint(out, thumb);
  side.constant -= 6;
  return { ...laid, fingers, under: surface, thumb, palm: side };
}

/**
 * On something which goes forwards under the palm, between the thumb and the
 * fingers, as the hood of a lever: how the hand turns on it, towards the outside,
 * then how much its back leans outwards, degrees
 */
const TURNED = { usual: 32, range: [24, 44] } as const;
const LEANT = { usual: 55, range: [38, 72] } as const;
/** Degrees of the wrist for 1 degree from these usual angles */
const HABIT = 0.35;
/** Where its axis goes through the hand, under its skin */
const SADDLE = [-34, 14] as const;

interface Beam {
  /** Forwards, up and outwards; from the place of the middle of the palm */
  frame: THREE.Matrix4;
  /** From its axis to its top */
  height: number;
  /** Wished place of the end of the thumb, in these axes, for a usual rider */
  thumb: THREE.Vector3;
}

function astride(
  { frame, height, thumb }: Beam,
  surfaces: Surfaces,
  scale: number,
): GripFor {
  const { body, all } = surfaces;
  const blade = body !== all;
  const back = frame.clone().invert();
  const axesFor = (turned: number, leant: number): Axes => {
    const [t, l] = [degToRad(turned), degToRad(leant)];
    const out = v3(0, Math.cos(l), Math.sin(l));
    const level = v3(0, Math.sin(l), -Math.cos(l));
    return {
      forwards: v3(Math.cos(t)).addScaledVector(level, -Math.sin(t)),
      index: v3(Math.sin(t)).addScaledVector(level, Math.cos(t)),
      back: out,
    };
  };
  const center = v3().applyMatrix4(frame);
  const outwards = v3(0, 0, 1).transformDirection(frame);
  const inner = new THREE.Plane().setFromNormalAndCoplanarPoint(
    outwards,
    center,
  );
  inner.constant += 12;
  const end = thumb.clone().multiplyScalar(scale).applyMatrix4(frame);
  return (forearm) => {
    const from = forearm.clone().transformDirection(back);
    let [best, least] = [[0, 0], Infinity];
    for (let t = TURNED.range[0]; t <= TURNED.range[1]; t++) {
      for (let l = LEANT.range[0]; l <= LEANT.range[1]; l++) {
        const bent = radToDeg(axesFor(t, l).forwards.angleTo(from));
        const odd = Math.hypot(t - TURNED.usual, l - LEANT.usual);
        const cost = bent + HABIT * odd;
        if (cost < least) [best, least] = [[t, l], cost];
      }
    }
    const { forwards, index, back: out } = axesFor(best[0], best[1]);
    const axes: Axes = {
      forwards: forwards.transformDirection(frame),
      index: index.transformDirection(frame),
      back: out.transformDirection(frame),
    };
    const far = height / scale + 30;
    const laid = layPalm(axes, [[...SADDLE, -far], center], body, scale);
    // Two fingers on the blade, if any; the others under the hood, behind it
    const fingers = KNUCKLES.map((_, i) => {
      const curled = blade && i > 1;
      return { on: curled ? body : all, curled };
    });
    return { ...laid, fingers, under: all, thumb: end, palm: inner };
  };
}

/** From the top of a hood to its axis */
const HOOD = 18;

function onHood(
  lever: NonNullable<Holds["lever"]>,
  surfaces: Surfaces,
  scale: number,
): GripFor {
  const [x, y] = lever.hood.palm;
  const lean = lever.hood.lean(x, y);
  const frame = leverPlace(lever).multiply(
    new THREE.Matrix4().makeTranslation(x, y - HOOD, lean),
  );
  return astride(
    { frame, height: HOOD, thumb: v3(42, 2, -27) },
    surfaces,
    scale,
  );
}

/** On the bend of a track bar, which goes forwards under the palm */
function onBend(
  points: THREE.Vector3[],
  at: number,
  radius: number,
  surfaces: Surfaces,
  scale: number,
): GripFor {
  const frame = new THREE.Matrix4().setPosition(points[at]);
  const thumb = v3(34, -10, -23);
  return astride({ frame, height: radius, thumb }, surfaces, scale);
}

/** Height of the axis of a forearm above the bar where it lies */
const FOREARM = 40;
/** Radius of the void in a relaxed fist */
const FIST = 11;

/** scale: of the rider, over the reference */
export function gripOf(holds: Holds, hands: Hands, scale = 1): GripFor {
  const { half, radius, girth, flat, lever } = holds;
  const points = barPoints(holds);
  const step = points[0].distanceTo(points[1]);
  const surfaces = surfacesOf(holds, points);
  const end = points[points.length - 1];
  /** The first point after a condition */
  const from = (start: (p: THREE.Vector3) => boolean): Tube => {
    const i = points.findIndex(start);
    const at = Math.min(Math.max(i < 0 ? 300 : i, 1), 299);
    const along = points[at + 1]
      .clone()
      .sub(points[at - 1])
      .normalize();
    const up = girth?.(at * step, 300 * step)[1] ?? radius;
    const inside = Math.max(0, Math.round(at - (BESIDE * scale) / step));
    return { p: points[at], along, radius: up, beside: points[inside] };
  };
  const front = Math.max(...half.map(([x]) => x));
  // The end of the tops, where the bend starts
  const corner = flat ? end.z : from(({ x }) => x > 0.12 * front).p.z;

  if (hands === "paws") {
    const { p, radius } = from(({ z }) => z > Math.min(0.75 * corner, 105));
    const rest = p.clone();
    rest.y += radius + FOREARM;
    // Closed on nothing: it only gives the shape of the hand
    const beside = v3(0, 14);
    const tube = { p: v3(), along: v3(0, -1), radius: FIST, beside };
    const fist: Surface = (q) => Math.hypot(q.x, q.z) - FIST;
    // The thumb lies on the fingers
    const under: Surface = (q) => fist(q) - 17 * scale;
    return (forearm) => {
      const grip = around(tube, v3(-1), fist, scale, forearm);
      return { ...grip, under, thumb: v3(14, 8, -30), rest };
    };
  }
  const hold = (tube: Tube, back: THREE.Vector3): GripFor => {
    return (forearm) => around(tube, back, surfaces.body, scale, forearm);
  };
  if (flat && hands !== "tops") {
    // The little finger is just before the end of the grip
    return hold(
      from(({ z }) => z > end.z - 5 - 41 * scale),
      v3(-1, 0.55),
    );
  }
  if (hands === "tops") {
    // On a flat bar, between the stem and the levers, which are after the grips
    const z = flat ? Math.max(end.z - 215, 72) : Math.min(corner - 38, 125);
    return hold(
      from((q) => q.z > z),
      v3(-1, 0.55),
    );
  }
  if (hands === "drops") {
    return hold(
      from(({ y }) => y < 0.74 * end.y),
      v3(-1, 0.25),
    );
  }
  if (lever) return onHood(lever, surfaces, scale);
  // The same place of a track bar, without levers: where it goes forwards
  const i = points.findIndex(
    ({ x, z }, i) => x > 0.2 * front && points[i + 1].z - z < 0.6 * step,
  );
  const at = clamp(i, 1, points.length - 2);
  return onBend(points, at, radius, surfaces, scale);
}
