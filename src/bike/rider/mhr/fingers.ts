import * as THREE from "three";
import { v3 } from "../../shapes.ts";
import { PRESSED } from "../hand.ts";
import type { Grip } from "../grips.ts";
import type { Surface } from "../surface.ts";
import type { Rig } from "./rig.ts";

/*
 * Fingers which close on what the hand holds: each one bends from its knuckle,
 * until its flesh touches the surface, then its next joints go on
 */

const { degToRad } = THREE.MathUtils;

const NAMES = ["index", "middle", "ring", "pinky"] as const;
/**
 * From the middle of each bone to the skin, under it, for the reference height:
 * near its joint, in its middle and at its end
 */
const FLESH = [
  [12.5, 11.5, 10],
  [9.5, 9, 8.5],
  [8.2, 7.8, 5.5],
];
const PLACES = [0.3, 0.65, 1];
/** Of the thumb, from the joint in the ball of the thumb */
const THUMB_FLESH = [
  [17, 15, 13],
  [11, 10.5, 10.5],
  [10.2, 9.5, 6.5],
];

/** Usual bends of an open finger, then the most of a closed one, degrees */
const OPEN = [-10, 14, 8];
const CLOSED = [84, 98, 58];
/** Of a curled finger which touches nothing, degrees */
const RELAXED = [55, 60, 30];
/** How bent it can be at first, from open to relaxed: the best one first */
const BENT = [1, 1.2, 1.4, 0.8, 0.6, 0.4, 0.2];
/** How the next joints follow the one which bends */
const FOLLOW = [
  [1, 0.7, 0.35],
  [0, 1, 0.5],
  [0, 0, 1],
];
/** Degrees */
const STEP = 3;
const FINEST = 0.4;

/** Usual angles of the thumb: across, bent, for its three joints; rad */
const THUMB_PARAMS = ["0_ry", "0_rz", "1_ry", "1_rz", "2_rz", "3_rz"];
const THUMB_STARTS = [-0.6, 0, 0.6].flatMap((across) =>
  [-0.6, 0, 0.6].flatMap((down) =>
    [-0.35, 0.35].flatMap((turned) =>
      [0, 0.6].flatMap((bent) =>
        [0.2, 0.7].map((end) => [across, down, turned, bent, end, end]),
      ),
    ),
  ),
);
/** How many of them are worth going on */
const KEPT = 4;
const THUMB_USUAL = [0, 0.1, 0, 0.1, 0.25, 0.3];

type JointAt = (name: string) => THREE.Vector3;

export class Fingers {
  private readonly rig: Rig;
  private readonly at: JointAt;
  private readonly joints: number[][];
  private readonly thumbJoints: number[];

  /** at: where a joint is, in the axes of the bike */
  constructor(rig: Rig, at: JointAt) {
    this.rig = rig;
    this.at = at;
    this.joints = NAMES.map((name) =>
      ["1", "2", "3", "_null"].map((n) => rig.joint[`r_${name}${n}`]),
    );
    this.thumbJoints = ["0", "1", "2", "3", "_null"].map(
      (n) => rig.joint[`r_thumb${n}`],
    );
  }

  /** In the axes of the bike; scale: of the rider */
  close({ fingers, under, thumb, palm }: Grip, scale: number): void {
    let before = RELAXED;
    fingers.forEach((finger, i) => {
      before = this.closeFinger(i, finger, scale, before);
    });
    this.closeThumb(under, thumb, palm, scale);
  }

