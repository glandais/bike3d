import * as THREE from "three";
import type { Solid } from "../sculpt.ts";

/* Layers of a shoe, cut in the surface of its last, with a clean edge */

export interface Skin {
  points: number[];
  normals: number[];
  index: number[];
}

export const skinOf = ({ attributes, index }: THREE.BufferGeometry): Skin => ({
  points: [...attributes.position.array],
  normals: [...attributes.normal.array],
  index: [...index!.array],
});

/** What is left of a surface where a tool is positive */
export function trim({ points, normals, index }: Skin, tool: Solid): Skin {
  const out: Skin = { points: [], normals: [], index: [] };
  const value = Float64Array.from({ length: points.length / 3 }, (_, i) =>
    tool(points[3 * i], points[3 * i + 1], points[3 * i + 2]),
  );
  const ids = new Map<number, number>();
  const count = value.length;
  /** A vertex, or where the edge between two of them is cut */
  const put = (a: number, b = a): number => {
    if (a > b) [a, b] = [b, a];
    const key = a * count + b;
    const known = ids.get(key);
    if (known !== undefined) return known;
    const t = a === b ? 0 : value[a] / (value[a] - value[b]);
    for (const [from, to] of [
      [points, out.points],
      [normals, out.normals],
    ]) {
      for (let c = 0; c < 3; c++)
        to.push(from[3 * a + c] + t * (from[3 * b + c] - from[3 * a + c]));
    }
    const id = out.points.length / 3 - 1;
    ids.set(key, id);
    return id;
  };
  for (let t = 0; t < index.length; t += 3) {
    const corners: number[] = [];
    for (let k = 0; k < 3; k++) {
      const [a, b] = [index[t + k], index[t + ((k + 1) % 3)]];
      if (value[a] >= 0) corners.push(put(a));
      if (value[a] >= 0 !== value[b] >= 0) corners.push(put(a, b));
    }
    for (let k = 2; k < corners.length; k++)
      out.index.push(corners[0], corners[k - 1], corners[k]);
  }
  return out;
}

/**
 * Mesh of a layer; high: over the surface, deep: where its edge goes down to.
 * The layer looks inwards when it is under it.
 */
export function layer(
  { points, normals, index }: Skin,
  high: number,
  deep: number,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const outs: number[] = [];
  const faces: number[] = [];
  const at = (i: number, by: number) =>
    [0, 1, 2].map((c) => points[3 * i + c] + by * normals[3 * i + c]);
  for (let i = 0; i < points.length; i++) {
    positions.push(points[i] + high * normals[i]);
    outs.push(normals[i]);
  }
  for (const i of index) faces.push(i);
  const count = points.length / 3;
  const sides = new Set<number>();
  for (let t = 0; t < index.length; t++)
    sides.add(index[t] * count + index[t % 3 < 2 ? t + 1 : t - 2]);
  const [along, out] = [new THREE.Vector3(), new THREE.Vector3()];
  for (const side of sides) {
    const [a, b] = [Math.floor(side / count), side % count];
    if (sides.has(b * count + a) || a === b) continue;
    const corners = [at(a, high), at(b, high), at(b, deep), at(a, deep)];
    along.fromArray(corners[1]).sub(out.fromArray(corners[0]));
    if (along.lengthSq() < 1e-10) continue;
    out.fromArray(normals, 3 * a);
    out.crossVectors(along, out).normalize();
    const first = positions.length / 3;
    for (const p of corners) {
      positions.push(...p);
      outs.push(out.x, out.y, out.z);
    }
    faces.push(first, first + 2, first + 1, first, first + 3, first + 2);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(positions, 3),
  );
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(outs, 3));
  geometry.setIndex(faces);
  return geometry;
}

/** The other side of a surface */
export function turnOver({ points, normals, index }: Skin): Skin {
  const turned = [...index];
  for (let t = 0; t < turned.length; t += 3)
    [turned[t], turned[t + 1]] = [turned[t + 1], turned[t]];
  return { points, normals: normals.map((v) => -v), index: turned };
}
