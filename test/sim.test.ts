import assert from "node:assert/strict";
import { test } from "node:test";
import { computeSkidPatches, type ChainSetup } from "../src/sim/chain.ts";
import { KinematicChain } from "../src/sim/legacy/index.ts";

const SETUP: ChainSetup = {
  chainring: 51,
  sprocket: 15,
  chainstay: 406,
  bbDrop: 60,
  links: 98,
  wear: 0,
};

test("counts the skid patches", () => {
  assert.deepEqual(computeSkidPatches(51, 15), [5, 10]);
  assert.deepEqual(computeSkidPatches(48, 16), [1, 2]);
  assert.deepEqual(computeSkidPatches(46, 17), [17, 17]);
});

test("the wheel follows the gear ratio", () => {
  const chain = new KinematicChain(SETUP);
  let turned = 0;
  for (let i = 0; i < 600; i++) {
    chain.step(1 / 60, 80);
    turned += chain.wheelSpeed / 60;
  }
  const expected = ((80 / 60) * 10 * 2 * Math.PI * 51) / 15;
  assert.ok(Math.abs(turned / expected - 1) < 0.005, `${turned / expected}`);
  assert.equal(chain.pins.length, 2 * SETUP.links);
  assert.ok(chain.pins.every(Number.isFinite));
});
