import type { ToothedWheel } from "./wheel.ts";

/** Wheels of the arrays of 2 values */
export const RING = 0;
export const COG = 1;
/** Pin away from the teeth of both wheels */
export const NOWHERE = -1;

/** Distance given to a roller away from the teeth, m: as good as any other */
export const FAR = 0.002;

/**
 * Dimensions and state of the chain and of the wheels, in SI units. Origin on
 * the rear hub, bottom bracket along +x, y up. The pin i is at 2i (x) and
 * 2i + 1 (y); the link i goes from the pin i to the next one. The pins follow
 * each other from the front to the top, then to the rear and to the bottom.
 * Names in 1 and 2: same value one and two substeps before.
 */
export class Drivetrain {
  readonly n: number;
  /** Chainring, then sprocket */
  wheels: [ToothedWheel, ToothedWheel];
  chainstay = 0;
  /** Gravity: the plane is tilted on the bike, m/s² */
  gx = 0;
  gy = 0;
  /** Lengths of each link when it pulls, and when it is squeezed, m */
  readonly longest: Float64Array;
  readonly shortest: Float64Array;

  /** Pins, m and m/s */
  q: Float64Array;
  q1: Float64Array;
  q2: Float64Array;
  v: Float64Array;
  v1: Float64Array;
  v2: Float64Array;
  /** Crank and rear wheel, rad and rad/s */
  a: Float64Array = new Float64Array(2);
  a1: Float64Array = new Float64Array(2);
  a2: Float64Array = new Float64Array(2);
  w: Float64Array = new Float64Array(2);
  w1: Float64Array = new Float64Array(2);
  w2: Float64Array = new Float64Array(2);
  /** Lengths of the links, m */
  length: Float64Array;
  length1: Float64Array;
  length2: Float64Array;
  /** Distances of the rollers to the teeth, m */
  gap: Float64Array;
  gap1: Float64Array;
  gap2: Float64Array;

  /** Wheel near each pin (RING, COG or NOWHERE), and its nearest seat */
  readonly wheel: Int8Array;
  readonly seat: Int32Array;

  /** Tensions of the links, N: negative when squeezed */
  readonly tension: Float64Array;
  /** Forces of the teeth on the rollers, N */
  readonly push: Float64Array;
  /** Both, in the previous substep: they set the friction */
  readonly lastTension: Float64Array;
  readonly lastPush: Float64Array;
  /** Friction, from -1 to 1, of the joints and of the rollers on the teeth */
  readonly jointFriction: Float64Array;
  readonly rollerFriction: Float64Array;

  constructor(n: number, wheels: [ToothedWheel, ToothedWheel]) {
    this.n = n;
    this.wheels = wheels;
    const links = () => new Float64Array(n);
    const pins = () => new Float64Array(2 * n);
    [this.q, this.q1, this.q2] = [pins(), pins(), pins()];
    [this.v, this.v1, this.v2] = [pins(), pins(), pins()];
    [this.length, this.length1, this.length2] = [links(), links(), links()];
    [this.gap, this.gap1, this.gap2] = [links(), links(), links()];
    [this.longest, this.shortest] = [links(), links()];
    [this.tension, this.lastTension] = [links(), links()];
    [this.push, this.lastPush] = [links(), links()];
    [this.jointFriction, this.rollerFriction] = [links(), links()];
    this.wheel = new Int8Array(n).fill(NOWHERE);
    this.seat = new Int32Array(n);
  }

  /** The present becomes the past; the arrays of the present are to be filled */
  rotateHistory(): void {
    let t = this.q2;
    this.q2 = this.q1;
    this.q1 = this.q;
    this.q = t;
    t = this.v2;
    this.v2 = this.v1;
    this.v1 = this.v;
    this.v = t;
    t = this.a2;
    this.a2 = this.a1;
    this.a1 = this.a;
    this.a = t;
    t = this.w2;
    this.w2 = this.w1;
    this.w1 = this.w;
    this.w = t;
    t = this.length2;
    this.length2 = this.length1;
    this.length1 = this.length;
    this.length = t;
    t = this.gap2;
    this.gap2 = this.gap1;
    this.gap1 = this.gap;
    this.gap = t;
  }

  /** Nearest seat of each roller which may touch the teeth */
  findSeats(): void {
    const { n, q, a, chainstay, wheel, seat, wheels } = this;
    const ring = wheels[RING];
    const cog = wheels[COG];
    const ringReach = (ring.tip + FAR) ** 2;
    const cogReach = (cog.tip + FAR) ** 2;
    for (let i = 0; i < n; i++) {
      const y = q[2 * i + 1];
      const x = q[2 * i];
      const front = x - chainstay;
      if (front * front + y * y < ringReach) {
        wheel[i] = RING;
        seat[i] = nearestSeat(ring, Math.atan2(y, front) - a[RING]);
      } else if (x * x + y * y < cogReach) {
        wheel[i] = COG;
        seat[i] = nearestSeat(cog, Math.atan2(y, x) - a[COG]);
      } else {
        wheel[i] = NOWHERE;
      }
    }
  }
}

function nearestSeat({ teeth, step }: ToothedWheel, angle: number): number {
  const k = Math.round(angle / step) % teeth;
  return k < 0 ? k + teeth : k;
}
