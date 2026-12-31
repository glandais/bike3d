import * as THREE from "three";
import { type CorrectiveData, Correctives } from "./correctives.ts";
import { Mover } from "./drive.ts";
import { Folds } from "./folds.ts";
import { unpack } from "./pack.ts";
import type { Seat } from "../seat.ts";
import { Sitting } from "./sitting.ts";
import { Rig, type RigData } from "./rig.ts";

/** Joints which hold a vertex, at most */
export const HOLDERS = 6;

/** What tools/rider/bake.ts writes */
interface Meta {
  joints: string[];
  params: string[];
  /** cm for 1 */
  placeStep: number;
  shapeSteps: number[];
  /** Garments: name, and size in the index */
  layers: [name: string, count: number][];
  /** Vertices which the legs move; they are the first ones */
  moving: number;
}

type Arrays = Omit<RigData, "joints" | "params"> &
  Omit<CorrectiveData, "mix"> & {
    mix: Float32Array;
    places: Int16Array;
    /** Shape after shape, three numbers per vertex */
    moves: Int16Array;
    bones: Uint8Array;
    shares: Uint16Array;
    colors: Uint8Array;
    index: Uint32Array;
  };

/** The body of the rider in its clothes, which follows its skeleton */
export class RiderModel {
  readonly mover: Mover;
  readonly geometry = new THREE.BufferGeometry();
  readonly layers: string[];
  private readonly correctives: Correctives;
  private readonly folds: Folds;
  private readonly sitting: Sitting;
  /** What it sits on, and where its rails are */
  seat: { shape: Seat; at: THREE.Vector3 } | null = null;
  private readonly meta: Meta;
  private readonly arrays: Arrays;
  /** At rest, cm */
  private readonly rest: Float32Array;
  /** Faces of the moving vertices, in the index */
  private readonly near: Uint32Array;
  /** Attributes which the graphics card still has to take whole */
  private readonly whole = new Set<THREE.BufferAttribute>();

  constructor(file: ArrayBuffer) {
    const { meta, arrays } = unpack<Meta, Arrays>(file);
    this.meta = meta;
    this.arrays = arrays;
    const { joints, params } = meta;
    this.mover = new Mover(new Rig({ ...arrays, joints, params }));
    this.correctives = new Correctives(arrays, joints.length);
    const { places, colors, index } = arrays;
    this.rest = Float32Array.from(places, (v) => v * meta.placeStep);
    const attribute = (array: Float32Array | Uint8Array, unit = false) =>
      new THREE.BufferAttribute(array, 3, unit);
    const moved = () => {
      const a = attribute(new Float32Array(places.length));
      a.onUpload(() => this.whole.delete(a));
      return a.setUsage(THREE.DynamicDrawUsage);
    };
    this.geometry.setAttribute("position", moved());
    this.geometry.setAttribute("normal", moved());
    // Its square root was kept
    const linear = Uint8Array.from(colors, (v) => Math.round((v * v) / 255));
    this.geometry.setAttribute("color", attribute(linear, true));
    // For the grain of the skin and of the cloth, mm
    const place = this.rest.map((v) => v * 10);
    this.geometry.setAttribute("place", attribute(place));
    this.geometry.setIndex(new THREE.BufferAttribute(index, 1));
    let start = 0;
    this.layers = meta.layers.map(([name, count], i) => {
      this.geometry.addGroup(start, count, i);
      start += count;
      return name;
    });
    const near: number[] = [];
    for (let i = 0; i < index.length; i += 3) {
      const least = Math.min(index[i], index[i + 1], index[i + 2]);
      if (least < meta.moving) near.push(index[i], index[i + 1], index[i + 2]);
    }
    this.near = Uint32Array.from(near);
    this.folds = new Folds(this.rest, this.near, meta.moving);
    this.sitting = new Sitting(this.rest, this.near, meta.moving);
  }

  /** The bikes to draw are compared as texts, and there is only one model */
  toJSON(): string {
    return "rider";
  }

