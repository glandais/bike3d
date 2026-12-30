import assert from "node:assert/strict";
import { test } from "node:test";
import { chooseGear } from "../../src/sim/road/auto-shift.ts";
import {
  EASIEST,
  createRoad,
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
    ride(drive, 10, effort);
    near(speed(drive), start, 0.02 * start);
    near(drive.power, power, 0.02 * power);
    // The chain takes a few percent
    const useful = neededPower(speed(drive), grade) / power;
    assert.ok(useful > 0.93 && useful < 1.005, `${power} W: ${useful}`);
    assert.equal(drive.recoveries, 0);
  }
});

test("a cadence is on the flat, even after a slope", () => {
  const drive = createRoad(1, 5, { power: 200, grade: 0.03 });
  ride(drive, 2, { power: 200, grade: 0.03 });
  ride(drive, 14, 80);
  near(rpm(drive), 80, 1.5);
  near(drive.power, neededPower(speed(drive), 0), 8);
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
