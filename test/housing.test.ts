import assert from "node:assert/strict";
import { test } from "node:test";
import {
  HOUSING,
  WIRE,
  bendHousing,
  cutHousing,
  type HousingEnd,
} from "../src/sim/road/housing.ts";

const heading = (degrees: number): [number, number, number] => {
  const a = (degrees * Math.PI) / 180;
  return [Math.cos(a), Math.sin(a), 0];
};
const from: HousingEnd = { point: [-17, 14, 79], direction: heading(140) };
/** Barrel adjuster, whose axis goes backwards at that angle */
const adjuster = (x: number, y: number, angle: number): HousingEnd => ({
  point: [x, y, 85],
  direction: heading(angle + 180),
});

test("an elastic rod between two opposite ends is a half circle", () => {
  const radius = 50;
  const housing = bendHousing(
    { point: [0, radius, 0], direction: [-1, 0, 0] },
    { point: [0, -radius, 0], direction: [1, 0, 0] },
    Math.PI * radius,
  )!;
  for (const [x, y] of housing.points) {
    assert.ok(Math.abs(Math.hypot(x, y) - radius) < 0.1);
  }
  assert.ok(Math.abs(housing.radius - radius) < 0.5, String(housing.radius));
});

test("the housing keeps its length and reaches both ends", () => {
  const to = adjuster(-90, -25, 143);
  const { points } = bendHousing(from, to, 220)!;
  let length = 0;
  points.slice(1).forEach((p, i) => {
    length += Math.hypot(...p.map((v, k) => v - points[i][k]));
  });
  assert.ok(Math.abs(length - 220) < 1e-6);
  const last = points[points.length - 1];
  assert.ok(Math.hypot(...last.map((v, k) => v - to.point[k])) < 0.01);
});

test("a housing which cannot reach has no shape", () => {
  assert.equal(bendHousing(from, adjuster(-90, -25, 143), 60), null);
});

test("cut without a tight bend, straight in the barrel adjuster", () => {
  // Every place where the derailleurs of the groupsets put it, and around
  for (let x = -130; x <= -55; x += 15) {
    for (let y = -75; y <= -20; y += 11) {
      for (const angle of [140, 155, 170]) {
        const to = adjuster(x, y, angle);
        const housing = cutHousing(from, to);
        const place = JSON.stringify([x, y, angle, housing.length]);
        if (housing.length < 300) {
          assert.ok(housing.radius >= HOUSING.radius, place);
          assert.ok(housing.entry <= 1 / HOUSING.entry, place);
          const shorter = bendHousing(from, to, housing.length - 5);
          assert.ok(
            !shorter ||
              shorter.radius < HOUSING.radius ||
              shorter.entry > 1 / HOUSING.entry,
            place,
          );
        }
        assert.ok(housing.radius > 25, place + housing.radius);
      }
    }
  }
});

test("the electric wire makes a shorter loop, within its own limits", () => {
  const to = adjuster(-68, -38, 110);
  const wire = cutHousing(from, to, WIRE);
  assert.ok(wire.length < cutHousing(from, to).length);
  assert.ok(wire.radius >= WIRE.radius, String(wire.radius));
  assert.ok(wire.entry <= 1 / WIRE.entry, String(wire.entry));
});
