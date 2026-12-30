import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { createMaterials } from "../../src/bike/materials.ts";
import { PEDAL_FACE } from "../../src/bike/road/crank-shapes.ts";
import type { Pedal } from "../../src/bike/road/pedal-parts.ts";
import { createRoadPedal } from "../../src/bike/road/pedal.ts";
import { createSpdPedal } from "../../src/bike/road/spd-pedal.ts";
import { canvases } from "../canvas.ts";

canvases();
const m = createMaterials();
const near = (value: number, wanted: number, by: number, name: string) =>
  assert.ok(Math.abs(value - wanted) < by, `${name}: ${value}, not ${wanted}`);

/** The points of a pedal, and the ones which turn with the shoe */
function pointsOf({ view, axle }: Pedal) {
  view.updateMatrixWorld(true);
  const points: THREE.Vector3[] = [];
  const body: THREE.Vector3[] = [];
  const turning = new Set<THREE.Object3D>();
  axle.traverse((o) => turning.add(o));
  view.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const { position } = o.geometry.attributes;
    for (let i = 0; i < position.count; i++) {
      const p = new THREE.Vector3().fromBufferAttribute(position, i);
      points.push(p.applyMatrix4(o.matrixWorld));
      if (!turning.has(o)) body.push(p);
    }
  });
  return { points, body };
}

function checkThread(points: THREE.Vector3[], side: 1 | -1) {
  const inside = points.filter(({ z }) => z * side < PEDAL_FACE - 0.3);
  assert.ok(inside.length > 0);
  for (const { x, y } of inside) assert.ok(Math.hypot(x, y) < 7.2, `${x} ${y}`);
  // Not through it: it is 12.5 mm thick
  const end = Math.min(...points.map(({ z }) => z * side));
  assert.ok(end > PEDAL_FACE - 12.5, `${end}`);
}

for (const side of [1, -1] as const) {
  const name = side > 0 ? "right" : "left";
  const { points, body } = pointsOf(createRoadPedal(m, side));

  test(`the ${name} clipless pedal has the size of the real one`, () => {
    assert.ok(points.every(({ x, y, z }) => Number.isFinite(x + y + z)));
    const { min, max } = new THREE.Box3().setFromPoints(points);
    near(max.x, 48, 0.7, "front");
    near(min.x, -44, 0.9, "rear");
    near(max.y, 22, 0.7, "top of the binding");
    near(min.y, -10.4, 0.3, "bottom, at the bearings");
    // 52 mm to the middle of the shoe, and half of a body 68 mm wide
    near(Math.max(...points.map(({ z }) => z * side)), 160, 0.7, "outside");
  });

  test(`only the thread of the ${name} clipless pedal is in the crank arm`, () => {
    checkThread(points, side);
  });

  test(`the axle of the ${name} clipless pedal is apart from its body`, () => {
    assert.ok(body.length > 0 && body.length < points.length);
    // The thread, the washer and the collar for the spanner are the axle
    const inner = Math.min(...body.map(({ z }) => z * side));
    near(inner, PEDAL_FACE + 6.8, 0.1, "body");
  });
}
for (const side of [1, -1] as const) {
  const name = side > 0 ? "right" : "left";
  const { points, body } = pointsOf(createSpdPedal(m, side));

  test(`the ${name} SPD pedal has the size of the real one`, () => {
    assert.ok(points.every(({ x, y, z }) => Number.isFinite(x + y + z)));
    const { min, max } = new THREE.Box3().setFromPoints(points);
    near(max.x - min.x, 67.5, 1.2, "length");
    near(max.y - min.y, 29.5, 1.5, "height");
    // 55 mm to the middle of the shoe, and the end of the bearings
    const outside = Math.max(...points.map(({ z }) => z * side));
    near(outside, PEDAL_FACE + 55 + 31, 0.7, "outside");
  });

  test(`a shoe finds the same ${name} SPD pedal on both faces`, () => {
    const { min, max } = new THREE.Box3().setFromPoints(body);
    near(max.x + min.x, 0, 0.1, "front and rear");
    near(max.y + min.y, 0, 0.1, "top and bottom");
    // The hook in front of the cleat and the binding behind it, both on top
    const top = (from: number, to: number) => {
      const some = body.filter(({ x }) => x > from && x < to);
      return Math.max(...some.map(({ y }) => y));
    };
    assert.ok(top(14, 22) > 13 && top(-24, -16) > 13);
    // Nothing on the way of the cleat, between them
    assert.ok(top(-13, 5) < 10, `${top(-13, 5)}`);
  });

  test(`the ${name} SPD pedal turns freely beside the crank arm`, () => {
    checkThread(points, side);
    const inner = Math.min(...body.map(({ z }) => z * side));
    near(inner, PEDAL_FACE + 14.6, 0.2, "nut");
    // The thread and the socket of its end are not apart
    const end = Math.min(...points.map(({ z }) => z * side));
    near(end, PEDAL_FACE - 11.8, 0.4, "thread");
  });
}
