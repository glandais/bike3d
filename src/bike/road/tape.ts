import * as THREE from "three";
import { sweep, v3 } from "../shapes.ts";

/* Handlebar tape over the housings, which are held along the bar under it */

/** Angles around the bar where they come out, from the front to the bottom */
export interface Exits {
  brake: number;
  shift: number;
}

/** A housing under the tape: its angle around the bar, and its radius */
export interface Taped {
  angle: number;
  radius: number;
}

/** Length of the finishing tape on the bare bar, mm */
export const BAND = 7;
/** Of the tape stretched over a housing */
const THICK = 1;
/** The first bit lies on the bar, then the bar has a groove for it, mm */
const GROOVE = [6, 34];
/** How much of the housing is still above the round tape, there */
const PROUD = 2.6;
/** From the clamp of a lever to where the hood hides the housings, mm */
const HOODED = [44, 16];

/** From the axis of the bar to the one of a housing which leaves the tape */
export const exitRadius = (tape: number, radius: number) => tape + radius - 0.6;

/** Around the bar at the start of its tape, square to it */
export function aroundBar(tangent: THREE.Vector3, angle: number) {
  const out = v3(Math.cos(angle), -Math.sin(angle));
  return out.addScaledVector(tangent, -out.dot(tangent)).normalize();
}

/** A round section, stretched over a smaller circle at a distance from it */
function over(round: number, far: number, small: number, angle: number) {
  if (far + small <= round) return round;
  const lean = Math.acos((round - small) / far);
  const off = Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle)));
  if (off >= lean) return round;
  const touch = Math.atan2(
    small * Math.sin(lean),
    far + small * Math.cos(lean),
  );
  // Straight from one circle to the other one
  if (off > touch) return round / Math.cos(lean - off);
  const side = far * Math.sin(off);
  return far * Math.cos(off) + Math.sqrt(small * small - side * side);
}

/**
 * Radius of the tape at a distance from its start, around a bar whose round
 * tape has this radius. lever: where the clamp of the lever is.
 */
export function tapeOver(
  tape: THREE.Curve<THREE.Vector3>,
  hoses: Taped[],
  lever: number,
): (d: number, theta: number, round: number) => number {
  if (!hoses.length) return (_d, _theta, round) => round;
  const tangent = tape.getTangentAt(0);
  // Same axes as the ones of its section
  const side = tape.computeFrenetFrames(1).normals[0];
  const up = side.clone().cross(tangent);
  const places = hoses.map(({ angle, radius }) => {
    const out = aroundBar(tangent, angle);
    return { at: Math.atan2(out.dot(up), out.dot(side)), radius };
  });
  const { smoothstep, lerp } = THREE.MathUtils;
  return (d, theta, round) => {
    const deep = smoothstep(d, GROOVE[0], GROOVE[1]);
    const hidden = smoothstep(d, lever - HOODED[0], lever - HOODED[1]);
    return Math.max(
      ...places.map(({ at, radius }) => {
        const small = radius + THICK;
        const far = lerp(
          exitRadius(round, radius),
          round + PROUD - small,
          deep,
        );
        return over(round, far - hidden * (PROUD + 0.5), small, theta - at);
      }),
    );
  };
}

/** Finishing tape around the start of the tape and the housings */
export function finishingTape(
  start: THREE.Vector3,
  dir: THREE.Vector3,
  [from, to]: [number, number],
  radius: (theta: number) => number,
): THREE.BufferGeometry {
  const at = (d: number) => start.clone().addScaledVector(dir, d);
  const segments = 2 * Math.round((to - from) / 0.8);
  return sweep(new THREE.LineCurve3(at(from), at(to)), {
    section: (t, theta) => {
      const edge = t === 0 || t === 1 ? 0.35 : 0;
      const r = radius(theta) - edge;
      return [r * Math.cos(theta), r * Math.sin(theta)];
    },
    segments,
    radial: 72,
  });
}