  /** legs: only what they move */
  update(legs = false): void {
    const { mover, correctives, meta, arrays, rest } = this;
    const { rig, unit } = mover;
    rig.update();
    rig.updateBones();
    correctives.update(rig);
    const { position, normal } = this.geometry.attributes;
    const p = position.array as Float32Array;
    const n = normal.array as Float32Array;
    const count = legs ? meta.moving : position.count;
    const { moves, bones: joints, shares } = arrays;
    const { bones } = rig;
    const size = rest.length;
    p.set(rest.subarray(0, count * 3));
    meta.shapeSteps.forEach((step, s) => {
      const by = step * correctives.amounts[s];
      const from = s * size;
      for (let i = 0; i < count * 3; i++) p[i] += by * moves[from + i];
    });
    for (let v = 0; v < count; v++) {
      const i = v * 3;
      const [x, y, z] = [p[i], p[i + 1], p[i + 2]];
      let a = 0;
      let b = 0;
      let c = 0;
      for (let q = v * HOLDERS; q < (v + 1) * HOLDERS; q++) {
        const w = shares[q];
        if (!w) break;
        const o = joints[q] * 12;
        a +=
          w *
          (bones[o] * x + bones[o + 1] * y + bones[o + 2] * z + bones[o + 3]);
        b +=
          w *
          (bones[o + 4] * x +
            bones[o + 5] * y +
            bones[o + 6] * z +
            bones[o + 7]);
        c +=
          w *
          (bones[o + 8] * x +
            bones[o + 9] * y +
            bones[o + 10] * z +
            bones[o + 11]);
      }
      const k = unit / 65535;
      p[i] = c * k;
      p[i + 1] = b * k;
      p[i + 2] = -a * k;
    }
    this.folds.smooth(p, unit);
    const { seat } = this;
    if (seat) this.sitting.sit(p, seat.shape, seat.at);
    this.shade(p, n, legs ? this.near : arrays.index, count);
    for (const a of [position, normal] as THREE.BufferAttribute[]) {
      a.clearUpdateRanges();
      // The legs may move before the rest of a new position is drawn
      if (!legs) this.whole.add(a);
      if (!this.whole.has(a)) a.addUpdateRange(0, count * 3);
      a.needsUpdate = true;
    }
    if (!legs) this.geometry.computeBoundingSphere();
    this.geometry.boundingBox = null;
  }

  private shade(
    p: Float32Array,
    n: Float32Array,
    index: Uint32Array,
    count: number,
  ): void {
    n.fill(0, 0, count * 3);
    for (let t = 0; t < index.length; t += 3) {
      const [a, b, c] = [index[t] * 3, index[t + 1] * 3, index[t + 2] * 3];
      const ux = p[b] - p[a];
      const uy = p[b + 1] - p[a + 1];
      const uz = p[b + 2] - p[a + 2];
      const vx = p[c] - p[a];
      const vy = p[c + 1] - p[a + 1];
      const vz = p[c + 2] - p[a + 2];
      const x = uy * vz - uz * vy;
      const y = uz * vx - ux * vz;
      const z = ux * vy - uy * vx;
      for (let k = t; k < t + 3; k++) {
        // The others do not change
        if (index[k] >= count) continue;
        const i = index[k] * 3;
        n[i] += x;
        n[i + 1] += y;
        n[i + 2] += z;
      }
    }
    for (let i = 0; i < count * 3; i += 3) {
      const size =
        1 / (Math.sqrt(n[i] ** 2 + n[i + 1] ** 2 + n[i + 2] ** 2) || 1);
      n[i] *= size;
      n[i + 1] *= size;
      n[i + 2] *= size;
    }
  }
}

let loading: Promise<RiderModel> | null = null;

/** Once, when a rider is wanted */
export function loadRider(): Promise<RiderModel> {
  loading ??= (async () => {
    const file = await fetch(new URL("./rider.bin", import.meta.url));
    if (!file.ok || !file.body) throw new Error(`Rider: ${file.status}`);
    const plain = file.body.pipeThrough(new DecompressionStream("gzip"));
    return new RiderModel(await new Response(plain).arrayBuffer());
  })();
  // Another try next time
  loading.catch(() => (loading = null));
  return loading;
}
