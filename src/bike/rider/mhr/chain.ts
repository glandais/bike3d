import type { Rig } from "./rig.ts";

/*
 * Inverse kinematics of a limb: the angles, inside their limits, which put
 * joints on their targets, by the method of Levenberg and Marquardt
 */

/** A joint and where it should be; weight: how much it counts */
export interface Goal {
  joint: number;
  /** In the axes of the rig, cm */
  at: [number, number, number];
  weight: number;
}

/** What keeps an angle close to its usual value, against goals in cm */
const HABIT = 0.35;
/** Largest turn at once, rad */
const STRIDE = 0.5;
const NUDGE = 1e-3;

export class Chain {
  private readonly rig: Rig;
  readonly params: number[];
  private readonly joints: number[];

  /** joints: all the ones which move, parents first */
  constructor(rig: Rig, params: string[], joints: string[]) {
    this.rig = rig;
    this.params = params.map((name) => rig.param[name]);
    this.joints = joints.map((name) => rig.joint[name]);
    if ([...this.params, ...this.joints].includes(undefined!)) {
      throw new Error(`Unknown name in ${params} or ${joints}`);
    }
  }

  /** usual: values which the angles keep if they can. Gives what is left, cm */
  solve(goals: Goal[], usual: number[], rounds = 30): number {
    const { rig, params, joints } = this;
    const { limits } = rig.data;
    const m = goals.length * 3;
    const read = (out: Float64Array) => {
      rig.update(joints);
      goals.forEach(({ joint, at, weight }, i) => {
        for (let c = 0; c < 3; c++) {
          out[i * 3 + c] = weight * (rig.places[joint * 3 + c] - at[c]);
        }
      });
    };
    const cost = (left: Float64Array) =>
      left.reduce((sum, v) => sum + v * v, 0) +
      params.reduce(
        (sum, p, i) => sum + (HABIT * (rig.values[p] - usual[i])) ** 2,
        0,
      );
    let left = new Float64Array(m);
    let tried = new Float64Array(m);
    const slopes = params.map(() => new Float64Array(m));
    read(left);
    let now = cost(left);
    let damp = 0.05;
    for (let round = 0; round < rounds; round++) {
      params.forEach((p, i) => {
        const value = rig.values[p];
        rig.set(p, value + NUDGE);
        read(tried);
        rig.set(p, value);
        for (let k = 0; k < m; k++) slopes[i][k] = (tried[k] - left[k]) / NUDGE;
      });
      const start = params.map((p) => rig.values[p]);
      const pull = params.map((_, i) => {
        let sum = HABIT ** 2 * (usual[i] - start[i]);
        for (let k = 0; k < m; k++) sum -= slopes[i][k] * left[k];
        return sum;
      });
      const normal = params.map((_, i) =>
        params.map((_, j) => {
          let sum = i === j ? HABIT ** 2 : 0;
          for (let k = 0; k < m; k++) sum += slopes[i][k] * slopes[j][k];
          return sum;
        }),
      );
      // An angle at its limit, and which pushes against it, stays there
      const stuck = params.map(
        (p, i) =>
          (start[i] <= limits[2 * p] && pull[i] < 0) ||
          (start[i] >= limits[2 * p + 1] && pull[i] > 0),
      );
      let gain = -1;
      for (let attempt = 0; attempt < 6 && gain < 0; attempt++) {
        const step = solveLinear(
          normal.map((row, i) =>
            row.map((v, j) => {
              if (stuck[i] || stuck[j]) return i === j ? 1 : 0;
              return i === j ? v + damp : v;
            }),
          ),
          pull.map((v, i) => (stuck[i] ? 0 : v)),
        );
        const most = Math.max(...step.map(Math.abs));
        const short = most > STRIDE ? STRIDE / most : 1;
        params.forEach((p, i) =>
          rig.set(
            p,
            Math.min(
              Math.max(start[i] + short * step[i], limits[2 * p]),
              limits[2 * p + 1],
            ),
          ),
        );
        read(tried);
        const then = cost(tried);
        if (then <= now) {
          gain = now - then;
          now = then;
          [left, tried] = [tried, left];
          damp = Math.max(1e-3, damp * 0.3);
        } else {
          params.forEach((p, i) => rig.set(p, start[i]));
          damp *= 6;
        }
      }
      if (gain < 1e-6 * now + 1e-9) break;
    }
    rig.update(joints);
    return Math.sqrt(now);
  }
}

/** Symmetric and positive: by the method of Cholesky */
function solveLinear(a: number[][], b: number[]): number[] {
  const n = b.length;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j <= i; j++) {
      let sum = a[i][j];
      for (let k = 0; k < j; k++) sum -= a[i][k] * a[j][k];
      a[i][j] = i === j ? Math.sqrt(Math.max(sum, 1e-12)) : sum / a[j][j];
    }
  }
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < i; k++) b[i] -= a[i][k] * b[k];
    b[i] /= a[i][i];
  }
  for (let i = n - 1; i >= 0; i--) {
    for (let k = i + 1; k < n; k++) b[i] -= a[k][i] * b[k];
    b[i] /= a[i][i];
  }
  return b;
}
