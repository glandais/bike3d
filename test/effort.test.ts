import assert from "node:assert/strict";
import { test } from "node:test";
import { DynamicChain } from "../src/sim/dynamics/index.ts";
import { FASTEST_LEGS } from "../src/sim/effort.ts";
import { chooseGear } from "../src/sim/road/auto-shift.ts";
import { slackSetup } from "./dynamics-helpers.ts";
import {
  EASIEST,
  createRoad,
  geometry,
  near,
  neededPower,
  parts,
  ride,
  rpm,
  speed,
} from "./effort-helpers.ts";

test("a power rides at its speed, on the flat and uphill", () => {
  for (const [power, grade, ring, cog] of [
    [200, 0, 1, 5],
    [250, 0.08, 0, 10],
    [150, -0.01, 1, 4],
  ]) {
    const effort = { power, grade };
    const drive = createRoad(ring, cog, effort);
    const start = speed(drive);
    ride(drive, 15, effort);
    near(speed(drive), start, 0.02 * start);
    near(drive.power, power, 0.02 * power);
    // The chain takes a few percent
    const useful = neededPower(speed(drive), grade) / power;
    assert.ok(useful > 0.93 && useful < 1.005, `${power} W: ${useful}`);
    assert.equal(drive.recoveries, 0);
  }
});

test("a gear too hard stops the bike, which never rolls back", () => {
  const wall = { power: 200, grade: 0.2 };
  const drive = createRoad(1, 0, { power: 200, grade: 0 });
  let slowest = Infinity;
  for (let i = 0; i < 20 * 60; i++) {
    drive.step(1 / 60, wall);
    slowest = Math.min(slowest, speed(drive));
  }
  assert.equal(drive.stalled, true);
  assert.ok(slowest > -0.01, `${slowest} m/s`);
  near(speed(drive), 0, 1e-3);
  assert.equal(drive.moving, false);
  // The chain is put on the easiest gear by hand, and the bike starts again
  drive.configure(geometry, parts, 0, EASIEST);
  ride(drive, 10, wall);
  assert.equal(drive.stalled, false);
  assert.equal(drive.cassette.newest, EASIEST);
  near(neededPower(speed(drive), 0.2), 195, 10);
  assert.equal(drive.recoveries, 0);
});

test("without power the bike stops uphill, and leaves in a descent", () => {
  const drive = createRoad(0, 8, { power: 200, grade: 0.05 });
  ride(drive, 20, { power: 0, grade: 0.05 });
  near(speed(drive), 0, 1e-3);
  assert.equal(drive.stalled, false);
  ride(drive, 5, { power: 0, grade: -0.05 });
  assert.ok(speed(drive) > 1.5, `${speed(drive)} m/s`);
});

test("a cadence is on the flat, even after a slope", () => {
  const drive = createRoad(1, 5, { power: 200, grade: 0.03 });
  ride(drive, 2, { power: 200, grade: 0.03 });
  ride(drive, 20, 80);
  near(rpm(drive), 80, 1.5);
  near(drive.power, neededPower(speed(drive), 0), 8);
});

test("a fixed gear drives the legs, which hold it back", () => {
  const setup = slackSetup(51, 15, 98, 2);
  const chain = new DynamicChain(setup);
  const down = { power: 200, grade: -0.08 };
  chain.launch(down);
  ride(chain, 10, down);
  near(rpm(chain), FASTEST_LEGS, 2);
  assert.ok(chain.power < -50, `${chain.power} W`);
  assert.ok(chain.lowerTension > chain.upperTension + 50);
  // Too steep: the legs are not strong enough
  const steep = { power: 200, grade: -0.15 };
  chain.launch(steep);
  const launched = rpm(chain);
  assert.ok(launched > FASTEST_LEGS + 20);
  ride(chain, 10, steep);
  near(rpm(chain), launched, 4);
  assert.equal(chain.recoveries, 0);
});

test("a fixed gear climbs at its power, or stops", () => {
  const chain = new DynamicChain(slackSetup(51, 15, 98, 2));
  const climb = { power: 200, grade: 0.06 };
  chain.launch(climb);
  const launched = rpm(chain);
  ride(chain, 10, climb);
  near(rpm(chain), launched, 0.03 * launched);
  near(chain.power, 200, 5);
  const wall = { power: 200, grade: 0.2 };
  ride(chain, 10, wall);
  assert.equal(chain.stalled, true);
  assert.equal(chain.moving, false);
  assert.equal(chain.recoveries, 0);
});

test("even a chain too short feels the slope", () => {
  const setup = { ...slackSetup(51, 15, 98, 2), links: 94 };
  const chain = new DynamicChain(setup);
  assert.equal(chain.status, "short");
  const climb = { power: 200, grade: 0.06 };
  chain.launch(climb);
  const launched = rpm(chain);
  ride(chain, 5, climb);
  near(rpm(chain), launched, 1);
  ride(chain, 10, { power: 200, grade: 0.2 });
  assert.equal(chain.stalled, true);
  near(rpm(chain), 0, 0.1);
});

test("the automatic shifting finds a good cadence, and stays there", () => {
  const cadence = ({ ring, cog }: { ring: number; cog: number }, w: number) =>
    (w * 30 * parts.cassette[cog].teeth) /
    Math.PI /
    parts.chainrings[ring].teeth;
  let gear = { ring: 0, cog: EASIEST };
  // From 5 to 70 km/h
  for (let w = 4; w < 57; w += 0.5) {
    gear = chooseGear(parts, gear, w);
    const now = cadence(gear, w);
    if (w > 7 && w < 48) assert.ok(now >= 70 && now <= 100, `${w}: ${now}`);
    assert.deepEqual(chooseGear(parts, gear, w), gear);
  }
  assert.deepEqual(gear, { ring: 1, cog: 0 });
  assert.deepEqual(chooseGear(parts, gear, 0), { ring: 0, cog: EASIEST });
});
