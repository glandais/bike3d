/*
 * Skeleton of MHR, the body model of Meta, after the port to JavaScript of Human
 * Lab (both Apache 2.0, see public/licenses): parameters, then joints, then
 * bones. Its axes: x to the left, y up, z to the front, cm.
 */

/** Numbers for each joint: move, turn (Euler angles), and size as a power of 2 */
const PER_JOINT = 7;

export interface RigData {
  joints: string[];
  params: string[];
  /** Parent of each joint, always before it; -1 for the first one */
  parents: Int16Array;
  /** Of each joint in its parent: place, then turn as a quaternion */
  offsets: Float32Array;
  turns: Float32Array;
  /** Inverse of each joint at rest: place, quaternion, size */
  rest: Float32Array;
  /** What each parameter does: joint number, parameter, weight */
  target: Uint16Array;
  source: Uint16Array;
  weight: Float32Array;
  /** Least and most of each parameter */
  limits: Float32Array;
}

export class Rig {
  readonly data: RigData;
  readonly joint: Record<string, number>;
  readonly param: Record<string, number>;
  /** Values of the parameters, and what they give to the joints */
  readonly values: Float64Array;
  readonly moves: Float64Array;
  /** Of each joint, in space */
  readonly places: Float64Array;
  readonly turns: Float64Array;
  readonly sizes: Float64Array;
  /** Three rows of four per joint: from the body at rest to the posed one */
  readonly bones: Float32Array;

  constructor(data: RigData) {
    this.data = data;
    const byName = (names: string[]) =>
      Object.fromEntries(names.map((name, i) => [name, i]));
    this.joint = byName(data.joints);
    this.param = byName(data.params);
    const n = data.joints.length;
    this.values = new Float64Array(data.params.length);
    this.moves = new Float64Array(n * PER_JOINT);
    this.places = new Float64Array(n * 3);
    this.turns = new Float64Array(n * 4);
    this.sizes = new Float64Array(n);
    this.bones = new Float32Array(n * 12);
  }

  /** Changes a parameter; the joints wait for update */
  set(param: number, value: number): void {
    const by = value - this.values[param];
    if (!by) return;
    this.values[param] = value;
    const { source, target, weight } = this.data;
    for (let k = 0; k < source.length; k++) {
      if (source[k] === param) this.moves[target[k]] += weight[k] * by;
    }
  }

  /** Of these joints, parents first, or of all of them */
  update(joints?: ArrayLike<number>): void {
    const n = joints?.length ?? this.sizes.length;
    for (let i = 0; i < n; i++) this.place(joints ? joints[i] : i);
  }

