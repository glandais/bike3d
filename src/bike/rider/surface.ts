import * as THREE from "three";
import { curveThrough, v3 } from "../shapes.ts";
import type { Holds } from "./bar-place.ts";

/* Surface of what the hands hold, from the middle of a bar */

/** Distance to the surface, mm: negative inside */
export type Surface = (p: THREE.Vector3) => number;

const STEPS = 300;

/** Points along a bar, at the same distance from each other */
export const barPoints = ({ half }: Holds): THREE.Vector3[] =>
  curveThrough(half.map((p) => v3(...p))).getSpacedPoints(STEPS);

/** The tube, with its tape or its grip, whose section may be flat */
function tube(holds: Holds, points: THREE.Vector3[]): Surface {
  const step = points[0].distanceTo(points[1]);
  const length = step * STEPS;
  const { radius, girth = () => [radius, radius] } = holds;
  const sections = points.map((p, i) => {
    const along = points[Math.min(i + 1, STEPS)]
      .clone()
      .sub(points[Math.max(i - 1, 0)])
      .normalize();
    const ahead = v3(1).addScaledVector(along, -along.x);
    // Where the bar goes forwards, it is round
    const flat = ahead.length() > 0.3;
    const [a, b] = girth(i * step, length);
    return { p, along, ahead: ahead.normalize(), a, b, flat };
  });
  const off = v3();
  return (q) => {
    let [best, far] = [0, Infinity];
    for (let i = 0; i <= STEPS; i++) {
      const d = points[i].distanceToSquared(q);
      if (d < far) [best, far] = [i, d];
    }
    const { p, along, ahead, a, b, flat } = sections[best];
    off.copy(q).sub(p);
    const past = off.dot(along);
    // Beyond its end
    const beyond = best === STEPS ? Math.max(0, past) : 0;
    off.addScaledVector(along, -past);
    const out = off.length();
    if (!flat || a === b) {
      const round = out - Math.min(a, b);
      return beyond ? Math.hypot(Math.max(round, 0), beyond) : round;
    }
    const u = off.dot(ahead);
    const v = Math.sqrt(Math.max(0, out ** 2 - u ** 2));
    const k = Math.hypot(u / a, v / b);
    if (k < 0.2) return -0.8 * Math.min(a, b);
    return (k * (k - 1)) / Math.hypot(u / a ** 2, v / b ** 2);
  };
}

/** From the axes of a lever to the ones of its bar */
export function leverPlace({
  hood,
  bar,
}: NonNullable<Holds["lever"]>): THREE.Matrix4 {
  const lever = new THREE.Object3D();
  lever.position.set(...bar.lever);
  lever.rotation.set(-(bar.tilt ?? 0), 0, bar.angle + (hood.pitch ?? 0));
  lever.updateMatrix();
  return lever.matrix;
}

export interface Surfaces {
  /** The bar, with the hood of its lever */
  body: Surface;
  /** The same with the blade */
  all: Surface;
}

export function surfacesOf(holds: Holds, points = barPoints(holds)): Surfaces {
  const bar = tube(holds, points);
  const { lever } = holds;
  if (!lever) return { body: bar, all: bar };
  const back = leverPlace(lever).invert();
  const solids = lever.solids();
  const q = v3();
  const [hood, blade] = solids.map((solid): Surface => {
    return (p) => {
      q.copy(p).applyMatrix4(back);
      return solid(q.x, q.y, q.z);
    };
  });
  const body: Surface = (p) => Math.min(bar(p), hood(p));
  return { body, all: (p) => Math.min(body(p), blade(p)) };
}
