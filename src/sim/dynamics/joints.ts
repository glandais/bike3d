import type { ChainState } from "./drivetrain.ts";
import type { Params } from "./params.ts";
import type { Scheme } from "./scheme.ts";
import type { CyclicSystem } from "./solver.ts";

/**
 * Friction of the pins in their bushings: a moment against the rotation
 * between two links, which grows with their tension.
 */
export class Joints {
  /** Friction at the current speed, and its slope */
  private readonly friction: Float64Array;
  private readonly slope: Float64Array;

  constructor(n: number) {
    this.friction = new Float64Array(n);
    this.slope = new Float64Array(n);
  }

  /** along: see Links */
  add(
    d: ChainState,
    system: CyclicSystem,
    { now }: Scheme,
    p: Params,
    along: Float64Array,
  ): void {
    const { n, v, lastTension, jointFriction } = d;
    const { diagonal, next, skip, pins } = system;
    const { jointMoment, jointViscosity, jointSlip } = p;
    const arm = p.pinFriction * p.pinRadius;
    // Pin b, between the pins a and c
    for (let b = 0; b < n; b++) {
      const a = b === 0 ? n - 1 : b - 1;
      const c = b + 1 === n ? 0 : b + 1;
      const A = 2 * a;
      const B = 2 * b;
      const C = 2 * c;
      // Derivatives of the angle between the links by the moves of the pins
      const ax = -along[A + 1];
      const ay = along[A];
      const cx = -along[B + 1];
      const cy = along[B];
      const bx = -ax - cx;
      const by = -ay - cy;
      const rate =
        ax * v[A] +
        ay * v[A + 1] +
        bx * v[B] +
        by * v[B + 1] +
        cx * v[C] +
        cy * v[C + 1];
      const limit =
        jointMoment +
        arm * Math.max(Math.abs(lastTension[a]), Math.abs(lastTension[b]));
      const x = rate / jointSlip;
      const s = 1 / Math.sqrt(1 + x * x);
      const friction = x * s;
      const moment = limit * friction + jointViscosity * rate;
      // The friction is an unknown of its own: with the plain derivative, the
      // iterations cycle between the two directions of sliding
      const slope = (s / jointSlip) * (1 - jointFriction[b] * friction) * now;
      const k = limit * slope + jointViscosity * now;
      this.friction[b] = friction;
      this.slope[b] = slope;
      pins[A] -= moment * ax;
      pins[A + 1] -= moment * ay;
      pins[B] -= moment * bx;
      pins[B + 1] -= moment * by;
      pins[C] -= moment * cx;
      pins[C + 1] -= moment * cy;
      const kax = k * ax;
      const kay = k * ay;
      const kbx = k * bx;
      const kby = k * by;
      const kcx = k * cx;
      const kcy = k * cy;
      diagonal[3 * a] += kax * ax;
      diagonal[3 * a + 1] += kax * ay;
      diagonal[3 * a + 2] += kay * ay;
      diagonal[3 * b] += kbx * bx;
      diagonal[3 * b + 1] += kbx * by;
      diagonal[3 * b + 2] += kby * by;
      diagonal[3 * c] += kcx * cx;
      diagonal[3 * c + 1] += kcx * cy;
      diagonal[3 * c + 2] += kcy * cy;
      next[4 * a] += kbx * ax;
      next[4 * a + 1] += kbx * ay;
      next[4 * a + 2] += kby * ax;
      next[4 * a + 3] += kby * ay;
      next[4 * b] += kcx * bx;
      next[4 * b + 1] += kcx * by;
      next[4 * b + 2] += kcy * bx;
      next[4 * b + 3] += kcy * by;
      skip[4 * a] += kcx * ax;
      skip[4 * a + 1] += kcx * ay;
      skip[4 * a + 2] += kcy * ax;
      skip[4 * a + 3] += kcy * ay;
    }
  }

  /** Friction after the linear system */
  accept(d: ChainState, move: Float64Array, along: Float64Array): void {
    const { n, jointFriction } = d;
    for (let b = 0; b < n; b++) {
      const A = b === 0 ? 2 * n - 2 : 2 * b - 2;
      const B = 2 * b;
      const C = b + 1 === n ? 0 : B + 2;
      const turn =
        along[B] * (move[C + 1] - move[B + 1]) -
        along[B + 1] * (move[C] - move[B]) -
        along[A] * (move[B + 1] - move[A + 1]) +
        along[A + 1] * (move[B] - move[A]);
      const friction = this.friction[b] + this.slope[b] * turn;
      jointFriction[b] = Math.max(-1, Math.min(1, friction));
    }
  }
}
