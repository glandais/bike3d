import * as THREE from "three";
import { polygonField } from "../sculpt.ts";
import { type Field, turned } from "../shapes.ts";
import { PEDAL_FACE } from "./crank-shapes.ts";

/* What the clipless pedals have in common */

const { lerp } = THREE.MathUtils;

export type Points = [number, number][];

/** A pedal, on the z axis; its axle turns with the crank arm, not with the shoe */
export interface Pedal {
  view: THREE.Object3D;
  /** Inside of the view */
  axle: THREE.Object3D;
}

/** From the face of the crank arm to the middle of a road shoe */
export const AXLE = 52;
/** Outline with its corners rounded inside of it */
export function rounded(points: Points, r: number): Field {
  const next = (i: number) => points[(i + 1) % points.length];
  const area = points.reduce((s, [ax, ay], i) => {
    const [bx, by] = next(i);
    return s + ax * by - bx * ay;
  }, 0);
  // Each side moved inwards: its normal, and its distance from the origin
  const sides = points.map(([ax, ay], i) => {
    const [bx, by] = next(i);
    const length = Math.sign(area) * Math.hypot(bx - ax, by - ay);
    const [nx, ny] = [(ay - by) / length, (bx - ax) / length];
    return { nx, ny, d: nx * ax + ny * ay + r };
  });
  return polygonField(
    sides.map((b, i): [number, number] => {
      const a = sides.at(i - 1)!;
      const det = a.nx * b.ny - a.ny * b.nx;
      return [(a.d * b.ny - b.d * a.ny) / det, (a.nx * b.d - b.nx * a.d) / det];
    }),
    r,
  );
}

/** Height along x, through points given from the rear to the front */
export function heights(points: Points): (x: number) => number {
  return (x) => {
    if (x <= points[0][0]) return points[0][1];
    for (let i = 1; i < points.length; i++) {
      const [bx, by] = points[i];
      if (x > bx) continue;
      const [ax, ay] = points[i - 1];
      return lerp(ay, by, (x - ax) / (bx - ax));
    }
    return points[points.length - 1][1];
  };
}

/** A turned piece of the axle; along: from the face of the crank arm */
export const spun = (profile: Points, axle = AXLE): THREE.BufferGeometry =>
  turned(
    profile.map(([r, along]) => [r, along - axle]),
    { segments: 48 },
  );

/**
 * A piece drawn on the drive side, from the middle of the shoe. The bike moves
 * the pedal itself, for the crank arms of other widths.
 */
export function held(
  part: THREE.Object3D,
  side: 1 | -1,
  axle = AXLE,
): THREE.Group {
  const middle = new THREE.Group();
  middle.position.z = side * (PEDAL_FACE + axle);
  middle.add(part);
  part.scale.z = side;
  return middle;
}