  private place(j: number): void {
    const { places: t, turns: q, sizes, moves } = this;
    const { offsets, turns, parents } = this.data;
    const a = j * PER_JOINT;
    const [hx, hy, hz] = [moves[a + 3] / 2, moves[a + 4] / 2, moves[a + 5] / 2];
    const [cx, sx] = [Math.cos(hx), Math.sin(hx)];
    const [cy, sy] = [Math.cos(hy), Math.sin(hy)];
    const [cz, sz] = [Math.cos(hz), Math.sin(hz)];
    const ex = sx * cy * cz - cx * sy * sz;
    const ey = cx * sy * cz + sx * cy * sz;
    const ez = cx * cy * sz - sx * sy * cz;
    const ew = cx * cy * cz + sx * sy * sz;
    const k = j * 4;
    const [px, py, pz, pw] = [
      turns[k],
      turns[k + 1],
      turns[k + 2],
      turns[k + 3],
    ];
    let lx = pw * ex + px * ew + py * ez - pz * ey;
    let ly = pw * ey - px * ez + py * ew + pz * ex;
    let lz = pw * ez + px * ey - py * ex + pz * ew;
    let lw = pw * ew - px * ex - py * ey - pz * ez;
    const n = 1 / Math.sqrt(lx * lx + ly * ly + lz * lz + lw * lw);
    lx *= n;
    ly *= n;
    lz *= n;
    lw *= n;
    const i = j * 3;
    const tx = moves[a] + offsets[i];
    const ty = moves[a + 1] + offsets[i + 1];
    const tz = moves[a + 2] + offsets[i + 2];
    const size = 2 ** moves[a + 6];
    const m = parents[j];
    if (m < 0) {
      t[i] = tx;
      t[i + 1] = ty;
      t[i + 2] = tz;
      q[k] = lx;
      q[k + 1] = ly;
      q[k + 2] = lz;
      q[k + 3] = lw;
      sizes[j] = size;
      return;
    }
    const [ax, ay, az] = [q[m * 4], q[m * 4 + 1], q[m * 4 + 2]];
    const aw = q[m * 4 + 3];
    const s = sizes[m];
    const ux = ay * tz - az * ty;
    const uy = az * tx - ax * tz;
    const uz = ax * ty - ay * tx;
    t[i] = t[m * 3] + s * (tx + 2 * (aw * ux + ay * uz - az * uy));
    t[i + 1] = t[m * 3 + 1] + s * (ty + 2 * (aw * uy + az * ux - ax * uz));
    t[i + 2] = t[m * 3 + 2] + s * (tz + 2 * (aw * uz + ax * uy - ay * ux));
    q[k] = aw * lx + ax * lw + ay * lz - az * ly;
    q[k + 1] = aw * ly - ax * lz + ay * lw + az * lx;
    q[k + 2] = aw * lz + ax * ly - ay * lx + az * lw;
    q[k + 3] = aw * lw - ax * lx - ay * ly - az * lz;
    sizes[j] = s * size;
  }

  /** To call once the joints are updated */
  updateBones(): void {
    const { places: t, turns: q, sizes, bones } = this;
    const { rest } = this.data;
    for (let j = 0; j < sizes.length; j++) {
      const [ax, ay, az] = [q[j * 4], q[j * 4 + 1], q[j * 4 + 2]];
      const aw = q[j * 4 + 3];
      const b = j * 8;
      const [tx, ty, tz] = [rest[b], rest[b + 1], rest[b + 2]];
      const [rx, ry, rz] = [rest[b + 3], rest[b + 4], rest[b + 5]];
      const rw = rest[b + 6];
      const n = 1 / Math.hypot(rx, ry, rz, rw);
      const [bx, by, bz, bw] = [rx * n, ry * n, rz * n, rw * n];
      const ux = ay * tz - az * ty;
      const uy = az * tx - ax * tz;
      const uz = ax * ty - ay * tx;
      const s = sizes[j];
      const x = aw * bx + ax * bw + ay * bz - az * by;
      const y = aw * by - ax * bz + ay * bw + az * bx;
      const z = aw * bz + ax * by - ay * bx + az * bw;
      const w = aw * bw - ax * bx - ay * by - az * bz;
      const k = s * rest[b + 7];
      const o = j * 12;
      bones[o] = k * (1 - 2 * (y * y + z * z));
      bones[o + 1] = k * 2 * (x * y - z * w);
      bones[o + 2] = k * 2 * (x * z + y * w);
      bones[o + 3] = t[j * 3] + s * (tx + 2 * (aw * ux + ay * uz - az * uy));
      bones[o + 4] = k * 2 * (x * y + z * w);
      bones[o + 5] = k * (1 - 2 * (x * x + z * z));
      bones[o + 6] = k * 2 * (y * z - x * w);
      bones[o + 7] =
        t[j * 3 + 1] + s * (ty + 2 * (aw * uy + az * ux - ax * uz));
      bones[o + 8] = k * 2 * (x * z - y * w);
      bones[o + 9] = k * 2 * (y * z + x * w);
      bones[o + 10] = k * (1 - 2 * (x * x + y * y));
      bones[o + 11] =
        t[j * 3 + 2] + s * (tz + 2 * (aw * uz + ax * uy - ay * ux));
    }
  }
}
