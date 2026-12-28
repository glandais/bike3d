import { FAR, NOWHERE, type ChainState } from "./drivetrain.ts";
import { NEGLIGIBLE } from "./links.ts";
import type { Params } from "./params.ts";
import type { Scheme } from "./scheme.ts";
import type { CyclicSystem } from "./solver.ts";
import { toothGap } from "./wheel.ts";

/** Rollers on the teeth and on the pulleys: they are pushed, never pulled */
export class Contacts {
  /** Rollers to include in the matrix before they touch: see Links.expected */
  readonly expected: Uint8Array;
  /** Force as an unknown, from the last linear system, N */
  private readonly solved: Float64Array;
  /** Rollers which touch in the current iteration */
  private readonly touching: Uint8Array;
  /** Normal x, y, its lever around the wheel (m), and the stiffness (N/m) */
  private readonly normal: Float64Array;
  /** Friction at the current speed, its slope, and its lever (m) */
  private readonly sliding: Float64Array;
  private readonly tooth: Float64Array = new Float64Array(4);
  /** Cosine and sine of each rotor */
  private readonly rotation: Float64Array = new Float64Array(8);

  constructor(n: number) {
    this.expected = new Uint8Array(n);
    this.solved = new Float64Array(n);
    this.touching = new Uint8Array(n);
    this.normal = new Float64Array(4 * n);
    this.sliding = new Float64Array(3 * n);
  }

  /** extra, extraRotors: see Links */
  add(
    d: ChainState,
    system: CyclicSystem,
    scheme: Scheme,
    p: Params,
    extra: Float64Array,
    extraRotors: Float64Array,
  ): void {
    const { n, q, v, a, w, wheels, wheel, seat, gap, gap1, gap2, push } = d;
    const { rotor, hub, hubTurn } = d;
    const { diagonal, border, rotorDiagonal, pins, rotors } = system;
    const { now, last, before, mixed, still, buckling } = scheme;
    const { expected, solved, touching, normal, sliding, tooth } = this;
    const { rotation } = this;
    const { toothStiffness, toothDamping, rollerSlip } = p;
    touching.fill(0);
    push.fill(0);
    gap.fill(FAR);
    for (let r = 0; r < a.length; r++) {
      rotation[2 * r] = Math.cos(a[r]);
      rotation[2 * r + 1] = Math.sin(a[r]);
    }
    for (let i = 0; i < n; i++) {
      const at = wheel[i];
      if (at === NOWHERE) continue;
      const shape = wheels[at];
      const r = rotor[at];
      const I = 2 * i;
      const e = 4 * i;
      const rx = q[I] - hub[2 * at];
      const ry = q[I + 1] - hub[2 * at + 1];
      let nx = 0;
      let ny = 0;
      let lever = 0;
      if (shape.smooth) {
        const distance = Math.sqrt(rx * rx + ry * ry);
        nx = rx / distance;
        ny = ry / distance;
        tooth[0] = distance - shape.radius;
        tooth[3] = -1 / distance;
        lever = -nx * hubTurn[2 * at] - ny * hubTurn[2 * at + 1];
      } else {
        const { teeth, tanHalfStep } = shape;
        const cos = rotation[2 * r];
        const sin = rotation[2 * r + 1];
        // From the axis to the seat, then the roller seen from there
        let k = seat[i];
        let dx = shape.cos[k] * cos - shape.sin[k] * sin;
        let dy = shape.sin[k] * cos + shape.cos[k] * sin;
        let x = rx * dx + ry * dy;
        let y = ry * dx - rx * dy;
        if (x > 0 && Math.abs(y) > x * tanHalfStep) {
          k += y > 0 ? 1 : -1;
          if (k < 0) k += teeth;
          else if (k >= teeth) k -= teeth;
          seat[i] = k;
          dx = shape.cos[k] * cos - shape.sin[k] * sin;
          dy = shape.sin[k] * cos + shape.cos[k] * sin;
          x = rx * dx + ry * dy;
          y = ry * dx - rx * dy;
        }
        toothGap(shape, x, Math.abs(y), tooth);
        const side = y < 0 ? -tooth[2] : tooth[2];
        nx = tooth[1] * dx - side * dy;
        ny = tooth[1] * dy + side * dx;
        lever = nx * ry - ny * rx;
      }
      const g = tooth[0];
      gap[i] = g;
      const known = mixed ? solved[i] : 0;
      const touches = g < 0 || known > 0;
      if (!touches && expected[i] === 0) continue;

      // The rows of the first 2 rotors, then the one of the cage: see CageSystem
      const row = r < 2 ? e + 2 * r : 4 * n + I;
      if (!touches) {
        const pull = -toothStiffness * g;
        extra[I] += pull * nx;
        extra[I + 1] += pull * ny;
        extraRotors[r] += pull * lever;
        diagonal[3 * i] += toothStiffness * nx * nx;
        diagonal[3 * i + 1] += toothStiffness * nx * ny;
        diagonal[3 * i + 2] += toothStiffness * ny * ny;
        border[row] += toothStiffness * lever * nx;
        border[row + 1] += toothStiffness * lever * ny;
        rotorDiagonal[r] += toothStiffness * lever * lever;
        continue;
      }

      touching[i] = 1;
      // The damping uses the rate of the gap: the matrix stays symmetric
      const rate = now * g + last * gap1[i] + before * gap2[i];
      const f = Math.max(0.1, 1 - toothDamping * rate);
      const force = -toothStiffness * g * f;
      let kn = toothStiffness * f;
      if (g < 0) kn -= toothStiffness * g * toothDamping * now;
      push[i] = force;
      normal[e] = nx;
      normal[e + 1] = ny;
      normal[e + 2] = lever;
      normal[e + 3] = kn;
      const tx = -ny;
      const ty = nx;
      const sideLever = shape.smooth
        ? -tx * hubTurn[2 * at] - ty * hubTurn[2 * at + 1]
        : tx * ry - ty * rx;
      // Along the tooth: its curvature, and the friction
      let kt = Math.max(buckling, (known > 0 ? known : force) * tooth[3]);
      let drag = 0;
      if (!still) {
        const slip =
          (tx * v[I] + ty * v[I + 1] + sideLever * w[r]) / rollerSlip;
        const s = 1 / Math.sqrt(1 + slip * slip);
        const friction = slip * s;
        // Same unknown of its own as in Joints
        const slope =
          (s / rollerSlip) * (1 - d.rollerFriction[i] * friction) * now;
        const grip = shape.smooth ? p.pulleyFriction : p.rollerFriction;
        const limit = grip * d.lastPush[i];
        sliding[3 * i] = friction;
        sliding[3 * i + 1] = slope;
        sliding[3 * i + 2] = sideLever;
        drag = -limit * friction;
        kt += limit * slope;
      }
      pins[I] += force * nx + drag * tx;
      pins[I + 1] += force * ny + drag * ty;
      rotors[r] += force * lever + drag * sideLever;
      diagonal[3 * i] += kn * nx * nx + kt * tx * tx;
      diagonal[3 * i + 1] += kn * nx * ny + kt * tx * ty;
      diagonal[3 * i + 2] += kn * ny * ny + kt * ty * ty;
      border[row] += kn * lever * nx + kt * sideLever * tx;
      border[row + 1] += kn * lever * ny + kt * sideLever * ty;
      rotorDiagonal[r] += kn * lever * lever + kt * sideLever * sideLever;
    }
  }

