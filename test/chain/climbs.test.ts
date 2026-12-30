import assert from "node:assert/strict";
import { test } from "node:test";
import { FASTEST_LEGS } from "../../src/sim/effort.ts";
import {
  createRoad,
  near,
  neededPower,
  ride,
  rpm,
  speed,
} from "./effort-helpers.ts";

test("the inertia smooths the start of a climb", () => {
  const drive = createRoad(1, 5, { power: 200, grade: 0 });
  const [flat, cadence] = [speed(drive), rpm(drive)];
  const climb = { power: 200, grade: 0.06 };
  ride(drive, 1, climb);
  // Without pushing harder, the weight would only take 0.6 m/s
  const lost = flat - speed(drive);
  assert.ok(lost > 0.4 && lost < 0.65, `${lost} m/s`);
  ride(drive, 40, climb);
  near(neededPower(speed(drive), 0.06), 195, 8);
  assert.ok(rpm(drive) < cadence / 2);
});

test("the legs rest in a descent, and push again on the flat", () => {
  const drive = createRoad(1, 4, { power: 200, grade: 0 });
  const down = { power: 200, grade: -0.06 };
  ride(drive, 25, down);
  near(rpm(drive), 0, 1);
  near(drive.power, 0, 1);
  assert.equal(drive.stalled, false);
  assert.ok(speed(drive) > 14);
  // Launched there, it is already at this speed
  const settled = createRoad(1, 4, down);
  near(speed(settled), 15.25, 0.2);
  near(rpm(settled), 0, 1e-6);
  ride(drive, 20, { power: 200, grade: 0 });
  near(drive.power, 200, 4);
  assert.ok(rpm(drive) > 80 && rpm(drive) < FASTEST_LEGS);
  assert.equal(drive.recoveries, 0);
});
