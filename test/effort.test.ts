import assert from "node:assert/strict";
import { test } from "node:test";
import { ROAD_PARAMS as BIKE, computeGeometry } from "../src/geometry.ts";
import { GROUPSETS, roadParts } from "../src/groupsets.ts";
import { DynamicChain } from "../src/sim/dynamics/index.ts";
import { FASTEST_LEGS, type Effort } from "../src/sim/effort.ts";
import { chooseGear } from "../src/sim/road/auto-shift.ts";
import { RoadDrive } from "../src/sim/road/drive.ts";
import { slackSetup } from "./dynamics-helpers.ts";

const geometry = computeGeometry(BIKE);
const { id: groupset, usual } = GROUPSETS.find((g) => g.id === "shimano-105")!;
const parts = roadParts({ groupset, ...usual });
const EASIEST = parts.cassette.length - 1;

interface Bike {
  step(dt: number, effort: Effort): void;
}

function ride(bike: Bike, seconds: number, effort: Effort): void {
  for (let i = 0; i < seconds * 60; i++) bike.step(1 / 60, effort);
}

function createRoad(ring: number, cog: number, effort: Effort): RoadDrive {
  const drive = new RoadDrive();
  drive.configure(geometry, parts, ring, cog);
  drive.launch(effort);
  return drive;
}

const rpm = (drive: { crankSpeed: number }) =>
  (drive.crankSpeed * 30) / Math.PI;
const speed = (drive: RoadDrive) =>
  (drive.pose.wheelSpeed * geometry.wheelRadius) / 1000;

/** Weight, tires and air of 83 kg, W; m/s */
function neededPower(v: number, grade: number): number {
  const weight = 83 * 9.81 * (grade / Math.hypot(1, grade) + 0.004);
  return (weight + (1.225 * 0.32 * v * v) / 2) * v;
}

const near = (value: number, expected: number, by: number) =>
  assert.ok(Math.abs(value - expected) <= by, `${value}, not ${expected}`);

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
  ride(drive, 40, down);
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
