import assert from "node:assert/strict";
import { test } from "node:test";
import { PITCH, pitchRadius } from "../../src/sim/chain.ts";
import { BendingSystem } from "../../src/sim/road/bending.ts";
import { createDrive, geometry } from "./road-helpers.ts";

/** Mean tensions of the runs, N */
function means(run: ReturnType<typeof createDrive>, seconds: number) {
  const sums = [0, 0, 0];
  run.go(seconds, 80, () => {
    sums[0] += run.drive.upperTension;
    sums[1] += run.drive.lowerTension;
    sums[2]++;
  });
  return { upper: sums[0] / sums[2], lower: sums[1] / sums[2] };
}

test("the tension of the chain gives the power of the legs", () => {
  for (const cog of [2, 5, 8]) {
    const run = createDrive("shimano-105", 1, cog);
    run.go(4);
    const { upper, lower } = means(run, 3);
    const { drive, parts } = run;
    const radius = pitchRadius(parts.chainrings[1].teeth) / 1000;
    const power = (upper - lower) * radius * drive.crankSpeed;
    const ratio = power / drive.power;
    assert.ok(
      Math.abs(ratio - 1) < 0.05,
      `cog ${cog}: ${power}, ${drive.power} W`,
    );
  }
});

test("the spring of the cage holds the lower run, whatever the legs do", () => {
  const forces = [2, 8].map((cog) => {
    const run = createDrive("shimano-105", 1, cog);
    run.go(3);
    return means(run, 2);
  });
  for (const { upper, lower } of forces) {
    assert.ok(lower > 10 && lower < 50, `${lower} N`);
    assert.ok(upper > 2 * lower, `${upper} N`);
  }
  // A bigger cog turns the cage forward, and winds its spring
  assert.ok(forces[1].lower > forces[0].lower);
});

test("the freewheel lets the wheel turn when the legs stop", () => {
  const { drive, go } = createDrive("shimano-105", 1, 5);
  go(2);
  const speed = drive.pose.wheelSpeed;
  go(3, 0);
  assert.ok(Math.abs(drive.crankSpeed) < 0.05, String(drive.crankSpeed));
  assert.ok(drive.pose.wheelSpeed > 0.8 * speed);
  assert.ok(drive.upperTension < 60, `${drive.upperTension} N`);
  // The bike slows down by itself
  assert.ok(drive.pose.wheelSpeed < speed);
});

test("the chain bends sideways as a dense solver says", () => {
  const n = 12;
  const system = new BendingSystem(n);
  const matrix = Array.from({ length: n }, () => new Array<number>(n).fill(0));
  const wanted = Array.from({ length: n }, (_, i) => Math.sin(3 * i) + 0.2);
  for (let i = 0; i < n; i++) {
    const [j, k] = [(i + 1) % n, (i + 2) % n];
    matrix[i][i] = system.diagonal[i] = 9 + Math.cos(i);
    matrix[i][j] = matrix[j][i] = system.next[i] = -2 - 0.1 * i;
    matrix[i][k] = matrix[k][i] = system.skip[i] = 0.5 + 0.03 * i;
  }
  matrix.forEach((row, i) => {
    system.side[i] = row.reduce((sum, value, j) => sum + value * wanted[j], 0);
  });
  system.solve();
  wanted.forEach((z, i) => assert.ok(Math.abs(system.side[i] - z) < 1e-12));
});

test("the links keep their length", () => {
  const { drive, parts, go } = createDrive("sram-red", 1, 4);
  let worst = 0;
  for (const cog of [parts.cassette.length - 1, 0]) {
    drive.configure(geometry, parts, 1, cog);
    go(6, 80, () => {
      const { pins } = drive.pose;
      for (let i = 0; i < drive.links; i++) {
        const j = (i + 1) % drive.links;
        const d = [0, 1, 2].map((k) => pins[3 * i + k] - pins[3 * j + k]);
        worst = Math.max(worst, Math.abs(Math.hypot(...d) - PITCH));
      }
    });
  }
  assert.ok(worst < 0.4, `${worst} mm`);
});
