import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { aroundBar, exitRadius, tapeOver } from "../src/bike/road/tape.ts";

const ROUND = 14.5;
const LEVER = 150;
const bar = new THREE.LineCurve3(
  new THREE.Vector3(),
  new THREE.Vector3(0, 0, 300),
);
const hoses = [
  { angle: 1.75, radius: 2.5 },
  { angle: 2.35, radius: 2.1 },
];

/** Radius of the tape towards an angle around the bar, as for the housings */
function towards(over: ReturnType<typeof tapeOver>, d: number, angle: number) {
  const tangent = bar.getTangentAt(0);
  const side = bar.computeFrenetFrames(1).normals[0];
  const up = side.clone().cross(tangent);
  const out = aroundBar(tangent, angle);
  return over(d, Math.atan2(out.dot(up), out.dot(side)), ROUND);
}

test("the tape is round without a housing", () => {
  assert.equal(tapeOver(bar, [], LEVER)(10, 1, ROUND), ROUND);
});

test("the tape covers the housings, up to the hood", () => {
  const over = tapeOver(bar, hoses, LEVER);
  for (const { angle, radius } of hoses) {
    // Wider than the housing where it comes out, then lower on the bar
    const start = towards(over, 0, angle);
    assert.ok(start > exitRadius(ROUND, radius) + radius + 0.5, `${start}`);
    const middle = towards(over, 60, angle);
    assert.ok(middle > ROUND + 1.5 && middle < start - 1, `${middle}`);
    assert.equal(towards(over, LEVER, angle), ROUND);
  }
  // Nothing on the other side of the bar
  for (const d of [0, 60]) assert.equal(towards(over, d, -1.2), ROUND);
});

test("the tape has no step around the bar", () => {
  const over = tapeOver(bar, hoses, LEVER);
  for (const d of [0, 20, 60, 120])
    for (let a = 0; a < 6.28; a += 0.01) {
      const step = Math.abs(over(d, a + 0.01, ROUND) - over(d, a, ROUND));
      assert.ok(step < 0.4, `${d} ${a} ${step}`);
    }
});
