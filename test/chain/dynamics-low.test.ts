import assert from "node:assert/strict";
import { test } from "node:test";
import { DynamicChain } from "../../src/sim/dynamics/index.ts";
import type { Params } from "../../src/sim/dynamics/params.ts";
import {
  NO_LOSS,
  SETUP,
  below,
  copy,
  energy,
  lowerPins,
  near,
} from "./dynamics-helpers.ts";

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
