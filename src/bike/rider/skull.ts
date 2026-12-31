import * as THREE from "three";
import { v3 } from "../shapes.ts";

/** Size of the boxes where the vertices are looked for, mm */
const BOX = 9;
type Box = [number, number, number];
const boxOf = (x: number, y: number, z: number): Box => [
  Math.floor(x / BOX),
  Math.floor(y / BOX),
  Math.floor(z / BOX),
];
const keyOf = (i: number, j: number, k: number) =>
  (i + 64) * 16384 + (j + 64) * 128 + k + 64;

/**
 * The skin of the head at rest, on which the straps lie. In the axes of the
 * helmet: x forwards, y up, z to the right, mm.
 */
export class Skull {
  private readonly boxes = new Map<number, number[]>();
  private readonly points: Float32Array;
  private readonly normals: Float32Array;

  /** place: at rest, in the axes of MHR; index: of the skin. middle: of the head */
  constructor(
    place: ArrayLike<number>,
    index: ArrayLike<number>,
    middle: THREE.Vector3,
  ) {
    const points: number[] = [];
    const rank = new Map<number, number>();
    const triangles: number[] = [];
    const isNear = (i: number) =>
      place[3 * i + 1] > middle.y - 170 && Math.abs(place[3 * i]) < 110;
    for (let t = 0; t < index.length; t += 3) {
      const three = [index[t], index[t + 1], index[t + 2]];
      if (!three.every(isNear)) continue;
      for (const i of three) {
        if (!rank.has(i)) {
          rank.set(i, points.length / 3);
          const [x, y, z] = [0, 1, 2].map((c) => place[3 * i + c]);
          points.push(z - middle.x, y - middle.y, -x);
        }
        triangles.push(rank.get(i)!);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(points, 3),
    );
    geometry.setIndex(triangles);
    geometry.computeVertexNormals();
    this.points = Float32Array.from(points);
    this.normals = geometry.attributes.normal.array as Float32Array;
    for (let i = 0; i < points.length; i += 3) {
      const key = keyOf(...boxOf(points[i], points[i + 1], points[i + 2]));
      if (!this.boxes.has(key)) this.boxes.set(key, []);
      this.boxes.get(key)!.push(i);
    }
  }

  /** Height over the skin, and its direction; null when it is far */
  over(p: THREE.Vector3): { high: number; out: THREE.Vector3 } | null {
    const [i, j, k] = boxOf(p.x, p.y, p.z);
    const { points, normals } = this;
    let [high, sum, a, b, d] = [0, 0, 0, 0, 0];
    for (let c = 0; c < 27; c++) {
      const [e, f, g] = [c % 3, Math.floor(c / 3) % 3, Math.floor(c / 9)];
      const box = this.boxes.get(keyOf(i - 1 + e, j - 1 + f, k - 1 + g));
      if (!box) continue;
      for (const o of box) {
        const x = p.x - points[o];
        const y = p.y - points[o + 1];
        const z = p.z - points[o + 2];
        const square = x * x + y * y + z * z;
        // It would count for nothing
        if (square > 160) continue;
        const w = Math.exp(-square / 18);
        high += w * (x * normals[o] + y * normals[o + 1] + z * normals[o + 2]);
        a += w * normals[o];
        b += w * normals[o + 1];
        d += w * normals[o + 2];
        sum += w;
      }
    }
    if (sum < 1e-6) return null;
    return { high: high / sum, out: v3(a, b, d).normalize() };
  }

  /**
   * A strap pulled tight around the head, through points which hold it; they
   * have to be out of the head. gap: under its middle.
   */
  wrap(holds: THREE.Vector3[], gap: number, count = 40): Strap {
    const lengths = holds.map((p, i) => (i ? p.distanceTo(holds[i - 1]) : 0));
    const total = lengths.reduce((a, b) => a + b);
    const path: THREE.Vector3[] = [];
    const held = new Set<number>();
    holds.forEach((p, i) => {
      if (i) {
        const n = Math.max(2, Math.round((count * lengths[i]) / total));
        for (let q = 1; q < n; q++)
          path.push(holds[i - 1].clone().lerp(p, q / n));
      }
      held.add(path.push(this.lift(p.clone(), gap)) - 1);
    });
    for (let turn = 0; turn < 160; turn++) {
      for (let i = 1; i < path.length - 1; i++) {
        // At the end, no sharp bend is left where it is held
        if (held.has(i) && turn < 145) continue;
        path[i].lerpVectors(path[i - 1], path[i + 1], 0.5);
        this.lift(path[i], gap);
      }
    }
    let outs = path.map((p, i) => {
      const over = this.over(p);
      if (over) return over.out;
      // Away from the middle of the head, where it leaves the skin
      const along = path[Math.min(i + 1, path.length - 1)]
        .clone()
        .sub(path[Math.max(i - 1, 0)])
        .normalize();
      const away = p.clone().setX(0.3 * p.x);
      return away.addScaledVector(along, -away.dot(along)).normalize();
    });
    for (let turn = 0; turn < 6; turn++) {
      outs = outs.map((n, i) =>
        n
          .clone()
          .multiplyScalar(2)
          .add(outs[Math.max(i - 1, 0)])
          .add(outs[Math.min(i + 1, outs.length - 1)])
          .normalize(),
      );
    }
    return { path, outs };
  }

  private lift(p: THREE.Vector3, gap: number): THREE.Vector3 {
    const over = this.over(p);
    if (over && over.high < gap) p.addScaledVector(over.out, gap - over.high);
    return p;
  }
}

/** Middle of a strap, and the side of it which is seen */
export interface Strap {
  path: THREE.Vector3[];
  outs: THREE.Vector3[];
}
