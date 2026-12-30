import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { cockpitRules } from "../../src/cockpit.ts";
import { BIKES } from "./cockpit-helpers.ts";
import { onBike } from "./levers-helpers.ts";

/** Out of the mount, which holds the round base of the computer */
const BASE = 2.5;

for (const bike of BIKES.filter(({ style }) => style === "road")) {
  test(`the computer is on the bar of the ${bike.name}, clear of it`, () => {
    for (const kind of cockpitRules("road", bike.model).kinds) {
      const { content } = onBike(bike, kind)("shimano-105");
      content.updateMatrixWorld(true);
      const computer = content.getObjectByName("computer")!;
      const box = new THREE.Box3().setFromObject(computer);
      // The size which Garmin gives
      const size = box.getSize(new THREE.Vector3());
      for (const [axis, length] of [
        ["x", 73],
        ["y", 21],
        ["z", 49],
      ] as const)
        assert.ok(Math.abs(size[axis] - length) < 1, `${axis} ${size[axis]}`);

      box.min.y += BASE;
      box.expandByScalar(0.1);
      const p = new THREE.Vector3();
      content.traverse((o) => {
        for (let up: THREE.Object3D | null = o; up; up = up.parent)
          if (up === computer) return;
        const { geometry } = o as THREE.Mesh;
        if (!geometry) return;
        const position = geometry.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < position.count; i++) {
          p.fromBufferAttribute(position, i).applyMatrix4(o.matrixWorld);
          assert.ok(!box.containsPoint(p), `${kind}: ${p.toArray()}`);
        }
      });
    }
  });
}
