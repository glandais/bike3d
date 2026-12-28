import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { legibility, MotionBlur } from "../src/bike/motion.ts";

test("the blur takes the place of the spokes while the wheel turns", () => {
  const spokes = new THREE.Mesh();
  const tire = new THREE.Mesh();
  const mark = new THREE.Mesh(
    new THREE.PlaneGeometry(),
    new THREE.MeshStandardMaterial({ transparent: true }),
  );
  const printed = mark.material;
  const wheel = new THREE.Group().add(spokes, tire, mark);
  const rod = {
    from: new THREE.Vector3(20, 0, 0),
    to: new THREE.Vector3(0, 270, 0),
    width: 2,
    color: new THREE.Color("#555"),
  };
  const blur = new MotionBlur(wheel, [rod], [spokes]);
  const shown = () =>
    [blur, spokes, tire, mark].map(({ visible }) => (visible ? 1 : 0)).join("");
  blur.show(0);
  assert.equal(shown(), "0111");
  blur.show(-0.05);
  assert.equal(shown(), "1011");
  blur.show(0.4);
  assert.equal(shown(), "1010");
  blur.show(0);
  assert.equal(shown(), "0111");
  assert.equal(mark.material.opacity, 1);
  // The same marking on the frame does not fade
  assert.notEqual(mark.material, printed);
});

test("the markings are read when the wheel turns slowly, both ways", () => {
  assert.equal(legibility(0.01), 1);
  assert.equal(legibility(-0.4), 0);
  assert.equal(legibility(0.1), legibility(-0.1));
});
