import assert from "node:assert/strict";
import type { TestContext } from "node:test";
import type { ChainSetup } from "../../src/sim/chain.ts";
import { COG, Drivetrain, RING } from "../../src/sim/dynamics/drivetrain.ts";
import { DynamicChain } from "../../src/sim/dynamics/index.ts";
import { DEFAULT_PARAMS, type Params } from "../../src/sim/dynamics/params.ts";
import { measureFit } from "../../src/sim/dynamics/placement.ts";
import { roadDrag } from "../../src/sim/dynamics/rider.ts";
import { createWheel } from "../../src/sim/dynamics/wheel.ts";

export const TAU = 2 * Math.PI;

export const SETUP: ChainSetup = {
  chainring: 51,
  sprocket: 15,
  chainstay: 406,
  bbDrop: 60,
  links: 98,
  wear: 0,
};

/** The complete tests take minutes: SLOW=1 npm test */
export const SLOW = process.env.SLOW === "1";

/** Same numbers from 0 to 1 at each run (mulberry32) */
export function createRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

/** Nothing takes energy from the chain */
export const NO_LOSS: Partial<Params> = {
  linkDamping: 0,
  toothDamping: 0,
  pinFriction: 0,
  jointMoment: 0,
  jointViscosity: 0,
  rollerFriction: 0,
  airDrag: 0,
};

/** Nobody on the bike, and no wind */
export const NO_RIDER: Partial<Params> = {
  legTorque: 0,
  rollingResistance: 0,
  dragArea: 0,
};

/** Chainstay, to 0.01 mm, which gives this slack to the chain, mm */
export function chainstayFor(
  setup: Omit<ChainSetup, "chainstay">,
  slack: number,
): number {
  const p = DEFAULT_PARAMS;
  const d = new Drivetrain(setup.links, [
    createWheel(setup.chainring, p),
    createWheel(setup.sprocket, p),
  ]);
  let [low, high] = [300, 600];
  while (high - low > 1e-3) {
    const middle = (low + high) / 2;
    if (measureFit(d, middle / 1000, p, setup.wear).slack * 1000 > slack)
      low = middle;
    else high = middle;
  }
  return Math.round(low * 100) / 100;
}

/** The measured value is shown with the result of the test */
export function near(
  t: TestContext,
  name: string,
  value: number,
  expected: number,
  tolerance: number,
): void {
  const text = `${name}: ${value.toPrecision(5)}, theory ${expected.toPrecision(5)}`;
  t.diagnostic(text);
  assert.ok(Math.abs(value / expected - 1) <= tolerance, text);
}

export function below(
  t: TestContext,
  name: string,
  value: number,
  limit: number,
) {
  const text = `${name}: ${value.toPrecision(4)}, limit ${limit}`;
  t.diagnostic(text);
  assert.ok(value < limit, text);
}

/** Dimensions of a chain with this slack, mm */
export const slackSetup = (
  chainring: number,
  sprocket: number,
  links: number,
  slack: number,
) => {
  const setup = { ...SETUP, chainring, sprocket, links };
  return { ...setup, chainstay: chainstayFor(setup, slack) };
};

export function run(chain: DynamicChain, seconds: number, rpm: number): void {
  for (let i = 0; i < Math.round(seconds * 60); i++) chain.step(1 / 60, rpm);
}

/** Largest distance between the same pins, mm */
export function largestMove(from: Float64Array, to: Float64Array): number {
  let largest = 0;
  for (let i = 0; i < from.length; i += 2) {
    const move = Math.hypot(to[i] - from[i], to[i + 1] - from[i + 1]);
    largest = Math.max(largest, move);
  }
  return largest;
}

/** Same chain in the same state, with other constants */
export function copy(
  chain: DynamicChain,
  params: Partial<Params>,
  setup = SETUP,
) {
  const result = new DynamicChain(setup, params);
  const from = chain.dynamics.drivetrain;
  const to = result.dynamics.drivetrain;
  to.q.set(from.q);
  to.v.set(from.v);
  to.a.set(from.a);
  to.w.set(from.w);
  const { torque, target, missing } = chain.dynamics.rider as unknown as Record<
    string,
    number
  >;
  Object.assign(result.dynamics.rider, { torque, target, missing });
  result.dynamics.restart();
  to.lastTension.set(from.lastTension);
  to.lastPush.set(from.lastPush);
  return result;
}

