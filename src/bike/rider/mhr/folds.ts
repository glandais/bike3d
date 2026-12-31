import { MathUtils } from "three";

/*
 * Behind a bent knee, the thigh and the calf press on each other: their joints
 * alone would push one into the other, with faces turned over in the fold
 */

const { smoothstep } = MathUtils;
/** How many times each vertex goes towards the middle of its neighbours */
const TURNS = 14;
/** Then again, as the flesh which is given back is tight in the fold */
const LAST = 4;

/** How much a vertex belongs to the fold, from its place at rest, cm */
const inFold = (y: number, z: number) =>
  smoothstep(y, 36, 43) *
  // Under the hem of the shorts, which do not follow
  (1 - smoothstep(y, 53, 57)) *
  (1 - smoothstep(z, -4, 1));

/** Smooths the skin in the folds of the knees */
export class Folds {
  private readonly vertices: Uint32Array;
  private readonly shares: Float32Array;
  /** Where the neighbours of each vertex start; one more than the vertices */
  private readonly starts: Uint32Array;
  private readonly around: Uint32Array;
  private readonly next: Float32Array;
  /** Faces around these vertices: three vertices, then their ranks here or -1 */
  private readonly faces: Int32Array;
  private readonly normals: Float32Array;
  /** What the smoothing takes at rest, cm: it is given back */
  private readonly flesh: Float32Array;

  /** rest: cm; count: of the vertices which the legs move */
  constructor(rest: Float32Array, index: Uint32Array, count: number) {
    const beside = new Map<number, Set<number>>();
    for (let t = 0; t < index.length; t++) {
      const [a, b] = [index[t], index[t % 3 < 2 ? t + 1 : t - 2]];
      for (const [i, j] of [
        [a, b],
        [b, a],
      ]) {
        if (i >= count || !inFold(rest[i * 3 + 1], rest[i * 3 + 2])) continue;
        if (!beside.has(i)) beside.set(i, new Set());
        beside.get(i)!.add(j);
      }
    }
    this.vertices = Uint32Array.from(beside.keys());
    this.shares = Float32Array.from(this.vertices, (i) =>
      inFold(rest[i * 3 + 1], rest[i * 3 + 2]),
    );
    const starts = [0];
    for (const all of beside.values()) starts.push(starts.at(-1)! + all.size);
    this.starts = Uint32Array.from(starts);
    this.around = Uint32Array.from([...beside.values()].flatMap((s) => [...s]));
    this.next = new Float32Array(this.vertices.length * 3);
    this.normals = new Float32Array(this.vertices.length * 3);
    const rank = new Map([...beside.keys()].map((i, v) => [i, v]));
    const faces: number[] = [];
    for (let t = 0; t < index.length; t += 3) {
      const face = [index[t], index[t + 1], index[t + 2]];
      const ranks = face.map((i) => rank.get(i) ?? -1);
      if (ranks.some((v) => v >= 0)) faces.push(...face, ...ranks);
    }
    this.faces = Int32Array.from(faces);
    const smoothed = rest.slice();
    this.relax(smoothed, TURNS);
    this.look(smoothed);
    this.flesh = Float32Array.from(this.vertices, (i, v) => {
      let by = 0;
      for (let c = 0; c < 3; c++)
        by += (rest[i * 3 + c] - smoothed[i * 3 + c]) * this.normals[v * 3 + c];
      return by;
    });
  }

  /** unit: of the places, for 1 cm */
  smooth(p: Float32Array, unit: number): void {
    const { vertices, normals, flesh } = this;
    this.relax(p, TURNS);
    this.look(p);
    for (let v = 0; v < vertices.length; v++) {
      for (let c = 0; c < 3; c++)
        p[vertices[v] * 3 + c] += unit * flesh[v] * normals[v * 3 + c];
    }
    this.relax(p, LAST);
  }

  /** Normals of the vertices */
  private look(p: Float32Array): void {
    const { faces, normals } = this;
    normals.fill(0);
    for (let t = 0; t < faces.length; t += 6) {
      const [a, b, c] = [faces[t] * 3, faces[t + 1] * 3, faces[t + 2] * 3];
      const [ux, uy, uz] = [
        p[b] - p[a],
        p[b + 1] - p[a + 1],
        p[b + 2] - p[a + 2],
      ];
      const [vx, vy, vz] = [
        p[c] - p[a],
        p[c + 1] - p[a + 1],
        p[c + 2] - p[a + 2],
      ];
      for (let k = t + 3; k < t + 6; k++) {
        const n = faces[k] * 3;
        if (n < 0) continue;
        normals[n] += uy * vz - uz * vy;
        normals[n + 1] += uz * vx - ux * vz;
        normals[n + 2] += ux * vy - uy * vx;
      }
    }
    for (let n = 0; n < normals.length; n += 3) {
      const size = Math.hypot(normals[n], normals[n + 1], normals[n + 2]) || 1;
      for (let c = 0; c < 3; c++) normals[n + c] /= size;
    }
  }

  private relax(p: Float32Array, turns: number): void {
    const { vertices, shares, starts, around, next } = this;
    for (let turn = 0; turn < turns; turn++) {
      for (let v = 0; v < vertices.length; v++) {
        const by = shares[v] / (starts[v + 1] - starts[v]);
        for (let c = 0; c < 3; c++) {
          let sum = 0;
          for (let k = starts[v]; k < starts[v + 1]; k++)
            sum += p[around[k] * 3 + c];
          next[v * 3 + c] = (1 - shares[v]) * p[vertices[v] * 3 + c] + by * sum;
        }
      }
      for (let v = 0; v < vertices.length; v++) {
        for (let c = 0; c < 3; c++) p[vertices[v] * 3 + c] = next[v * 3 + c];
      }
    }
  }
}
