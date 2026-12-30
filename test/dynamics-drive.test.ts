import assert from "node:assert/strict";
import { test } from "node:test";
import { DynamicChain } from "../src/sim/dynamics/index.ts";
import { DEFAULT_PARAMS as P } from "../src/sim/dynamics/params.ts";
import {
  SETUP,
  TAU,
  average,
  near,
  run,
  slackSetup,
} from "./dynamics-helpers.ts";

test("tensions, power and efficiency of a steady ride", (t) => {
  for (const [ring, cog, links] of [
    [51, 15, 98],
    [48, 16, 100],
    [44, 11, 94],
    [60, 20, 110],
  ]) {
    const chain = new DynamicChain(slackSetup(ring, cog, links, 2));
    run(chain, 20, 80);
    const mean = average(chain, 3, 80);
    // The chain advances by one pitch for each tooth, not on the pitch circle
    const teeth = cog * P.pitch;
    const joints = P.pinFriction * P.pinRadius * (mean.upper + mean.lower);
    const drag = (mean.output / mean.wheel + joints) * (TAU / teeth);
    near(t, `${ring}x${cog}, N`, mean.upper - mean.lower, drag, 0.01);
    if (ring !== SETUP.chainring) continue;
    const loss = joints * (mean.crank + mean.wheel);
    t.diagnostic(`lost: ${mean.loss.toFixed(3)} W, theory ${loss.toFixed(3)}`);
    assert.ok(mean.loss > 0.95 * loss && mean.loss < 1.3 * loss);
    const efficiency = 1 - mean.loss / mean.input;
    t.diagnostic(`efficiency: ${(100 * efficiency).toFixed(2)}%`);
  }
});
