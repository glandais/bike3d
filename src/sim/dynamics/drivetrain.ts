import type { ToothedWheel } from "./wheel.ts";

/** Wheels of the arrays of 2 values */
export const RING = 0;
export const COG = 1;
/** Pin away from the teeth of both wheels */
export const NOWHERE = -1;

/** Distance given to a roller away from the teeth, m: as good as any other */
export const FAR = 0.002;

/**
 * State of a chain and of the wheels it goes around, in SI units. Origin on the
 * rear hub, y up. The pin i is at 2i (x) and 2i + 1 (y); the link i goes from
 * the pin i to the next one. The rotors are what turns: each wheel is on one.
 * Names in 1 and 2: same value one and two substeps before.
 */
export abstract class ChainState {
  readonly n: number;
  readonly wheels: ToothedWheel[];
  /** Of each wheel */
  readonly rotor: Int8Array;
  /** Centre of each wheel: x, y, m */
  readonly hub: Float64Array;
  /** Its move when its rotor turns, for a pulley: x, y, m/rad */
  readonly hubTurn: Float64Array;
  /** Gravity, m/s² */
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
  /** Rotors, rad and rad/s */
  a: Float64Array;
  a1: Float64Array;
  a2: Float64Array;
  w: Float64Array;
  w1: Float64Array;
  w2: Float64Array;
  /** Lengths of the links, m */
  length: Float64Array;
  length1: Float64Array;
  length2: Float64Array;
  /** Distances of the rollers to the teeth, m */
  gap: Float64Array;
  gap1: Float64Array;
  gap2: Float64Array;

  /** Wheel near each pin, or NOWHERE, and its nearest seat */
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

  /** rotor: the one of each wheel; rotors: how many there are */
  constructor(
    n: number,
    wheels: ToothedWheel[],
    rotor: readonly number[],
    rotors: number,
  ) {
    this.n = n;
    this.wheels = wheels;
    this.rotor = Int8Array.from(rotor);
    this.hub = new Float64Array(2 * wheels.length);
    this.hubTurn = new Float64Array(2 * wheels.length);
    const turns = () => new Float64Array(rotors);
    [this.a, this.a1, this.a2] = [turns(), turns(), turns()];
    [this.w, this.w1, this.w2] = [turns(), turns(), turns()];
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

  /** Wheel of each roller which may touch the teeth, and its nearest seat */
  abstract findSeats(): void;

  /** Puts the wheels which move with a rotor where they are now */
  placeHubs(): void {}
}

/**
 * Chain of a fixed gear: a chainring and a sprocket, each on its rotor. The
 * bottom bracket is along +x: the plane is tilted on the bike. The pins follow
 * each other from the front to the top, then to the rear and to the bottom.
 */
export class Drivetrain extends ChainState {
  declare readonly wheels: [ToothedWheel, ToothedWheel];

  constructor(n: number, wheels: [ToothedWheel, ToothedWheel]) {
    super(n, wheels, [RING, COG], 2);
  }

  get chainstay(): number {
    return this.hub[2 * RING];
  }

  set chainstay(length: number) {
    this.hub[2 * RING] = length;
  }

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

export function nearestSeat(
  { teeth, step }: ToothedWheel,
  angle: number,
): number {
  const k = Math.round(angle / step) % teeth;
  return k < 0 ? k + teeth : k;
}
