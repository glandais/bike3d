import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import {
  HIDDEN,
  receiveOcclusion,
  unbury,
  copyMaterial,
} from "../src/bike/occlusion.ts";
import { modelOf } from "../src/cad/model.ts";
import { viewDirection } from "../src/view/occlusion.ts";

test("the end of a tube inside another one does not darken the rest", () => {
  // Two triangles from the surface to the inside, and one which is inside
  const hidden = Uint8Array.of(40, 60, 255, 255, 255);
  unbury(hidden, [0, 1, 2, 1, 3, 2, 2, 3, 4]);
  assert.equal(hidden[0], 40);
  assert.equal(hidden[1], 60);
  for (const v of hidden) assert.ok(v <= 60);
});

test("a part whose ends are both hidden is not black", () => {
  const hidden = Uint8Array.of(255, 255, 255);
  unbury(hidden, null);
  assert.deepEqual([...hidden], [0, 0, 0]);
});

test("the parts are seen evenly from all around", () => {
  const sum = new THREE.Vector3();
  const seen = new Set<string>();
  for (let i = 0; i < 128; i++) {
    const d = viewDirection(i);
    assert.ok(Math.abs(d.length() - 1) < 1e-9);
    sum.add(d);
    seen.add(d.toArray().join());
  }
  assert.equal(seen.size, 128);
  assert.ok(sum.length() / 128 < 0.01);
});

test("materials keep their own shader and do not share their programs", () => {
  const make = (added: string) => {
    const material = new THREE.MeshStandardMaterial();
    material.onBeforeCompile = (shader) => {
      shader.vertexShader += added;
    };
    material.customProgramCacheKey = () => added;
    receiveOcclusion(material);
    return material;
  };
  const material = make("// a");
  assert.notEqual(
    material.customProgramCacheKey(),
    make("// b").customProgramCacheKey(),
  );
  const { vertexShader, fragmentShader } = THREE.ShaderLib.physical;
  const shader = { vertexShader, fragmentShader, uniforms: {} };
  material.onBeforeCompile(shader as never, null as never);
  assert.match(shader.vertexShader, /vHidden = hidden;/);
  assert.match(shader.vertexShader, /\/\/ a$/);
  assert.match(shader.fragmentShader, /ambientOcclusion = 1\.0 - clamp/);
  assert.doesNotMatch(shader.fragmentShader, /aoMapIntensity/);
});

test("the exported file does not hold the shade", () => {
  const geometry = new THREE.BoxGeometry();
  const count = geometry.attributes.position.count;
  geometry.setAttribute(
    HIDDEN,
    new THREE.BufferAttribute(new Uint8Array(count), 1, true),
  );
  const object = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial());
  const model = modelOf("x", [{ name: "box", object }], new Map());
  const copy = model.children[0].children[0] as THREE.Mesh;
  assert.equal(copy.geometry.hasAttribute(HIDDEN), false);
  assert.equal(copy.geometry.attributes.position, geometry.attributes.position);
  assert.ok(geometry.hasAttribute(HIDDEN));
});

test("the copy of a material which is shaded is not changed twice", () => {
  const material = new THREE.MeshStandardMaterial();
  receiveOcclusion(material);
  const copy = copyMaterial(material);
  // Again, for the next bike
  receiveOcclusion(copy);
  assert.equal(copy.onBeforeCompile, material.onBeforeCompile);
  assert.equal(copy.customProgramCacheKey(), material.customProgramCacheKey());
});
