import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { projector } from "../src/bike/look/project.ts";
import { wrapped } from "../src/bike/metal/printer.ts";

test("the drawings of both sides of a tube meet at its edges", () => {
  const radius = 14.4;
  const tube = new THREE.CylinderGeometry(radius, radius, 200, 48);
  for (const side of [1, -1]) {
    const u = new THREE.Vector3(side, 0, 0);
    const v = new THREE.Vector3(0, 1, 0);
    const onSurface = projector(tube, u, v);
    // Wider than the tube
    for (const x of [15, 16, -15, -16]) {
      const p = onSurface(x, 10, [0, 10]);
      assert.ok(side * p.z < 0, `stops before the middle: ${side * p.z}`);
      const height = Math.hypot(p.x, p.z) - radius;
      assert.ok(height > 0 && height < 0.4, `height ${height}`);
    }
  }
});

test("a wrapped drawing keeps its height around a tube", () => {
  const radius = 20;
  const tube = new THREE.CylinderGeometry(radius, radius, 200, 96);
  const u = new THREE.Vector3(0, 1, 0);
  for (const side of [1, -1]) {
    const v = new THREE.Vector3(side, 0, 0);
    const viewer = u.clone().cross(v);
    const onSurface = wrapped(projector(tube, u, v), [u, v], 0);
    for (const above of [-28, -15, -4, 0, 4, 15, 28]) {
      const p = onSurface(10, above);
      const angle = Math.atan2(p.dot(v), p.dot(viewer));
      const place = `${above}: ${angle * radius}`;
      assert.ok(Math.abs(angle * radius - above) < 0.4, place);
      const height = Math.hypot(p.x, p.z) - radius;
      assert.ok(height > 0.1 && height < 0.3, `height ${height}`);
    }
  }
});
