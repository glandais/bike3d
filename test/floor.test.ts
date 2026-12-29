import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { canvases } from "./canvas.ts";

canvases();
const { Floor } = await import("../src/view/floor.ts");

const floor = new Floor(new THREE.DirectionalLight());

test("the floor keeps its tiles, only its transparent edge is not drawn", () => {
  const { position, uv } = floor.geometry.attributes;
  const p = new THREE.Vector2();
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(uv, i).subScalar(0.5).multiplyScalar(10000);
    assert.ok(Math.abs(p.x - position.getX(i)) < 1e-2);
    assert.ok(Math.abs(p.y - position.getY(i)) < 1e-2);
  }
  // Nothing is seen beyond 0.75 of the 5 m
  assert.ok(position.getX(1) * Math.cos(Math.PI / 64) > 3750);
});
