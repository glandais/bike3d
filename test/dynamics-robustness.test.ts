import assert from "node:assert/strict";
import { test } from "node:test";
import type { ChainSetup } from "../src/sim/chain.ts";
import { COG } from "../src/sim/dynamics/drivetrain.ts";
import { DynamicChain } from "../src/sim/dynamics/index.ts";
import { windings } from "../src/sim/dynamics/placement.ts";
import {
  SETUP,
  SLOW,
  TAU,
  below,
  createRandom,
  linkLength,
  run,
} from "./dynamics-helpers.ts";

/** The picture makes sense, whatever the dimensions */
function check(chain: DynamicChain, context: string): void {
  const { pins, load, crankAngle, sprocketAngle, wheelSpeed } = chain;
  const values = [crankAngle, sprocketAngle, wheelSpeed, chain.tightTension];
  assert.ok(pins.every(Number.isFinite), context);
  assert.ok(values.every(Number.isFinite), context);
  assert.ok(
    load.every((v) => Math.abs(v) <= 1),
    context,
  );
  const d = chain.dynamics.drivetrain;
  assert.equal(windings(d, 0), 1, `around the hub: ${context}`);
  assert.equal(windings(d, d.chainstay), 1, `around the crank: ${context}`);
}

test("rides for a long time", (t) => {
  const chain = new DynamicChain(SETUP);
  run(chain, 10, 80);
  // Close to the moment when the angles are brought back
  if (!SLOW) chain.dynamics.drivetrain.a[COG] -= 990 * TAU;
  chain.dynamics.restart();
  run(chain, SLOW ? 600 : 10, 80);
  const { drivetrain: d } = chain.dynamics;
  assert.ok(Math.abs(d.a[COG]) < 1000 * TAU);
  assert.equal(chain.recoveries, 0);
  const strains = Array.from(
    d.longest,
    (length, i) => linkLength(d, i) / length - 1,
  );
  below(t, "largest strain", Math.max(...strains), 1e-3);
  t.diagnostic(`simulated: ${chain.time.toFixed(0)} s`);
});

test("live changes keep the motion", (t) => {
  const chain = new DynamicChain(SETUP);
  const setup = { ...SETUP };
  run(chain, 15, 80);
  let worst = 0;
  const change = (values: Partial<ChainSetup>) => {
    const before = chain.wheelSpeed;
    chain.configure(Object.assign(setup, values));
    worst = Math.max(worst, Math.abs(chain.wheelSpeed - before));
    for (let i = 0; i < 6; i++) {
      chain.step(1 / 60, 80);
      worst = Math.max(worst, Math.abs(chain.wheelSpeed - before));
    }
    check(chain, JSON.stringify(setup));
    run(chain, 1, 80);
  };
  for (const by of [0.01, 0.3, -1, -1, 1, -3, 3]) {
    change({ chainstay: setup.chainstay + by });
  }
  for (const wear of [0.0005, 0.001, 0.003]) change({ wear });
  change({ bbDrop: 75 });
  assert.equal(chain.recoveries, 0);
  below(t, "change of the speed of the wheel, rad/s", worst, 0.05);
});

test("any dimensions give a sensible picture", (t) => {
  const status = { ok: 0, loose: 0, short: 0 };
  let index = 0;
  for (const chainring of [28, 42, 51, 70])
    for (const sprocket of [10, 15, 25])
      for (const chainstay of [350, 406, 450])
        for (const links of [80, 95, 98, 115, 130])
          for (const wear of [0, 0.02]) {
            if (index++ % 7 && !SLOW) continue;
            const setup = { chainring, sprocket, chainstay, links, wear };
            const chain = new DynamicChain({ ...setup, bbDrop: 60 });
            check(chain, JSON.stringify(setup));
            for (const rpm of [120, -120]) {
              run(chain, SLOW ? 1.5 : 0.5, rpm);
              check(chain, JSON.stringify(setup));
            }
            status[chain.status]++;
          }
  t.diagnostic(JSON.stringify(status));
});

test("any sequence of changes gives a sensible picture", (t) => {
  const random = createRandom(7);
  const integer = (min: number, max: number) =>
    min + Math.floor(random() * (max - min + 1));
  const between = (min: number, x: number, max: number) =>
    Math.max(min, Math.min(max, x));
  let setup = { ...SETUP };
  let rpm = 80;
  const chain = new DynamicChain(setup);
  const status = { ok: 0, loose: 0, short: 0 };
  for (let k = 0; k < (SLOW ? 1500 : 150); k++) {
    const r = random();
    if (r < 0.3) rpm = integer(-120, 120);
    else if (r < 0.6) {
      const by = (random() - 0.5) * 2 * 10 ** (random() * 4 - 2);
      setup.chainstay = between(350, setup.chainstay + by, 450);
    } else if (r < 0.7) setup.wear = random() * 0.02;
    else if (r < 0.8) {
      setup.links = between(80, setup.links + integer(-3, 3), 130);
    } else if (r < 0.83) setup.chainring = integer(28, 70);
    else if (r < 0.86) setup.sprocket = integer(10, 25);
    else if (r < 0.9) setup.bbDrop = integer(0, 100);
    else if (r < 0.95) setup = { ...SETUP };
    chain.configure({ ...setup });
    const context = `${k}: ${JSON.stringify(setup)}, ${rpm} rpm`;
    check(chain, context);
    for (let i = integer(1, 30); i > 0; i--) {
      chain.step(0.001 + random() * (random() < 0.1 ? 0.23 : 0.03), rpm);
      check(chain, context);
    }
    status[chain.status]++;
  }
  t.diagnostic(`${JSON.stringify(status)}, ${chain.recoveries} recoveries`);
});

test("recovers from a chain too short", () => {
  const chain = new DynamicChain(SETUP);
  run(chain, 5, 80);
  assert.equal(chain.status, "ok");
  const { crankAngle } = chain;
  const pin = chain.pins.slice(0, 2);
  chain.configure({ ...SETUP, chainstay: 440 });
  assert.equal(chain.status, "short");
  assert.ok(Math.abs(chain.crankAngle - crankAngle) < 0.01);
  const jump = Math.hypot(chain.pins[0] - pin[0], chain.pins[1] - pin[1]);
  assert.ok(jump < 40, `the first pin jumps by ${jump} mm`);
  check(chain, "short");
  run(chain, 2, 80);
  check(chain, "short, moving");
  assert.ok(chain.tightTension > 1000);
  chain.configure(SETUP);
  assert.equal(chain.status, "ok");
  run(chain, 1, 80);
  check(chain, "back");
  assert.equal(chain.recoveries, 0);
  assert.ok(chain.wheelSpeed > 15, `${chain.wheelSpeed}`);
});

test("ignores impossible steps", () => {
  const chain = new DynamicChain(SETUP);
  for (const dt of [0, -1, NaN]) chain.step(dt, 80);
  assert.equal(chain.time, 0);
});
