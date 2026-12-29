import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { canvases } from "./canvas.ts";

canvases();
const { Tube } = await import("../src/bike/road/blend.ts");
const { Printer } = await import("../src/bike/metal/printer.ts");
const { BADGE } = await import("../src/bike/surly/artwork.ts");

test("the badge stays on the shortest head tubes", () => {
  for (const length of [20, 40, 60, 150]) {
    const tube = new Tube(
      new THREE.LineCurve3(
        new THREE.Vector3(),
        new THREE.Vector3(0, length, 0),
      ),
      { side: new THREE.Vector3(0, 0, 1), width: 18, up: 18, fillet: 4 },
    );
    const group = new THREE.Group();
    const printer = Object.assign(Object.create(Printer.prototype), { group });
    printer.around(BADGE, tube, 0.45 * length, 0, [45, 36], -1);
    const { geometry } = group.children[0] as THREE.Mesh;
    assert.ok(
      geometry.attributes.position.array.every((v) => Number.isFinite(v)),
    );
    geometry.computeBoundingBox();
    const { min, max } = geometry.boundingBox!;
    assert.ok(min.y >= 0 && max.y <= length);
    if (length === 150) assert.ok(Math.abs(max.y - min.y - 45) < 1e-3);
  }
});
