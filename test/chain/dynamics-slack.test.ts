import assert from "node:assert/strict";
import { test } from "node:test";
import { DynamicChain } from "../../src/sim/dynamics/index.ts";
import {
  SETUP,
  SLOW,
  below,
  chainShift,
  chainstayFor,
  run,
  slackSetup,
} from "./dynamics-helpers.ts";

test("does not skip teeth with a usual slack", (t) => {
  let worst = 0;
  for (const [ring, cog, links] of [
    [51, 15, 98],
    [48, 16, 100],
    [70, 10, 104],
    [44, 11, 94],
    [42, 18, 94],
  ]) {
    for (const wear of SLOW ? [0, 0.005, 0.01, 0.02] : [0, 0.02]) {
      for (const slack of SLOW ? [4, 6] : [6]) {
        const setup = { ...slackSetup(ring, cog, links, slack), wear };
        setup.chainstay = chainstayFor(setup, slack);
        const chain = new DynamicChain(setup);
        let shift = chainShift(chain);
        for (const rpm of [120, -120]) {
          run(chain, SLOW ? 6 : 3, rpm);
          const teeth = Math.abs(chainShift(chain) - shift);
          shift = chainShift(chain);
          worst = Math.max(worst, teeth);
          assert.ok(teeth < 1.5, `${JSON.stringify(setup)}: ${teeth}`);
        }
        assert.equal(chain.recoveries, 0);
      }
    }
  }
  t.diagnostic(`largest shift: ${worst.toFixed(2)} teeth`);
});

/** Links which cross another one */
function crossings({ pins }: DynamicChain): number {
  const n = pins.length / 2;
  const side = (a: number, b: number, c: number) =>
    (pins[2 * b] - pins[2 * a]) * (pins[2 * c + 1] - pins[2 * a + 1]) -
    (pins[2 * b + 1] - pins[2 * a + 1]) * (pins[2 * c] - pins[2 * a]);
  let count = 0;
  for (let a = 0; a < n; a++) {
    for (let c = a + 2; c < n; c++) {
      const [b, d] = [(a + 1) % n, (c + 1) % n];
      if (d === a) continue;
      if (side(a, b, c) * side(a, b, d) >= 0) continue;
      if (side(c, d, a) * side(c, d, b) < 0) count++;
    }
  }
  return count;
}

test("the runs of a chain far too long do not go through each other", (t) => {
  for (const links of [104, 110]) {
    const chain = new DynamicChain({ ...SETUP, links });
    let crossed = 0;
    for (const rpm of [80, -80]) {
      for (let k = 0; k < 120; k++) {
        run(chain, 1 / 12, rpm);
        if (crossings(chain) > 0) crossed++;
      }
    }
    below(t, `${links} links, crossed pictures out of 240`, crossed, 15);
  }
});