/** Mechanical energy of the pins, wheels, links and teeth, J */
export function energy(chain: DynamicChain, params: Partial<Params> = {}) {
  const p = { ...DEFAULT_PARAMS, ...params };
  const d = chain.dynamics.drivetrain;
  let pins = 0;
  let potential = 0;
  for (let i = 0; i < d.n; i++) {
    const [x, y] = [d.q[2 * i], d.q[2 * i + 1]];
    pins += (p.pinMass / 2) * (d.v[2 * i] ** 2 + d.v[2 * i + 1] ** 2);
    potential -= p.pinMass * (d.gx * x + d.gy * y);
    const length = linkLength(d, i);
    const stretch = Math.max(0, length - d.longest[i], d.shortest[i] - length);
    potential += (p.linkStiffness / 2) * stretch ** 2;
    potential += d.push[i] ** 2 / (2 * p.toothStiffness);
  }
  const wheels =
    (p.crankInertia * d.w[RING] ** 2 + p.wheelInertia * d.w[COG] ** 2) / 2;
  return { pins, total: pins + potential + wheels };
}

export function linkLength({ q, n }: Drivetrain, i: number): number {
  const j = (i + 1) % n;
  return Math.hypot(q[2 * j] - q[2 * i], q[2 * j + 1] - q[2 * i + 1]);
}

/** Pins of the lower run away from the teeth, from the rear to the front */
export function lowerPins({ q, n, wheel }: Drivetrain): number[] {
  return Array.from({ length: n }, (_, i) => i)
    .filter((i) => wheel[i] < 0 && q[2 * i + 1] < 0)
    .sort((a, b) => q[2 * a] - q[2 * b]);
}

/** Teeth by which the chain skipped since the crank and wheel were at 0 */
export function chainShift(chain: DynamicChain): number {
  const { a, wheels } = chain.dynamics.drivetrain;
  return (a[COG] * wheels[COG].teeth - a[RING] * wheels[RING].teeth) / TAU;
}

/** Means over a steady ride */
export function average(chain: DynamicChain, seconds: number, rpm: number) {
  const { dynamics } = chain;
  const { drivetrain: d, rider } = dynamics;
  const steps = Math.round(seconds / dynamics.h);
  const before = energy(chain).total;
  const mean = { upper: 0, lower: 0, input: 0, output: 0, crank: 0, wheel: 0 };
  for (let i = 0; i < steps; i++) {
    chain.step(dynamics.h, rpm);
    mean.upper += chain.upperTension / steps;
    mean.lower += chain.lowerTension / steps;
    mean.input += (rider.torque * d.w[RING]) / steps;
    mean.output -= (roadDrag(DEFAULT_PARAMS, d.w[COG]) * d.w[COG]) / steps;
    mean.crank -= d.w[RING] / steps;
    mean.wheel -= d.w[COG] / steps;
  }
  const loss =
    mean.input - mean.output - (energy(chain).total - before) / seconds;
  return { ...mean, loss };
}

/** The highest tension of a link during a ride, N */
export function peakTension(
  chain: DynamicChain,
  seconds: number,
  rpm: number,
): number {
  let peak = 0;
  for (let i = 0; i < seconds * 3000; i++) {
    chain.dynamics.substep(rpm);
    for (const t of chain.dynamics.drivetrain.tension) peak = Math.max(peak, t);
  }
  return peak;
}

/**
 * A chain which rides at a cadence for long enough: launched at its speed, with
 * the torque which holds it. From a stop, it takes 20 s to forget the start.
 */
export function cruising(
  setup: ChainSetup,
  rpm: number,
  params: Partial<Params> = {},
): DynamicChain {
  const p = { ...DEFAULT_PARAMS, ...params };
  const chain = new DynamicChain(setup, params);
  const crank = (rpm * TAU) / 60;
  const wheel = (crank * setup.chainring) / setup.sprocket;
  const power = -roadDrag(p, wheel) * wheel;
  chain.launch({ power, grade: 0 });
  // 1% is lost in the chain
  const missing = (-1.01 * power) / crank / p.cadenceIntegral;
  Object.assign(chain.dynamics.rider, { missing });
  run(chain, 2, rpm);
  return chain;
}
