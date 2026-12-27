import assert from "node:assert/strict";
import { test } from "node:test";
import { DynamicChain } from "../src/sim/dynamics/index.ts";
import {
  DEFAULT_PARAMS as P,
  type Params,
} from "../src/sim/dynamics/params.ts";
import { CyclicSystem } from "../src/sim/dynamics/solver.ts";
import { createWheel, toothGap } from "../src/sim/dynamics/wheel.ts";
import {
  NO_LOSS,
  SETUP,
  below,
  copy,
  createRandom,
  energy,
  lowerPins,
  near,
  run,
} from "./dynamics-helpers.ts";

test("solves the cyclic system", (t) => {
  const n = 80;
  const size = 2 * n + 2;
  const random = createRandom(1);
  const system = new CyclicSystem(n);
  const matrix = Array.from({ length: size }, () => new Float64Array(size));
  const block = (
    values: Float64Array,
    at: number,
    row: number,
    col: number,
  ) => {
    for (let k = 0; k < 4; k++) {
      const v = 0.4 * (random() - 0.5);
      values[at + k] = v;
      matrix[row + (k >> 1)][col + (k & 1)] = v;
      matrix[col + (k & 1)][row + (k >> 1)] = v;
    }
  };
  for (let i = 0; i < n; i++) {
    block(system.next, 4 * i, 2 * ((i + 1) % n), 2 * i);
    block(system.skip, 4 * i, 2 * ((i + 2) % n), 2 * i);
    const xy = random() - 0.5;
    system.diagonal.set([4, xy, 5], 3 * i);
    matrix[2 * i][2 * i] = 4;
    matrix[2 * i + 1][2 * i + 1] = 5;
    matrix[2 * i][2 * i + 1] = matrix[2 * i + 1][2 * i] = xy;
    block(system.border, 4 * i, 2 * n, 2 * i);
  }
  for (let r = 0; r < 2; r++) {
    system.rotorDiagonal[r] = matrix[2 * n + r][2 * n + r] = 40;
  }
  const side = Float64Array.from({ length: size }, () => random() - 0.5);
  system.pins.set(side.subarray(0, 2 * n));
  system.rotors.set(side.subarray(2 * n));
  system.solve();
  const solution = [...system.pins, ...system.rotors];
  const errors = matrix.map((row, i) =>
    Math.abs(row.reduce((sum, v, j) => sum + v * solution[j], -side[i])),
  );
  below(t, "residual", Math.max(...errors), 1e-13);
});

test("the profile of the teeth has no step, and holds a roller", () => {
  const at = new Float64Array(4);
  const next = new Float64Array(4);
  for (const teeth of [10, 15, 25, 28, 51, 70]) {
    const wheel = createWheel(teeth, P);
    toothGap(wheel, wheel.radius, 0, at);
    assert.ok(
      Math.abs(at[0]) < 1e-12,
      "a seated roller is on the pitch circle",
    );
    // Around the roller seat, half a pitch away, the gap changes slowly
    const step = 1e-6;
    for (let x = wheel.radius; x < wheel.tip + 1e-3; x += 2e-4) {
      for (let y = 0; y < 5e-3; y += step) {
        toothGap(wheel, x, y, at);
        toothGap(wheel, x, y + step, next);
        assert.ok(
          Math.abs(next[0] - at[0]) < 1.01 * step,
          `${teeth} ${x} ${y}`,
        );
        assert.ok(Math.abs(Math.hypot(at[1], at[2]) - 1) < 1e-12);
      }
    }
  }
});

test("the teeth stay within ISO 606", () => {
  const degrees = 180 / Math.PI;
  const roller = 2 * P.rollerRadius;
  for (const z of [10, 15, 25, 28, 51, 70]) {
    const wheel = createWheel(z, P);
    const angle = 2 * Math.acos(wheel.cosHalf) * degrees;
    assert.ok(angle >= 120 - 90 / z - 1e-9 && angle <= 140 - 90 / z + 1e-9);
    const seat = P.rollerRadius + wheel.play;
    const looser = 0.505 * roller + 0.069e-3 * Math.cbrt(1000 * roller);
    assert.ok(seat >= 0.505 * roller && seat <= looser);
    const flank = wheel.flank - P.rollerRadius;
    assert.ok(flank >= 0.12 * roller * (z + 2));
    assert.ok(flank <= 0.008 * roller * (z * z + 180));
  }
});

