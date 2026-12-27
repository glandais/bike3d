import type { Drivetrain } from "./drivetrain.ts";
import type { Params } from "./params.ts";
import type { Scheme } from "./scheme.ts";
import type { CyclicSystem } from "./solver.ts";

/** A change smaller than this one does not matter to the iterations, N */
export const NEGLIGIBLE = 0.05;

/**
 * Tensions of the links: stiff springs with a play. A link pulls above its
 * longest length, is squeezed below its shortest one, and is loose in between.
 */
export class Links {
  /** From pin i to the next one, divided by its length, 1/m */
  readonly along: Float64Array;
  /**
   * Links to include in the matrix before they work: 1 pull, -1 squeezed. The
   * line search found that they are about to.
   */
  readonly expected: Int8Array;
  /** Tension as an unknown, from the last linear system, N */
  private readonly solved: Float64Array;
  /** N/m, 0 for a loose link */
  private readonly stiffness: Float64Array;

  constructor(n: number) {
    this.along = new Float64Array(2 * n);
    this.expected = new Int8Array(n);
    this.solved = new Float64Array(n);
    this.stiffness = new Float64Array(n);
  }

  /** extra: right hand side known to the direction, not to the residual */
  add(
    d: Drivetrain,
    system: CyclicSystem,
    scheme: Scheme,
    p: Params,
    extra: Float64Array,
  ): void {
    const { n, q, length, length1, length2, longest, shortest, tension } = d;
    const { diagonal, next, pins } = system;
    const { now, last, before, mixed, buckling } = scheme;
    const { along, expected, solved, stiffness } = this;
    const { linkStiffness, linkDamping } = p;
    for (let i = 0; i < n; i++) {
      const j = i + 1 === n ? 0 : i + 1;
      const I = 2 * i;
      const J = 2 * j;
      let x = q[J] - q[I];
      let y = q[J + 1] - q[I + 1];
      const l = Math.sqrt(x * x + y * y) || 1e-9;
      x /= l;
      y /= l;
      length[i] = l;
      along[I] = x / l;
      along[I + 1] = y / l;

      const known = mixed ? solved[i] : 0;
      let t = 0;
      let k = 0;
      if (known > 0 || (known === 0 && l > longest[i])) {
        const e = l - longest[i];
        const rate = now * l + last * length1[i] + before * length2[i];
        const f = Math.max(0.1, 1 + linkDamping * rate);
        t = linkStiffness * e * f;
        k = linkStiffness * f;
        if (e > 0) k += linkStiffness * e * linkDamping * now;
        stiffness[i] = k;
      } else if (known < 0 || l < shortest[i]) {
        t = linkStiffness * (l - shortest[i]);
        k = stiffness[i] = linkStiffness;
      } else {
        stiffness[i] = 0;
        if (expected[i] !== 0) {
          const rest = expected[i] > 0 ? longest[i] : shortest[i];
          const pull = linkStiffness * (l - rest);
          k = linkStiffness;
          extra[I] += pull * x;
          extra[I + 1] += pull * y;
          extra[J] -= pull * x;
          extra[J + 1] -= pull * y;
        }
      }
      tension[i] = t;
      pins[I] += t * x;
      pins[I + 1] += t * y;
      pins[J] -= t * x;
      pins[J + 1] -= t * y;

      // Along the link its stiffness, across it the one of a string
      const across = Math.max(buckling, (known !== 0 ? known : t) / l);
      k -= across;
      const xx = k * x * x + across;
      const xy = k * x * y;
      const yy = k * y * y + across;
      diagonal[3 * i] += xx;
      diagonal[3 * i + 1] += xy;
      diagonal[3 * i + 2] += yy;
      diagonal[3 * j] += xx;
      diagonal[3 * j + 1] += xy;
      diagonal[3 * j + 2] += yy;
      next[4 * i] -= xx;
      next[4 * i + 1] -= xy;
      next[4 * i + 2] -= xy;
      next[4 * i + 3] -= yy;
    }
  }

  /**
   * Tensions after the linear system. Returns the number of links which start
   * or stop working.
   */
  accept(d: Drivetrain, move: Float64Array): number {
    const { n, length, tension } = d;
    const { along, solved, stiffness } = this;
    let changes = 0;
    for (let i = 0; i < n; i++) {
      const I = 2 * i;
      const J = i + 1 === n ? 0 : I + 2;
      let t = 0;
      if (stiffness[i] !== 0) {
        const stretch =
          (move[J] - move[I]) * along[I] +
          (move[J + 1] - move[I + 1]) * along[I + 1];
        t = tension[i] + stiffness[i] * length[i] * stretch;
        // From one side of its play to the other one: loose before
        if (t * (solved[i] !== 0 ? solved[i] : tension[i]) < 0) t = 0;
      }
      if (
        (t !== 0) !== (solved[i] !== 0) &&
        Math.abs(t - solved[i]) > NEGLIGIBLE
      )
        changes++;
      solved[i] = t;
    }
    return changes;
  }

  /** The unknowns become the tensions */
  publish(d: Drivetrain): void {
    d.tension.set(this.solved);
  }

  /** The tensions become the unknowns */
  adopt(d: Drivetrain): void {
    this.solved.set(d.tension);
  }

  /** The links which work now are expected to, further back on the line */
  expectWorking(d: Drivetrain): void {
    const { n, tension } = d;
    for (let i = 0; i < n; i++) {
      if (tension[i] !== 0) this.expected[i] = tension[i] > 0 ? 1 : -1;
    }
  }
}
