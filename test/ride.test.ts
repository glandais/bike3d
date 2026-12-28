import assert from "node:assert/strict";
import { test } from "node:test";
import { ROAD_PARAMS, computeGeometry } from "../src/geometry.ts";
import { GROUPSETS, roadParts } from "../src/groupsets.ts";
import { RoadDrive } from "../src/sim/road/drive.ts";
import { Ride, flatPower } from "../src/sim/road/ride.ts";

const geometry = computeGeometry(ROAD_PARAMS);
const { wheelRadius } = geometry;

function start(rpm: number) {
  const drive = new RoadDrive();
  const { id: groupset, usual } = GROUPSETS[0];
  drive.configure(geometry, roadParts({ groupset, ...usual }), 1, 5);
  drive.launch(rpm);
  const ride = new Ride();
  const go = (seconds: number, wanted: number) => {
    for (let i = 0; i < seconds * 60; i++) {
      const { wheel } = drive.pose;
      drive.step(1 / 60, wanted);
      ride.roll(wheel - drive.pose.wheel, wheelRadius);
    }
    return ride.values(drive, wheelRadius);
  };
  return { ride, go };
}

test("power on the flat is the one of a road rider", () => {
  assert.equal(flatPower(0), 0);
  const at = (kmh: number) => flatPower(kmh / 3.6);
  assert.ok(at(30) > 130 && at(30) < 165, `30 km/h: ${at(30)} W`);
  assert.ok(at(40) > 290 && at(40) < 350, `40 km/h: ${at(40)} W`);
});

test("speed, cadence and distance come from the drivetrain", () => {
  const { ride, go } = start(80);
  const { speed, cadence, power, distance } = go(20, 80);
  const wanted = (80 * 60 * (50 / 17) * 2 * Math.PI * wheelRadius) / 1e6;
  assert.ok(Math.abs(speed - wanted) < 0.5, `${speed}, not ${wanted} km/h`);
  assert.ok(Math.abs(cadence - 80) < 1.5, `${cadence} rpm`);
  assert.ok(Math.abs(power - flatPower(speed / 3.6)) < 1e-9);
  assert.ok(Math.abs(distance - (wanted * 20) / 3600) < 0.004);
  ride.reset();
  assert.equal(go(0, 80).distance, 0);
});

test("no power when coasting", () => {
  const { go } = start(80);
  const { speed, cadence, power } = go(3, 0);
  assert.ok(speed > 20, `${speed} km/h`);
  assert.ok(cadence < 1);
  assert.equal(power, 0);
});
