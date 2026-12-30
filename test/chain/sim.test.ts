import assert from "node:assert/strict";
import { test } from "node:test";
import { computeSkidPatches, type ChainSetup } from "../../src/sim/chain.ts";
import { DynamicChain } from "../../src/sim/dynamics/index.ts";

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

test("the wheel follows the gear ratio", (t) => {
  const chain = new DynamicChain(SETUP);
  const ride = (seconds: number) => {
    for (let i = 0; i < seconds * 60; i++) chain.step(1 / 60, 80);
  };
  ride(10);
  const { crankAngle, sprocketAngle } = chain;
  ride(10);
  const ratio =
    (chain.sprocketAngle - sprocketAngle) / (chain.crankAngle - crankAngle);
  t.diagnostic(`ratio: ${ratio.toFixed(5)}`);
  assert.ok(Math.abs(ratio / (51 / 15) - 1) < 1e-3, `${ratio}`);
  assert.ok(chain.crankAngle < crankAngle, "forward");
  assert.ok(chain.wheelSpeed > 0, "forward");
  assert.equal(chain.pins.length, 2 * SETUP.links);
  assert.ok(chain.pins.every(Number.isFinite));
});