  /** before: bends of the finger beside it. Gives its own ones, degrees */
  private closeFinger(
    i: number,
    { on: surface, curled }: Grip["fingers"][number],
    scale: number,
    before: number[],
  ): number[] {
    const { rig, at } = this;
    const name = `r_${NAMES[i]}`;
    const params = [1, 2, 3].map((n) => rig.param[`${name}${n}_rz`]);
    rig.set(rig.param[`${name}1_ry`], 0);
    const bends = [...OPEN];
    const p = v3();
    /** Of the first bone which touches the surface; 3: none */
    const touching = (from: number): number => {
      params.forEach((param, k) => rig.set(param, degToRad(bends[k])));
      rig.update(this.joints[i]);
      const [a, b, c, d] = ["1", "2", "3", "_null"].map((n) => at(name + n));
      const bones = [
        [a, b],
        [b, c],
        [c, d],
      ];
      for (let k = from; k < 3; k++) {
        for (let q = 0; q < 3; q++) {
          p.lerpVectors(bones[k][0], bones[k][1], PLACES[q]);
          if (surface(p) < scale * FLESH[k][q] - PRESSED) return k;
        }
      }
      return 3;
    };
    // Bent before it closes, if there is room for it
    for (const share of curled ? BENT : []) {
      OPEN.forEach((bend, j) => {
        bends[j] = THREE.MathUtils.lerp(bend, RELAXED[j], share);
      });
      if (touching(0) === 3) break;
      OPEN.forEach((bend, j) => (bends[j] = bend));
    }
    for (let k = 0; k < 3; k++) {
      let by = STEP;
      while (by >= FINEST && bends[k] < CLOSED[k]) {
        const last = [...bends];
        for (let j = k; j < 3; j++)
          bends[j] = Math.min(CLOSED[j], bends[j] + by * FOLLOW[k][j]);
        if (touching(k) === 3) continue;
        // Not so far
        last.forEach((bend, j) => (bends[j] = bend));
        by /= 2;
      }
    }
    if (bends[1] >= CLOSED[1]) {
      // It found nothing: it stays along the one which is beside it
      const alone = [...bends];
      const others = [1.2, 1].map((k) => RELAXED.map((bend) => k * bend));
      const free = [before, ...others].some((tried) => {
        tried.forEach((bend, j) => (bends[j] = bend));
        return touching(0) === 3;
      });
      if (!free) alone.forEach((bend, j) => (bends[j] = bend));
    }
    touching(0);
    return bends;
  }

  /** The thumb goes around the other side, without going through the fingers */
  private closeThumb(
    surface: Surface,
    wish: THREE.Vector3,
    palm: THREE.Plane,
    scale: number,
  ): void {
    const { rig, at } = this;
    const params = THUMB_PARAMS.map((n) => rig.param[`r_thumb${n}`]);
    const { limits } = rig.data;
    const others = [0, 1].map((i) =>
      ["1", "2", "3", "_null"].map((n) => at(`r_${NAMES[i]}${n}`)),
    );
    const segment = new THREE.Line3();
    const [p, near] = [v3(), v3()];
    const cost = (values: number[]): number => {
      params.forEach((param, k) => rig.set(param, values[k]));
      rig.update(this.thumbJoints);
      const joints = ["1", "2", "3", "_null"].map((n) => at(`r_thumb${n}`));
      let sum = 0.15 * joints[3].distanceToSquared(wish);
      for (let k = 0; k < 3; k++) {
        for (let q = 0; q < 3; q++) {
          p.lerpVectors(joints[k], joints[k + 1], PLACES[q]);
          const flesh = scale * THUMB_FLESH[k][q];
          const gap = surface(p) - flesh + PRESSED;
          if (gap < 0) sum += 20 * gap ** 2;
          else if (k) sum += 0.5 * Math.min(gap, 25) ** 2;
          if (!k) continue;
          for (const bones of others) {
            for (let b = 0; b < 3; b++) {
              segment.set(bones[b], bones[b + 1]);
              segment.closestPointToPoint(p, true, near);
              const apart = near.distanceTo(p) - flesh - 7.5 * scale;
              if (apart < 0) sum += 5 * apart ** 2;
            }
          }
        }
      }
      for (const joint of [joints[2], joints[3]])
        sum += 0.4 * Math.max(0, palm.distanceToPoint(joint)) ** 2;
      values.forEach((v, k) => (sum += 14 * (v - THUMB_USUAL[k]) ** 2));
      return sum;
    };
    let [best, least] = [THUMB_USUAL, Infinity];
    const starts = THUMB_STARTS.map((start) => ({ start, sum: cost(start) }))
      .sort((a, b) => a.sum - b.sum)
      .slice(0, KEPT);
    for (const { start, sum } of starts) {
      let [values, now] = [start, sum];
      for (let by = 0.3; by > 0.012;) {
        let better = false;
        for (let k = 0; k < params.length; k++) {
          for (const side of [by, -by]) {
            const tried = [...values];
            const [low, high] = [0, 1].map((n) => limits[2 * params[k] + n]);
            tried[k] = Math.min(Math.max(tried[k] + side, low), high);
            const then = cost(tried);
            if (then >= now) continue;
            [values, now, better] = [tried, then, true];
            break;
          }
        }
        if (!better) by /= 2;
      }
      if (now < least) [best, least] = [values, now];
    }
    cost(best);
  }
}
