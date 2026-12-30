import * as THREE from "three";
import type { Materials } from "../materials.ts";
import { type Solid, polygonField, slab } from "../sculpt.ts";
import { type Field, v3 } from "../shapes.ts";
import { addMesh, aligned, lathe, line, sweep } from "../tubes.ts";

/* What the shifters of the flat bars are made of */

export type Points = [x: number, y: number][];

/** What is inside of all of them; k: size of the rounded edges */
export const within =
  (k: number, ...solids: Solid[]): Solid =>
  (x, y, z) => {
    let d = solids[0](x, y, z);
    for (let i = 1; i < solids.length; i++) {
      const e = solids[i](x, y, z);
      const h = Math.max(k - Math.abs(d - e), 0) / k;
      d = Math.max(d, e) + (h * h * k) / 4;
    }
    return d;
  };

/**
 * Sloping side of a flat part, from a height at its edge, which goes from a to b
 * with the part on its right, to another one further inside
 */
export function bevel(
  [ax, ay]: Points[number],
  [bx, by]: Points[number],
  edge: number,
  inset: number,
  inner: number,
): Solid {
  const length = Math.hypot(bx - ax, by - ay);
  const [nx, ny] = [(by - ay) / length, (ax - bx) / length];
  const up = Math.sign(inner - edge);
  const rise = Math.abs(inner - edge);
  const size = Math.hypot(rise, inset);
  return (x, y, z) =>
    (up * (z - edge) * inset - rise * ((x - ax) * nx + (y - ay) * ny)) / size;
}

/** Shape of the side, y and z, between two places along the bar */
export const across = (
  field: Field,
  x0: number,
  x1: number,
  r: number,
): Solid => {
  const flat = slab(field, x0, x1, r);
  return (x, y, z) => flat(y, z, x);
};
/** The same from x and z, along y */
export const upright = (
  field: Field,
  y0: number,
  y1: number,
  r: number,
): Solid => {
  const flat = slab(field, y0, y1, r);
  return (x, y, z) => flat(x, z, y);
};
/** Cross-head screw, whose head is at a point and looks along an axis */
export function addScrew(
  group: THREE.Object3D,
  m: Materials,
  at: THREE.Vector3,
  axis: THREE.Vector3,
  radius: number,
): void {
  const head: Points = [
    [0, -2.4],
    [radius, -2.4],
    [radius, -0.5],
    [0.8 * radius, -0.1],
    [0, 0.1],
  ];
  addMesh(group, aligned(lathe(head, 28), at.clone(), axis), m.steel);
  const across = Math.abs(axis.z) > 0.9 ? v3(1, 1) : v3(1, 0, 0);
  across.addScaledVector(axis, -across.dot(axis)).normalize();
  const other = across.clone().cross(axis);
  for (const dir of [across, other]) {
    const ends = [-1, 1].map((s) =>
      at
        .clone()
        .addScaledVector(dir, 0.62 * s * radius)
        .addScaledVector(axis, -0.06),
    );
    addMesh(
      group,
      sweep(line(ends[0], ends[1]), 0.2 * radius, { sides: 8 }),
      m.pit,
    );
  }
}

/** Head or nut with six sides around an axis */
export const hexagon = (radius: number, z0: number, z1: number): Solid =>
  slab(
    polygonField(
      Array.from({ length: 6 }, (_, i): [number, number] => [
        radius * Math.cos((i * Math.PI) / 3),
        radius * Math.sin((i * Math.PI) / 3),
      ]),
    ),
    z0,
    z1,
    0.35,
  );

/** Smooth line through points */
export const curve = (points: Points): Points =>
  new THREE.SplineCurve(points.map(([x, y]) => new THREE.Vector2(x, y)))
    .getPoints(5 * points.length)
    .map(({ x, y }) => [x, y]);
