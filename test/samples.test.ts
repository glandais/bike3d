import assert from "node:assert/strict";
import { test } from "node:test";
import { SAMPLES, sampleAt, type Shift } from "../src/view/samples.ts";

const samples = Array.from({ length: SAMPLES }, (_, i) => sampleAt(i));

test("the mean image of a long exposure does not move", () => {
  for (const key of ["pixel", "lens", "lamp"] as const) {
    for (const axis of [0, 1]) {
      const sum = samples.reduce((total, s) => total + s[key][axis], 0);
      assert.ok(Math.abs(sum / SAMPLES) < 0.03, `${key} ${axis}`);
    }
  }
});

test("all the lens and all the lamp are used, each place once", () => {
  for (const key of ["lens", "lamp"] as const) {
    const radii = samples.map((s) => Math.hypot(...(s[key] as Shift)));
    assert.ok(Math.max(...radii) < 1 && Math.max(...radii) > 0.97);
    assert.equal(new Set(samples.map((s) => s[key].join())).size, SAMPLES);
  }
});
