import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { createMaterials } from "../src/bike/materials.ts";
import { CABLE_LEVER } from "../src/bike/metal/levers.ts";
import { canvases } from "./canvas.ts";

canvases();

const m = createMaterials();

for (const side of [1, -1]) {
  test(`the blade of the lever is hollow towards the bar, ${side}`, () => {
    const blade = CABLE_LEVER.create(m, side).children.find(
      (o) => (o as THREE.Mesh).material === m.leverBlade,
    ) as THREE.Mesh;
    blade.updateMatrixWorld();
    /** First point of the blade, from the bar (1) or from its front (-1) */
    const reach = (x: number, z: number, dir: number) => {
      const from = new THREE.Vector3(side * x, dir > 0 ? 40 : 130, z);
      const ray = new THREE.Raycaster(from, new THREE.Vector3(0, dir, 0));
      const [hit] = ray.intersectObject(blade);
      assert.ok(hit, `${x} ${z}`);
      return hit.point.y;
    };
    for (const x of [35, 50, 65, 80]) {
      for (const z of [-5.5, 5.5]) {
        // Deep between its sides, but not through
        assert.ok(reach(x, 0, 1) - reach(x, z, 1) > 4, `back ${x}`);
        assert.ok(reach(x, 0, -1) >= reach(x, z, -1) - 0.1, `front ${x}`);
      }
      assert.ok(reach(x, 0, -1) - reach(x, 0, 1) > 2, `wall ${x}`);
    }
  });
}
