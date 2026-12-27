import assert from "node:assert/strict";
import { test } from "node:test";
import type { ChainSetup } from "../src/sim/chain.ts";
import { DynamicChain } from "../src/sim/dynamics/index.ts";
import {
  SETUP,
  below,
  largestMove,
  lowerPins,
  peakTension,
  run,
} from "./dynamics-helpers.ts";

/** The slack run swings, seen after some frames */
function plucked(setup: ChainSetup, frames: number): DynamicChain {
  const chain = new DynamicChain(setup);
  const { drivetrain: d } = chain.dynamics;
  for (const i of lowerPins(d)) {
    const part = (d.q[2 * i] - 0.05) / 0.27;
    if (part <= 0 || part >= 1) continue;
    d.v[2 * i + 1] += 0.6 * Math.sin(2 * Math.PI * part);
  }
  chain.dynamics.restart();
  run(chain, frames / 60, 0);
  return chain;
}

test("a tiny change of the dimensions does not stop the swing", (t) => {
  const setup = { ...SETUP, chainstay: 404 };
  const rest = new DynamicChain(setup).pins;
  let jump = 0;
  let error = 0;
  for (let frames = 1; frames <= 10; frames++) {
    for (const change of [{ chainstay: 404.01 }, { wear: 1e-5 }]) {
      const free = plucked(setup, frames);
      const changed = plucked(setup, frames);
      if (frames === 3) assert.ok(largestMove(rest, free.pins) > 10);
      changed.configure({ ...setup, ...change });
      jump = Math.max(jump, largestMove(free.pins, changed.pins));
      run(free, 0.1, 0);
      run(changed, 0.1, 0);
      error = Math.max(error, largestMove(free.pins, changed.pins));
    }
  }
  below(t, "jump, mm", jump, 0.2);
  below(t, "distance to the free swing after 0.1 s, mm", error, 1);
});

test("the wheel slides without a shock", (t) => {
  const setup = { ...SETUP, chainstay: 403 };
  for (const by of [0.01, 0.1, 1, 3]) {
    const chain = new DynamicChain(setup);
    run(chain, 15, 80);
    const before = chain.pins.slice();
    chain.configure({ ...setup, chainstay: setup.chainstay + by });
    // The front of the chain follows the drawn chainring at once
    below(t, "move, mm", largestMove(before, chain.pins), by + 0.01);
    below(t, `${by} mm, peak, N`, peakTension(chain, 0.6, 80), 700);
  }
});

test("a chain laid again does not change the speed of the bike", (t) => {
  let worst = 0;
  for (const [links, change] of [
    [98, { links: 99 }],
    [102, { wear: 0.004 }],
    [104, { links: 103 }],
    [110, { wear: 0.004 }],
    [110, { chainstay: 420 }],
    [98, { chainstay: 440 }],
  ] as const) {
    // The rider holds back the bike: the crank may be slower than the wheel
    for (const frames of [6, 12]) {
      const setup = { ...SETUP, links };
      const chain = new DynamicChain(setup);
      run(chain, 4, 80);
      run(chain, frames / 60, -80);
      const before = chain.wheelSpeed;
      chain.configure({ ...setup, ...change });
      worst = Math.max(worst, Math.abs(chain.wheelSpeed - before));
    }
  }
  below(t, "change, rad/s", worst, 0.001);
});

test("at rest, a change of the dimensions gives the new equilibrium", (t) => {
  const chain = new DynamicChain(SETUP);
  let setup = { ...SETUP };
  for (const change of [
    { chainstay: 405 },
    { wear: 0.002 },
    { bbDrop: 80 },
    { chainstay: 403.5 },
  ]) {
    setup = { ...setup, ...change };
    chain.configure(setup);
    const before = chain.pins.slice();
    run(chain, 2, 0);
    const moved = largestMove(before, chain.pins);
    below(t, `${JSON.stringify(change)}, mm`, moved, 0.01);
  }
});

test("the bike stops completely", (t) => {
  const chain = new DynamicChain(SETUP);
  run(chain, 4, 60);
  assert.ok(chain.moving);
  while (chain.moving && chain.time < 40) chain.step(1 / 60, 0);
  t.diagnostic(`after ${(chain.time - 4).toFixed(1)} s`);
  assert.ok(chain.time < 40);
  const before = chain.pins.slice();
  run(chain, 5, 0);
  below(t, "creep, mm", largestMove(before, chain.pins), 0.1);
});
