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
  for (let i = 0; i < 20; i++) blur.show(-0.06);
  assert.equal(shown(), "1011");
  blur.show(0.4);
  assert.equal(shown(), "1010");
  blur.show(0);
  assert.equal(shown(), "0111");
  assert.equal(mark.material.opacity, 1);
  // The same marking on the frame does not fade
  assert.notEqual(mark.material, printed);
});

test("the spokes stay sharp in slow motion, even when an image is late", () => {
  const spokes = new THREE.Mesh();
  const wheel = new THREE.Group().add(spokes);
  const rod = {
    from: new THREE.Vector3(20, 0, 0),
    to: new THREE.Vector3(0, 270, 0),
    width: 2,
    color: new THREE.Color("#555"),
  };
  const blur = new MotionBlur(wheel, [rod], [spokes]);
  // 120 rpm with 53 x 11, at 2 % of the time and 60 images per second
  const slow = (((120 * 2 * Math.PI) / 60) * (53 / 11) * 0.02) / 60;
  for (let i = 0; i < 100; i++) {
    blur.show(i % 10 === 9 ? 3 * slow : slow);
    assert.ok(spokes.visible && !blur.visible, `image ${i}`);
  }
  // At full speed they are blurred at once, then sharp again when it slows down
  blur.show(50 * slow);
  assert.ok(blur.visible && !spokes.visible);
  for (let i = 0; i < 20; i++) blur.show(slow);
  assert.ok(spokes.visible && !blur.visible);
});

test("the markings are read when the wheel turns slowly, both ways", () => {
  assert.equal(legibility(0.01), 1);
  assert.equal(legibility(-0.4), 0);
  assert.equal(legibility(0.1), legibility(-0.1));
});
