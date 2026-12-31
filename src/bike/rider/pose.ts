import * as THREE from "three";
import type { Hands } from "../../rider.ts";
import { v3 } from "../shapes.ts";

/*
 * Pose of a rider whose hips, hands and feet are held by the bike: inverse
 * kinematics of limbs with two bones. Right side, x: forward, y: up, z: outwards
 */

/** Height of the rider that the parts of the body are drawn for, mm */
export const REFERENCE = 1790;

/**
 * Between the joints, for this height: the ones of the body which is drawn (see
 * `mhr/`), with its bent back and its shoulders as when they hold a bar. Its legs
 * have the proportions of Drillis and Contini.
 */
export const BODY = {
  thigh: 438,
  shin: 440,
  trunk: 518,
  upperArm: 289,
  forearm: 275,
  shoulder: 186,
  hip: 88,
  /** Of the hips above the saddle, and behind the middle of its clamp */
  seat: [15, 76],
  /** Of the ankle: above the sole, and behind the axle of the pedal */
  ankle: [125, 70],
} as const;

/** Straightest arm and most bent one: from the shoulder to the wrist, share */
const STRAIGHT = 0.985;
const BENT = 0.62;
/** How far the shoulders can come towards hands which are too far, mm */
const SHRUG = 60;

const { degToRad, radToDeg, clamp } = THREE.MathUtils;

/**
 * Joint between two bones, from a to c; pole: the side where it goes. Bones
 * which are too short are straight, towards c.
 */
export function bend(
  a: THREE.Vector3,
  c: THREE.Vector3,
  first: number,
  second: number,
  pole: THREE.Vector3,
): THREE.Vector3 {
  const axis = c.clone().sub(a);
  const far = clamp(
    axis.length(),
    Math.abs(first - second) + 1e-6,
    first + second,
  );
  axis.normalize();
  const along = (first ** 2 + far ** 2 - second ** 2) / (2 * far);
  const off = Math.sqrt(Math.max(0, first ** 2 - along ** 2));
  const side = pole.clone().addScaledVector(axis, -pole.dot(axis)).normalize();
  return a.clone().addScaledVector(axis, along).addScaledVector(side, off);
}

/** Angle at b, degrees: 180 when it is straight */
export const angleAt = (
  a: THREE.Vector3,
  b: THREE.Vector3,
  c: THREE.Vector3,
): number => radToDeg(a.clone().sub(b).angleTo(c.clone().sub(b)));

export interface UpperBody {
  hip: THREE.Vector3;
  shoulder: THREE.Vector3;
  elbow: THREE.Vector3;
  wrist: THREE.Vector3;
  /** Angle of the trunk, degrees */
  lean: number;
}

interface Held {
  hands: Hands;
  /** Wanted, degrees */
  lean: number;
  /** Middle of the hips */
  hip: THREE.Vector3;
  /** Of the hand on the bar */
  wrist: THREE.Vector3;
  /** Where the forearm lies on the bar, for paws */
  rest?: THREE.Vector3;
  /** Of the rider, over the reference */
  scale: number;
  /** How far the elbows go outwards, for 1 down */
  out?: number;
}

/** Elbows a bit outside of the shoulders, down and backwards */
export const ELBOW_OUT = 0.42;
/** From the middle of the bike to the wrist, when both fists touch, mm */
const APART = 84;
/** How far the level forearms may go inwards and outwards, rad */
const LEVEL_OUT = [-0.4, 0.6] as const;

