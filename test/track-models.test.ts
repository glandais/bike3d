import assert from "node:assert/strict";
import { test } from "node:test";
import { skinsOf } from "../src/bike/skins.ts";
import { computeGeometry } from "../src/geometry.ts";
import { PRESETS } from "../src/presets.ts";

for (const { name, style, model, slot, params } of PRESETS) {
  if (style !== "track" || !model || model === "custom" || !slot) continue;
  test(`the frame and the fork of the ${name} reach both axles`, () => {
    const geometry = computeGeometry({ ...params, chainStay: slot.max });
    const front = computeGeometry({ ...params, chainStay: slot.min });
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
