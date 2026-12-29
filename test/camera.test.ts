import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";

Object.assign(globalThis, { matchMedia: () => ({ matches: false }) });
const { getFraming } = await import("../src/view/camera.ts");

const landmarks = (top: number) => ({
  hub: new THREE.Vector3(-400, 334),
  middle: 90,
  wheelbase: 980,
  chain: 42,
  top,
});

test("the views of the whole bike show the saddle of a high one", () => {
  for (const view of ["bike", "side", "front", "rear"] as const) {
    const edges = (top: number) => {
      const { target, height } = getFraming(view, landmarks(top));
      return [target.y - height / 2, target.y + height / 2];
    };
    const [low, high] = edges(980);
    const [lower, higher] = edges(1200);
    assert.ok(high > 980 && higher > 1200, view);
    // The floor stays where it was
    assert.ok(Math.abs(lower - low) < 1e-6, view);
  }
});

test("the views of a part do not depend on the height of the bike", () => {
  for (const view of ["drivetrain", "sprocket", "derailleur"] as const) {
    const [a, b] = [980, 1200].map((top) => getFraming(view, landmarks(top)));
    assert.deepEqual(a, b);
  }
});
