import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { createMaterials } from "../src/bike/materials.ts";
import { createRoadWheel } from "../src/bike/road/wheel.ts";
import { createCarbonTrackWheel } from "../src/bike/track/carbon-wheel.ts";
import { createTrackWheel } from "../src/bike/track/wheel.ts";

/** The texts and the tread are drawn on canvases, which Node.js has not */
const context: object = new Proxy(
  {},
  {
    get: (_, key) =>
      key === "measureText"
        ? () => ({ width: 100 })
        : key === "createImageData" || key === "getImageData"
          ? (...size: number[]) => {
              const [width, height] = size.slice(-2);
              return {
                width,
                height,
                data: new Uint8Array(4 * width * height),
              };
            }
          : () => context,
    set: () => true,
  },
);
Object.assign(globalThis, {
  document: {
    createElement: () => ({ width: 1, height: 1, getContext: () => context }),
  },
});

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
