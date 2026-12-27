import { COG, NOWHERE, RING, type Drivetrain } from "./drivetrain.ts";

/** Between the pins of two runs which lie on each other, m: height of a plate */
const DISTANCE = 0.01;
/** N/m and N s/m: soft enough to be computed only once for each step */
const STIFFNESS = 2000;
const DAMPING = 0.5;
/** Runs which are laid across each other get apart smoothly, m */
const DEEPEST = 1e-3;

/**
 * The upper run of a chain far too long falls on the lower one, rests on it, and
 * folds on itself. Chains which can be ridden never get there.
 */
export class Runs {
  /** Force on each pin, N: x, y */
  readonly force: Float64Array;
  /** Run of each pin: 1 up, -1 down, 0 for none */
  private readonly run: Int8Array;

  constructor(n: number) {
    this.force = new Float64Array(2 * n);
    this.run = new Int8Array(n);
  }

  /** Forces of the next step, from the present state */
  update(d: Drivetrain): void {
    this.force.fill(0);
    this.findRuns(d);
    this.separate(d);
    this.unfold(d);
  }

  /** The upper run stays above the lower one */
  private separate({ n, q, v }: Drivetrain): void {
    const { force, run } = this;
    for (let i = 0; i < n; i++) {
      if (run[i] !== 1) continue;
      const x = q[2 * i];
      // The highest link of the lower run, under this pin
      let under = -1;
      let part = 0;
      let floor = -Infinity;
      for (let j = 0; j < n; j++) {
        if (run[j] !== -1) continue;
        const next = j + 1 === n ? 0 : j + 1;
        const x0 = q[2 * j];
        const x1 = q[2 * next];
        if (run[next] !== -1 || x < x0 === x < x1) continue;
        const t = (x - x0) / (x1 - x0);
        const y = q[2 * j + 1] + t * (q[2 * next + 1] - q[2 * j + 1]);
        if (y <= floor) continue;
        floor = y;
        under = j;
        part = t;
      }
      const depth = floor + DISTANCE - q[2 * i + 1];
      if (depth <= 0) continue;
      const next = under + 1 === n ? 0 : under + 1;
      const speed =
        v[2 * i + 1] - (1 - part) * v[2 * under + 1] - part * v[2 * next + 1];
      const push = STIFFNESS * Math.min(depth, DEEPEST) - DAMPING * speed;
      if (push <= 0) continue;
      force[2 * i + 1] += push;
      force[2 * under + 1] -= push * (1 - part);
      force[2 * next + 1] -= push * part;
    }
  }

  /** The pins of a run do not go through each other */
  private unfold({ n, q, v }: Drivetrain): void {
    const { force, run } = this;
    for (let i = 0; i < n; i++) {
      if (run[i] === 0) continue;
      const I = 2 * i;
      for (let j = i + 2; j < n; j++) {
        const J = 2 * j;
        const x = q[J] - q[I];
        const y = q[J + 1] - q[I + 1];
        const square = x * x + y * y;
        if (square >= DISTANCE * DISTANCE || run[j] !== run[i]) continue;
        // The last pin and the first one hold together
        if (square === 0 || i + n - j < 2) continue;
        const distance = Math.sqrt(square);
        const speed =
          (x * (v[J] - v[I]) + y * (v[J + 1] - v[I + 1])) / distance;
        const push = STIFFNESS * (DISTANCE - distance) - DAMPING * speed;
        if (push <= 0) continue;
        force[I] -= (push * x) / distance;
        force[I + 1] -= (push * y) / distance;
        force[J] += (push * x) / distance;
        force[J + 1] += (push * y) / distance;
      }
    }
  }

  /** The pins go from the chainring to the upper run, then to the sprocket */
  private findRuns({ n, q, wheel }: Drivetrain): void {
    const { run } = this;
    let last = NOWHERE;
    // Twice around, as the first pin may be anywhere
    for (let k = 0; k < 2 * n; k++) {
      const i = k % n;
      if (wheel[i] !== NOWHERE) {
        last = wheel[i];
        run[i] = q[2 * i + 1] < 0 ? -1 : 0;
      } else {
        run[i] = last === RING ? 1 : last === COG ? -1 : 0;
      }
    }
  }
}