test("converges with the substep", (t) => {
  const still = new DynamicChain({ ...SETUP, chainstay: 407 });
  run(still, 1, 0);
  const pluck = (rate: number): number[] => {
    const chain = copy(
      still,
      { ...NO_LOSS, substep: 1 / rate, tolerance: 1e-10, settledTolerance: 0 },
      { ...SETUP, chainstay: 407 },
    );
    const { dynamics } = chain;
    const d = dynamics.drivetrain;
    const pins = lowerPins(d);
    const [x0, x1] = [d.q[2 * pins[0]], d.q[2 * pins.at(-1)!]];
    for (const i of pins) {
      const part = (d.q[2 * i] - x0) / (x1 - x0);
      d.v[2 * i + 1] += 0.05 * Math.sin(Math.PI * part);
    }
    dynamics.restart();
    const heights: number[] = [];
    for (let k = 1; k <= rate / 10; k++) {
      dynamics.substep(0);
      if (k % (rate / 200)) continue;
      for (const i of pins) heights.push(1000 * d.q[2 * i + 1]);
    }
    return heights;
  };
  const reference = pluck(128000);
  const errors = [1000, 2000, 4000, 8000, 16000].map((rate) => {
    const squares = pluck(rate).map((y, i) => (y - reference[i]) ** 2);
    return Math.sqrt(squares.reduce((sum, e) => sum + e, 0) / squares.length);
  });
  const orders = errors.slice(1).map((e, i) => Math.log2(errors[i] / e));
  t.diagnostic(
    `errors, mm: ${errors.map((e) => e.toExponential(2)).join(" ")}`,
  );
  t.diagnostic(`orders: ${orders.map((o) => o.toFixed(2)).join(" ")}`);
  assert.ok(orders.every((order) => order >= 1.3));
});

test("a ride is close to the one with a tiny substep", (t) => {
  const start = new DynamicChain(SETUP);
  run(start, 10, 80);
  const ride = (rate: number, params = {}): number[] => {
    const chain = copy(start, { ...params, substep: 1 / rate });
    const pins: number[] = [];
    for (let k = 1; k <= rate / 2; k++) {
      chain.dynamics.substep(80);
      if (k % (rate / 200) === 0) pins.push(...chain.dynamics.drivetrain.q);
    }
    return pins;
  };
  const exact = ride(64000, { tolerance: 1e-8, settledTolerance: 0 });
  const errors = ride(3000).map((x, i) => 1000 * Math.abs(x - exact[i]));
  const square = errors.reduce((sum, e) => sum + e * e, 0);
  // Distances: 2 coordinates for each pin
  below(t, "rms, mm", Math.sqrt((2 * square) / errors.length), 0.1);
  below(
    t,
    "largest, mm",
    errors.reduce((a, b) => Math.max(a, b), 0),
    0.5,
  );
});

/** Chains which hang low, but can be ridden: worn, or with links too many */
const LOW_CHAINS = {
  "wear 1%": { ...SETUP, wear: 0.01 },
  "wear 2%": { ...SETUP, wear: 0.02 },
  "99 links": { ...SETUP, links: 99 },
  "100 links": { ...SETUP, links: 100 },
};