export function poseUpperBody(held: Held): UpperBody {
  const { hands, hip, scale } = held;
  const [trunk, upper, fore] = [BODY.trunk, BODY.upperArm, BODY.forearm].map(
    (length) => length * scale,
  );
  const half = BODY.shoulder * scale;
  const shoulderAt = (lean: number) => {
    const a = degToRad(lean);
    return v3(hip.x + trunk * Math.cos(a), hip.y + trunk * Math.sin(a), half);
  };
  /** The one, up to the wanted one or not, where an error is the least */
  const search = (error: (lean: number) => number) => {
    let [best, least] = [0, Infinity];
    for (let lean = 5; lean <= 80; lean += 0.1) {
      const e = error(lean);
      if (e < least) [best, least] = [lean, e];
    }
    return best;
  };

  let { wrist } = held;
  if (hands === "level" || hands === "paws") {
    let elbow: THREE.Vector3;
    if (hands === "paws" && held.rest) {
      // It lies on the bar near the elbow, and the hands are close together
      const inwards = Math.asin(
        clamp((held.rest.z - APART * scale) / (0.75 * fore), 0, 1),
      );
      const dir = v3(Math.cos(inwards), 0, -Math.sin(inwards));
      elbow = held.rest.clone().addScaledVector(dir, -0.25 * fore);
      wrist = elbow.clone().addScaledVector(dir, fore);
    } else {
      // Below the shoulders, or a bit outside
      const out = clamp((half + 15 * scale - wrist.z) / fore, ...LEVEL_OUT);
      elbow = v3(wrist.x - fore * Math.sqrt(1 - out ** 2), wrist.y);
      elbow.z = wrist.z + fore * out;
    }
    const lean = search((lean) =>
      Math.abs(shoulderAt(lean).distanceTo(elbow) - upper),
    );
    const shoulder = shoulderAt(lean);
    // The arm keeps its length when the bar is too close or too far
    const missing = shoulder.distanceTo(elbow) - upper;
    shoulder.addScaledVector(
      elbow.clone().sub(shoulder).normalize(),
      clamp(missing, -SHRUG, SHRUG),
    );
    return { hip, shoulder, elbow, wrist, lean };
  }

  const [least, most] = [BENT, STRAIGHT].map((k) => k * (upper + fore));
  const lean = search((lean) => {
    const far = shoulderAt(lean).distanceTo(wrist);
    const out = Math.max(far - most, least - far, 0);
    // The arms first: the trunk is only as it was wanted when they allow it
    return 1000 * out + Math.abs(lean - held.lean);
  });
  const shoulder = shoulderAt(lean);
  const missing = shoulder.distanceTo(wrist) - most;
  if (missing > 0) {
    const towards = wrist.clone().sub(shoulder).normalize();
    shoulder.addScaledVector(towards, Math.min(missing, SHRUG * scale));
  }
  const pole = v3(-0.55, -1, held.out ?? ELBOW_OUT);
  const elbow = bend(shoulder, wrist, upper, fore, pole);
  return { hip, shoulder, elbow, wrist, lean };
}

export interface Leg {
  hip: THREE.Vector3;
  knee: THREE.Vector3;
  ankle: THREE.Vector3;
  /** Of the foot, from the horizontal: negative when the toes are down, rad */
  foot: number;
}

/** From the axle of a clipless pedal to the sole of the shoe, mm */
export const SOLE = 19;
/** The toes go down to reach a pedal which is too low, rad */
const STRETCH = 0.02;

/** pedal: on its axle, in the middle of the shoe; foot: its usual angle */
export function poseLeg(
  hip: THREE.Vector3,
  pedal: THREE.Vector3,
  foot: number,
  scale: number,
  sole: number = SOLE,
): Leg {
  const [thigh, shin] = [BODY.thigh * scale, BODY.shin * scale];
  const [behind, above] = [BODY.ankle[0] * scale, BODY.ankle[1] * scale + sole];
  const ankleAt = (angle: number) => {
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    return v3(
      pedal.x - behind * c - above * s,
      pedal.y - behind * s + above * c,
      pedal.z,
    );
  };
  let angle = foot;
  let ankle = ankleAt(angle);
  const most = 0.995 * (thigh + shin);
  for (let i = 0; i < 30 && ankle.distanceTo(hip) > most; i++) {
    angle -= STRETCH;
    ankle = ankleAt(angle);
  }
  const knee = bend(hip, ankle, thigh, shin, v3(1, 0.4, 0.04));
  return { hip, knee, ankle, foot: angle };
}
