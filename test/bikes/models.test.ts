import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { createMaterials } from "../../src/bike/materials.ts";
import { skinsOf } from "../../src/bike/skins.ts";
import { TRACK_MODELS } from "../../src/bike/track-models.ts";
import { computeGeometry } from "../../src/geometry.ts";
import { PRESETS } from "../../src/presets.ts";
import { canvases } from "../canvas.ts";

canvases();

for (const { name, model, slot, params } of PRESETS) {
  if (!model || model === "custom") continue;
  test(`the frame and the fork of the ${name} reach both axles`, () => {
    const { min, max } = slot ?? {
      min: params.chainStay,
      max: params.chainStay,
    };
    const geometry = computeGeometry({ ...params, chainStay: max });
    const front = computeGeometry({ ...params, chainStay: min });
    const travel = geometry.bb.x - front.bb.x;
    const { frame, fork } = skinsOf({ model, geometry, travel });
    for (const { positions, normals, index } of [frame, fork]) {
      assert.ok(positions.every(Number.isFinite));
      assert.ok(normals.every(Number.isFinite));
      assert.ok(index.every((i) => i < positions.length / 3));
    }
    /** Some of the surface is that close to a point, on both sides */
    const reaches = (positions: Float32Array, x: number, y: number) =>
      [1, -1].every((side) => {
        for (let i = 0; i < positions.length; i += 3) {
          const d = Math.hypot(positions[i] - x, positions[i + 1] - y);
          if (d < 25 && side * positions[i + 2] > 45) return true;
        }
        return false;
      });
    assert.ok(reaches(frame.positions, 0, 0));
    assert.ok(reaches(fork.positions, geometry.f.x, geometry.f.y));
  });
}

for (const model of ["big-block", "steamroller"] as const) {
  test(`the drawings of the ${model} fit on the smallest frame`, () => {
    const { params } = PRESETS.find((p) => p.model === model)!;
    const geometry = computeGeometry({
      ...params,
      stack: 450,
      reach: 300,
      seattubeCT: 350,
    });
    const skins = skinsOf({ model, geometry, travel: 0 });
    const m = createMaterials();
    TRACK_MODELS[model].frame(m, geometry, skins, 0).traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const { array } = o.geometry.getAttribute("position");
      assert.ok((array as Float32Array).every(Number.isFinite));
    });
  });
}
