import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { BRAKE, addZipTie } from "../src/bike/housings.ts";
import { createMaterials } from "../src/bike/materials.ts";
import { Tube } from "../src/bike/road/blend.ts";

const m = createMaterials();
const axis = new THREE.LineCurve3(
  new THREE.Vector3(0, 0, 0),
  new THREE.Vector3(540, 60, 0),
);

for (const [name, up] of [
  ["round", 14.3],
  ["oval", 19],
] as const) {
  for (const angle of [-90, 90, 0, 35]) {
    test(`cable tie around a ${name} tube, housing at ${angle}°`, () => {
      const side = new THREE.Vector3(0, 0, 1);
      const tube = new Tube(axis, { side, width: 14.3, up, fillet: 1 });
      const a = THREE.MathUtils.degToRad(angle);
      const group = new THREE.Group();
      addZipTie(group, m, tube, 200, a);
      const { position } = (group.children[0] as THREE.Mesh).geometry
        .attributes as Record<string, THREE.BufferAttribute>;

      const { axis: center, out } = tube.point(200 / tube.length, a);
      const housing = center
        .clone()
        .add(out)
        .addScaledVector(out, BRAKE / out.length());
      const along = axis.getTangent(0);
      const p = new THREE.Vector3();
      const next = new THREE.Vector3();
      // The band starts with a ring of 48 points: along its edges too
      for (let i = 0; i < 48; i += 0.125) {
        const k = Math.floor(i);
        next.fromBufferAttribute(position, (k + 1) % 48);
        p.fromBufferAttribute(position, k).lerp(next, i - k);
        const gap = tube.distance(p.x, p.y, p.z);
        assert.ok(gap > 0.6, `in the tube: ${gap}`);
        p.sub(housing);
        const beside = p.addScaledVector(along, -p.dot(along)).length();
        assert.ok(beside > BRAKE + 0.6, `in the housing: ${beside}`);
        // Tight around one of them, or straight between them
        assert.ok(gap < 2 * BRAKE + 1.5, `away from the tube: ${gap}`);
      }
    });
  }
}
