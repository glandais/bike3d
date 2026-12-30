import assert from "node:assert/strict";
import { test } from "node:test";
import type { ChainSetup } from "../../src/sim/chain.ts";
import { DynamicChain } from "../../src/sim/dynamics/index.ts";
import {
  SETUP,
  SLOW,
  below,
  chainstayFor,
  largestMove,
  linkLength,
  peakTension,
  run,
} from "./dynamics-helpers.ts";

const WEARS = [0, 0.0025, 0.005, 0.01, 0.02];

/** Links too long, and rollers inside the teeth, mm */
function defects(chain: DynamicChain): { stretch: number; depth: number } {
  const d = chain.dynamics.drivetrain;
  let stretch = 0;
  let depth = 0;
  for (let i = 0; i < d.n; i++) {
    stretch = Math.max(stretch, linkLength(d, i) - d.longest[i]);
    depth = Math.max(depth, -d.gap[i]);
  }
  return { stretch: 1000 * stretch, depth: 1000 * depth };
}

/** Every slack from a tight chain to a loose one, new or worn */
function* scan(): Generator<ChainSetup> {
  const step = SLOW ? 0.02 : 0.3;
  for (const [chainring, sprocket, links] of [
    [51, 15, 98],
    [44, 11, 94],
    [50, 17, 96],
    [51, 15, 97],
  ]) {
    for (const wear of WEARS) {
      const setup = { ...SETUP, chainring, sprocket, links, wear };
      const [from, to] = [1.5, -1.2].map((slack) => chainstayFor(setup, slack));
      for (let chainstay = from; chainstay < to; chainstay += step) {
        yield { ...setup, chainstay };
      }
    }
  }
  // Two setups which were jammed on the tip of a tooth
  yield {
    ...SETUP,
    chainring: 50,
    sprocket: 17,
    chainstay: 395.84,
    links: 96,
    wear: 0.01,
  };
  yield {
    ...SETUP,
    chainring: 44,
    sprocket: 11,
    chainstay: 421.53,
    links: 94,
    wear: 0.01,
  };
}

test("the chain is laid at rest, on the teeth, whatever its wear", (t) => {
  let count = 0;
  const worst = { stretch: 0, depth: 0, moved: 0 };
  for (const setup of scan()) {
    const context = JSON.stringify(setup);
    const chain = new DynamicChain(setup);
    const check = () => {
      assert.notEqual(chain.status, "short", context);
      const { stretch, depth } = defects(chain);
      const before = chain.pins.slice();
      run(chain, 0.5, 0);
      const moved = largestMove(before, chain.pins);
      worst.stretch = Math.max(worst.stretch, stretch);
      worst.depth = Math.max(worst.depth, depth);
      worst.moved = Math.max(worst.moved, moved);
      assert.ok(stretch < 0.03 && depth < 0.03 && moved < 0.01, context);
    };
    check();
    run(chain, 0.5, 80);
    assert.ok(chain.wheelSpeed > 1, `it rides: ${context}`);
    chain.reset();
    check();
    count++;
  }
  t.diagnostic(`${count} setups, ${JSON.stringify(worst)} mm`);
});

test("nothing creeps after a reset", (t) => {
  for (const chainstay of [404, 406, 406.4]) {
    const chain = new DynamicChain({ ...SETUP, chainstay });
    const before = chain.pins.slice();
    run(chain, 5, 0);
    below(t, `${chainstay}, mm`, largestMove(before, chain.pins), 0.01);
    assert.equal(chain.moving, false);
  }
});

test("rides again when the chain is not too short any more", () => {
  const setup = {
    ...SETUP,
    chainring: 57,
    sprocket: 13,
    chainstay: 410.87,
    links: 100,
    wear: 0.02,
  };
  const chain = new DynamicChain(setup);
  run(chain, 3, 80);
  for (const [from, to] of [
    [0, 4],
    [4, 0],
  ]) {
    for (let k = 1; k <= 16; k++) {
      const chainstay = setup.chainstay + from + ((to - from) * k) / 16;
      chain.configure({ ...setup, chainstay });
      chain.step(1 / 60, 80);
      if (chain.status === "short") continue;
      const { stretch, depth } = defects(chain);
      assert.ok(stretch < 0.2 && depth < 0.2, `${chainstay}: ${stretch} mm`);
    }
    if (to > 0) assert.equal(chain.status, "short");
  }
  run(chain, 5, 80);
  assert.equal(chain.status, "ok");
  assert.equal(chain.recoveries, 0);
  assert.ok(chain.wheelSpeed > 20, `${chain.wheelSpeed} rad/s`);
});

test("a chain tighter than any real one is laid again", () => {
  const chain = new DynamicChain(SETUP);
  run(chain, 1, 0);
  // As if rollers were jammed on the teeth: nothing else gets there
  chain.dynamics.drivetrain.longest.fill(0.0124);
  run(chain, 2, 80);
  assert.equal(chain.recoveries, 1);
  assert.ok(peakTension(chain, 0.5, 80) < 4000);
  assert.ok(chain.wheelSpeed > 1);
});