  /**
   * Forces and friction after the linear system. Returns the number of rollers
   * which land or leave.
   */
  accept(d: ChainState, move: Float64Array, turn: Float64Array): number {
    const { n, wheel, rotor, push, rollerFriction } = d;
    const { solved, touching, normal, sliding } = this;
    let changes = 0;
    for (let i = 0; i < n; i++) {
      let force = 0;
      let friction = 0;
      if (touching[i]) {
        const e = 4 * i;
        const nx = normal[e];
        const ny = normal[e + 1];
        const x = move[2 * i];
        const y = move[2 * i + 1];
        const angle = turn[rotor[wheel[i]]];
        const away = nx * x + ny * y + normal[e + 2] * angle;
        force = Math.max(0, push[i] - normal[e + 3] * away);
        const along = nx * y - ny * x + sliding[3 * i + 2] * angle;
        friction = sliding[3 * i] + sliding[3 * i + 1] * along;
        friction = Math.max(-1, Math.min(1, friction));
      }
      rollerFriction[i] = friction;
      if (
        force > 0 !== solved[i] > 0 &&
        Math.abs(force - solved[i]) > NEGLIGIBLE
      )
        changes++;
      solved[i] = force;
    }
    return changes;
  }

  /** Torque of the rollers on a rotor, N m */
  torqueOn(d: ChainState, r: number): number {
    let torque = 0;
    for (let i = 0; i < d.n; i++) {
      if (this.touching[i] && d.rotor[d.wheel[i]] === r) {
        torque += d.push[i] * this.normal[4 * i + 2];
      }
    }
    return torque;
  }

  /** The unknowns become the forces */
  publish(d: ChainState): void {
    d.push.set(this.solved);
  }

  /** The forces become the unknowns */
  adopt(d: ChainState): void {
    this.solved.set(d.push);
  }

  /** The rollers which touch now are expected to, further back on the line */
  expectTouching(): void {
    const { expected, touching } = this;
    for (let i = 0; i < expected.length; i++) {
      if (touching[i]) expected[i] = 1;
    }
  }
}
