import * as THREE from "three";
import { v3 } from "../shapes.ts";
import type { Surface } from "./surface.ts";

/*
 * Right hand of the body which is drawn (see `mhr/`), for a rider of the
 * reference height. Its axes: from the wrist to the knuckles, towards the index,
 * and out of its back; from the middle of the knuckles, mm
 */

type Triple = [forwards: number, index: number, back: number];

export const WRIST: Triple = [-79.5, 0, 0];
/** From the index to the little finger */
export const KNUCKLES: readonly Triple[] = [
  [3.9, 31.8, -3.5],
  [4.9, 10, 4.5],
  [-0.1, -10.9, 2.5],
  [-8.8, -30.9, -3.5],
];
/** On the skin of the palm, but for the ball of the thumb, which moves */
const PALM: readonly Triple[] = [
  [4, 30, -18],
  [4, 10, -15],
  [2, -11, -15],
  [-4, -30, -15],
  [-10, 28, -24],
  [-10, 10, -17],
  [-12, -10, -18],
  [-14, -30, -20],
  [-24, 10, -24],
  [-26, -10, -21],
  [-28, -28, -23],
  [-40, -8, -27],
  [-42, -26, -25],
  [-56, -12, -29],
  [-56, -26, -26],
  [-68, -12, -30],
  [-68, -24, -25],
];
/** On its ball, which goes aside when it is pressed */
const BALL: readonly Triple[] = [
  [-16, 38, -27],
  [-22, 26, -34],
  [-32, 34, -40],
  [-32, 18, -37],
  [-50, 8, -38],
];
/** How far the skin is pressed, mm; the ball of the thumb is softer */
export const PRESSED = 1.5;
const SOFT = 6;

export interface Palm {
  wrist: THREE.Vector3;
  knuckles: THREE.Vector3[];
}

/** The axes of a hand: they have a length of 1, and are square */
export interface Axes {
  forwards: THREE.Vector3;
  index: THREE.Vector3;
  back: THREE.Vector3;
}

/**
 * Puts the palm on a surface: a point of the hand goes to a place, then the hand
 * comes closer or further, along its back, until its skin is pressed.
 */
export function layPalm(
  { forwards, index, back }: Axes,
  [point, place]: [Triple, THREE.Vector3],
  surface: Surface,
  scale: number,
): Palm {
  const turned = ([f, i, b]: Triple) =>
    v3()
      .addScaledVector(forwards, scale * f)
      .addScaledVector(index, scale * i)
      .addScaledVector(back, scale * b);
  const middle = place.clone().sub(turned(point));
  const skin = PALM.map(turned);
  const ball = BALL.map(turned);
  const p = v3();
  for (let i = 0; i < 12; i++) {
    let least = Infinity;
    for (const s of skin)
      least = Math.min(least, surface(p.copy(middle).add(s)));
    for (const s of ball) {
      const deep = surface(p.copy(middle).add(s)) + SOFT - PRESSED;
      least = Math.min(least, deep);
    }
    const by = -PRESSED - least;
    middle.addScaledVector(back, by);
    if (Math.abs(by) < 0.1) break;
  }
  return {
    wrist: turned(WRIST).add(middle),
    knuckles: KNUCKLES.map((k) => turned(k).add(middle)),
  };
}
