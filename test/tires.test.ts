import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { createMaterials } from "../src/bike/materials.ts";
import { createRoadWheel } from "../src/bike/road/wheel.ts";
import { createCarbonTrackWheel } from "../src/bike/track/carbon-wheel.ts";
import { createTrackWheel } from "../src/bike/track/wheel.ts";
import { canvases } from "./canvas.ts";

canvases();
const m = createMaterials();

/** Half widths where a half plane through the axle cuts a material */
function cut(wheel: THREE.Object3D, materials: THREE.Material[], at: number) {
  const found: number[] = [];
  const p = new THREE.Vector3();
  wheel.updateMatrixWorld(true);
  wheel.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || (mesh as THREE.InstancedMesh).isInstancedMesh) return;
    if (!materials.includes(mesh.material as THREE.Material)) return;
    const { position } = mesh.geometry.attributes;
    const index = mesh.geometry.index;
    const count = index ? index.count : position.count;
    const corner = (i: number) => {
      p.fromBufferAttribute(
        position as THREE.BufferAttribute,
        index ? index.getX(i) : i,
      ).applyMatrix4(mesh.matrixWorld);
      return [Math.hypot(p.x, p.y), p.z];
    };
    for (let i = 0; i < count; i += 3) {
      const points = [corner(i), corner(i + 1), corner(i + 2)];
      points.forEach(([r0, z0], k) => {
        const [r1, z1] = points[(k + 1) % 3];
        if (r0 < at === r1 < at) return;
        found.push(z0 + ((z1 - z0) * (at - r0)) / (r1 - r0));
      });
    }
  });
  return found;
}

const wheels = {
  road: {
    create: (width: number) => createRoadWheel(m, "front", width),
    tire: [m.rubber],
    rim: m.carbon,
    top: 317,
  },
  "carbon track": {
    create: (width: number) => createCarbonTrackWheel(m, "front", width),
    tire: [m.rubber],
    rim: m.carbon,
    top: 317,
  },
  track: {
    create: (width: number) => createTrackWheel(m, width),
    tire: [m.skinwall],
    rim: m.silver,
    top: 316,
  },
};

for (const [name, { create, tire, rim, top }] of Object.entries(wheels)) {
  test(`the ${name} tire has the asked size: it stands on the floor`, () => {
    const box = new THREE.Box3();
    for (const o of create(28).children) {
      const { type, geometry } = o as THREE.Mesh;
      // The spokes are inside, and their blur is only placed by its shader
      if (type === "Mesh" && !("instanceCount" in geometry)) {
        box.expandByObject(o);
      }
    }
    assert.ok(Math.abs(box.max.y - 339) < 0.05, String(box.max.y));
    assert.ok(Math.abs(box.min.y + 339) < 0.05, String(box.min.y));
  });
  for (const width of [20, 23, 25, 28, 32, 40]) {
    test(`tire of ${width} mm held by the ${name} rim`, () => {
      const wheel = create(width);
      for (const side of [1, -1]) {
        const halves = (materials: THREE.Material[], at: number) =>
          cut(wheel, materials, at)
            .map((z) => z * side)
            .filter((z) => z > 0);
        // Just above the rim, the sidewall covers its inner edge
        const wall = Math.max(...halves(tire, top + 0.15));
        const edge = Math.min(...halves([rim], top - 0.05));
        assert.ok(wall >= edge - 0.25, `sidewall ${wall}, rim ${edge}`);
        // Between the hooks, the bead touches the rim without crossing it
        for (const at of [top - 1, top - 4]) {
          const gap =
            Math.min(...halves([rim], at)) - Math.max(...halves(tire, at));
          assert.ok(gap > 0 && gap < 0.2, `gap ${gap} at ${at}`);
        }
      }
    });
  }
}

test("the hubs have splines for a rotor with disc brakes only", () => {
  // Widest point beside the left flange, without the rotor
  const besideFlange = (position: "front" | "rear", rotor: boolean) => {
    let widest = 0;
    for (const o of createRoadWheel(m, position, 28, rotor).children) {
      const { material, geometry } = o as THREE.Mesh;
      if (material !== m.black || o instanceof THREE.InstancedMesh) continue;
      const p = new THREE.Vector3();
      const points = geometry.getAttribute("position");
      const limit = position === "front" ? -37.5 : -44.5;
      for (let i = 0; i < points.count; i++) {
        p.fromBufferAttribute(points, i);
        const r = Math.hypot(p.x, p.y);
        if (p.z < limit && r < 100) widest = Math.max(widest, r);
      }
    }
    return widest;
  };
  for (const position of ["front", "rear"] as const) {
    assert.ok(besideFlange(position, false) < 15.5);
    assert.ok(besideFlange(position, true) >= 17);
  }
});
