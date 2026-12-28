import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { createMaterials } from "../src/bike/materials.ts";
import {
  type BrakeRim,
  createPads,
  padPlace,
} from "../src/bike/metal/calipers.ts";
import { ROAD_BRAKE_RIM } from "../src/bike/road/wheel.ts";
import { TRACK_BRAKE_RIM } from "../src/bike/track/wheel.ts";
import { RIM_RADIUS } from "../src/geometry.ts";

const m = createMaterials();

/** Gaps between the pads and the wheel, and radius of their highest point */
function measure(
  rim: BrakeRim,
  tireWidth: number,
  axle: [y: number, z: number],
  closed: boolean,
) {
  const pads = createPads(m, rim, padPlace(rim, tireWidth, axle), closed);
  const rubber = pads.children.find(
    (o) => (o as THREE.Mesh).material === m.tape,
  ) as THREE.Mesh;
  const center = RIM_RADIUS + tireWidth / 2;
  let [top, toRim, toTire] = [0, Infinity, Infinity];
  const p = new THREE.Vector3();
  for (const mesh of pads.children as THREE.Mesh[]) {
    const { position } = mesh.geometry.attributes;
    for (let i = 0; i < position.count; i++) {
      p.fromBufferAttribute(position as THREE.BufferAttribute, i);
      const radius = Math.hypot(p.y - axle[0], p.z - axle[1]);
      const x = Math.abs(p.x);
      toTire = Math.min(toTire, Math.hypot(x, radius - center) - tireWidth / 2);
      if (mesh !== rubber) continue;
      top = Math.max(top, radius);
      if (radius < rim.top - 1.6)
        toRim = Math.min(toRim, x - rim.half(radius));
    }
  }
  return { top, toRim, toTire };
}

for (const [name, rim, tires] of [
  ["road", ROAD_BRAKE_RIM, [23, 25, 28, 32]],
  ["track", TRACK_BRAKE_RIM, [23, 25, 28, 32]],
] as const) {
  for (const tire of tires) {
    // Short and long reach, and a wheel which is not right below the brake
    for (const axle of [
      [-352, 0],
      [-362, 6],
      [-357, -14],
    ] as [number, number][]) {
      test(`pads on a ${name} rim, ${tire} mm tire, axle at ${axle}`, (t) => {
        const closed = measure(rim, tire, axle, true);
        const open = measure(rim, tire, axle, false);
        t.diagnostic(JSON.stringify({ closed, open }));
        // Pressed: on the rim, level with its top, and just below the tire
        assert.ok(Math.abs(closed.toRim) < 0.25, `rim ${closed.toRim}`);
        assert.ok(closed.top < rim.top + 0.1, `top ${closed.top}`);
        assert.ok(closed.top > rim.top - 3, `top ${closed.top}`);
        assert.ok(closed.toTire > 0.3, `tire ${closed.toTire}`);
        assert.ok(closed.toTire < 4, `tire ${closed.toTire}`);
        // Released: clear of the rim and of the tire
        assert.ok(open.toRim > 0.9 && open.toRim < 2, `gap ${open.toRim}`);
        assert.ok(open.toTire > 0.3, `tire ${open.toTire}`);
      });
    }
  }
}