test("a low chain swings like with a tiny substep", (t) => {
  for (const [name, setup] of Object.entries(LOW_CHAINS)) {
    const still = new DynamicChain(setup);
    const swing = (params: Partial<Params>) => {
      const chain = copy(still, params, setup);
      const { dynamics } = chain;
      const d = dynamics.drivetrain;
      const rest = energy(chain).total;
      const pins = lowerPins(d);
      const [x0, x1] = [d.q[2 * pins[0]], d.q[2 * pins.at(-1)!]];
      for (const i of pins) {
        const part = (d.q[2 * i] - x0) / (x1 - x0);
        d.v[2 * i + 1] += 0.15 * Math.sin(2 * Math.PI * part);
      }
      dynamics.restart();
      const start = energy(chain).total - rest;
      for (let k = 1; k <= 0.25 / dynamics.h; k++) dynamics.substep(0);
      return (energy(chain).total - rest) / start;
    };
    const fine = { substep: 1 / 12000, tolerance: 1e-9, settledTolerance: 0 };
    near(t, `${name}, energy left`, swing({}), swing(fine), 0.03);
  }
});

test("a low chain keeps the energy of a swing without losses", (t) => {
  const setup = LOW_CHAINS["wear 1%"];
  const chain = copy(new DynamicChain(setup), NO_LOSS, setup);
  const { dynamics } = chain;
  const d = dynamics.drivetrain;
  const rest = energy(chain, NO_LOSS).total;
  const pins = lowerPins(d);
  const [x0, x1] = [d.q[2 * pins[0]], d.q[2 * pins.at(-1)!]];
  for (const i of pins) {
    const part = (d.q[2 * i] - x0) / (x1 - x0);
    d.v[2 * i + 1] += 0.15 * Math.sin(3 * Math.PI * part);
  }
  dynamics.restart();
  const start = energy(chain, NO_LOSS).total - rest;
  for (let k = 0; k < 1500; k++) dynamics.substep(0);
  const left = (energy(chain, NO_LOSS).total - rest) / start;
  t.diagnostic(`after 0.5 s: ${left.toFixed(3)}`);
  assert.ok(left > 0.7 && left < 1);
});

test("a low chain has no tension that a real one could not have", (t) => {
  for (const [name, setup] of Object.entries(LOW_CHAINS)) {
    const chain = new DynamicChain(setup);
    let pull = 0;
    let push = 0;
    let work = 0;
    for (const rpm of [100, -60, 80]) {
      for (let frame = 0; frame < 240; frame++) {
        const before = chain.dynamics.iterations;
        for (let k = 0; k < 50; k++) {
          chain.dynamics.substep(rpm);
          for (const v of chain.dynamics.drivetrain.tension) {
            pull = Math.max(pull, v);
            push = Math.max(push, -v);
          }
        }
        work += chain.dynamics.iterations - before;
      }
    }
    below(t, `${name}, pull, N`, pull, 5000);
    below(t, `${name}, push, N`, push, 1000);
    below(t, `${name}, linear systems by substep`, work / 36000, 3);
  }
});

test("each frame has a limited cost, and no time is lost", (t) => {
  for (const setup of [SETUP, ...Object.values(LOW_CHAINS)]) {
    const chain = new DynamicChain(setup);
    let most = 0;
    let time = 0;
    for (const rpm of [100, -60, 80]) {
      for (let frame = 0; frame < 240; frame++) {
        const before = chain.dynamics.iterations;
        chain.step(1 / 60, rpm);
        time += 1 / 60;
        most = Math.max(most, chain.dynamics.iterations - before);
      }
    }
    // About 24 µs for each one
    below(t, "linear systems in a frame", most, 200);
    below(t, "late, s", Math.abs(time - chain.time), 0.05);
  }
});

test("does not depend on the frame rate, and repeats exactly", (t) => {
  const ride = (dt: number): Float64Array => {
    const chain = new DynamicChain(SETUP);
    for (const rpm of [80, -60]) {
      for (let left = 6; left > 1e-9; left -= dt) {
        chain.step(Math.min(dt, left), rpm);
      }
    }
    return chain.pins;
  };
  const reference = ride(1 / 60);
  assert.deepEqual(ride(1 / 60), reference);
  for (const dt of [0.001, 1 / 144, 0.05, 0.2]) {
    const pins = ride(dt);
    const errors = pins.map((x, i) => Math.abs(x - reference[i]));
    below(t, `step ${dt.toFixed(4)} s, mm`, Math.max(...errors), 1e-6);
  }
});
