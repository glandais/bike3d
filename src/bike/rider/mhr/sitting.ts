import { MathUtils, type Vector3 } from "three";
import type { Seat } from "../seat.ts";

/*
 * The flesh on the saddle: what would be inside goes up under the pelvis, and
 * aside along the thighs; the flesh around follows
 */

const { smoothstep } = MathUtils;
/** Between the shorts and the saddle, mm */
const GAP = 1.5;
/** How far the flesh around is pulled: steps between vertices, and its share */
const SPREAD = 6;
const SHARE = 0.93;
/** Where the thighs do not touch the saddle any more, below its top, mm */
const [FREE, CLEAR] = [70, 150];

export class Sitting {
  private readonly vertices: Uint32Array;
  /** Side of the body, on the z axis of the bike */
  private readonly sides: Int8Array;
  /** 0 under the pelvis, which is pushed up; 1 along the thighs */
  private readonly thigh: Float32Array;
  private readonly starts: Uint32Array;
  /** Where the pushes of the neighbours are */
  private readonly around: Uint32Array;
  private readonly push: Float32Array;
  private readonly held: Uint8Array;

  /** rest: cm; count: of the vertices which the legs move */
  constructor(rest: Float32Array, index: Uint32Array, count: number) {
    let crotch = Infinity;
    for (let i = 0; i < count; i++) {
      const [x, y] = [rest[i * 3], rest[i * 3 + 1]];
      if (Math.abs(x) < 0.7 && y > 60) crotch = Math.min(crotch, y);
    }
    const near = (i: number) => {
      const up = rest[i * 3 + 1] - crotch;
      const middle = Math.abs(rest[i * 3]);
      return i < count && up > -20 && up < 30 && middle < (up < 0 ? 12 : 15);
    };
    const beside = new Map<number, Set<number>>();
    for (let t = 0; t < index.length; t++) {
      const [a, b] = [index[t], index[t % 3 < 2 ? t + 1 : t - 2]];
      if (!near(a) || !near(b)) continue;
      for (const [i, j] of [
        [a, b],
        [b, a],
      ]) {
        if (!beside.has(i)) beside.set(i, new Set());
        beside.get(i)!.add(j);
      }
    }
    const rank = new Map([...beside.keys()].map((i, v) => [i, v]));
    this.vertices = Uint32Array.from(beside.keys());
    this.sides = Int8Array.from(this.vertices, (i) => -Math.sign(rest[i * 3]));
    this.thigh = Float32Array.from(this.vertices, (i) =>
      smoothstep(crotch - rest[i * 3 + 1], 0, 5),
    );
    const starts = [0];
    for (const all of beside.values()) starts.push(starts.at(-1)! + all.size);
    this.starts = Uint32Array.from(starts);
    this.around = Uint32Array.from(
      [...beside.values()].flatMap((all) =>
        [...all].map((i) => 2 * rank.get(i)!),
      ),
    );
    this.push = new Float32Array(this.vertices.length * 2);
    this.held = new Uint8Array(this.vertices.length);
  }

  /** at: where the saddle is, in the axes of the places, mm */
  sit(p: Float32Array, seat: Seat, at: Vector3): void {
    const { vertices, starts, around, push, held } = this;
    push.fill(0);
    held.fill(0);
    let touches = false;
    for (let v = 0; v < vertices.length; v++) {
      if (!this.leave(v, p, seat, at)) continue;
      held[v] = 1;
      touches = true;
    }
    if (!touches) return;
    const last = vertices.length - 1;
    for (let turn = 0; turn < SPREAD; turn++) {
      for (let n = 0; n <= last; n++) {
        // There and back, so that both sides get as much
        const v = turn % 2 ? last - n : n;
        let up = 0;
        let out = 0;
        for (let k = starts[v]; k < starts[v + 1]; k++) {
          up += push[around[k]];
          out += push[around[k] + 1];
        }
        const by = SHARE / (starts[v + 1] - starts[v]);
        // What touches the saddle may only go further
        if (held[v]) {
          if (up * by > push[v * 2]) push[v * 2] = up * by;
        } else {
          push[v * 2] = up * by;
          push[v * 2 + 1] = out * by;
        }
      }
    }
    // Some of it was pulled into the saddle
    for (let v = 0; v < vertices.length; v++) this.leave(v, p, seat, at);
    for (let v = 0; v < vertices.length; v++) {
      p[vertices[v] * 3 + 1] += push[v * 2];
      p[vertices[v] * 3 + 2] += push[v * 2 + 1];
    }
  }

  /** Pushes a vertex out of the saddle; returns whether it was inside */
  private leave(v: number, p: Float32Array, seat: Seat, at: Vector3): boolean {
    const { push, thigh, sides } = this;
    const i = this.vertices[v] * 3;
    const x = p[i] - at.x;
    const y = p[i + 1] + push[v * 2] - at.y;
    const z = p[i + 2] + push[v * 2 + 1] - at.z;
    const wide = seat.width(x);
    if (!wide || Math.abs(z) > wide + GAP) return false;
    const deep = seat.top(x, z) + GAP - y;
    if (deep <= 0) return false;
    const half = (wide + GAP) * (1 - smoothstep(deep, FREE, CLEAR));
    const side = sides[v] || 1;
    const left = half - side * z;
    if (left <= 0) return false;
    // Along its direction, until the top or the side
    const out = thigh[v];
    const up = 1 - out;
    const by = Math.min(up ? deep / up : Infinity, out ? left / out : Infinity);
    push[v * 2] += by * up;
    push[v * 2 + 1] += side * by * out;
    return true;
  }
}
