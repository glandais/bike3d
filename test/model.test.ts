import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { modelOf } from "../src/cad/model.ts";

test("the model is in metres, with a node for each instance", () => {
  const silver = new THREE.MeshStandardMaterial();
  silver.color.setRGB(1.2, 0.5, 0.5);
  const geometry = new THREE.BoxGeometry(10, 10, 10);
  const spokes = new THREE.InstancedMesh(geometry, silver, 3);
  for (let i = 0; i < 3; i++) {
    spokes.setMatrixAt(i, new THREE.Matrix4().makeTranslation(0, 100 * i, 0));
  }
  spokes.count = 2;
  const hidden = new THREE.Mesh(geometry, silver);
  hidden.visible = false;
  const wheel = new THREE.Group().add(spokes, hidden);
  wheel.position.set(1000, 300, 0);
  wheel.rotation.z = 1;
  const off = new THREE.Group().add(new THREE.Mesh(geometry, silver));
  off.visible = false;

  const model = modelOf(
    "Bike",
    [
      { name: "Wheel", object: wheel },
      { name: "Off", object: off },
    ],
    new Map([[silver, "silver"]]),
  );
  model.updateMatrixWorld();
  assert.deepEqual(
    model.children.map(({ name }) => name),
    ["Wheel"],
  );
  const [node] = model.children;
  assert.equal(node.children.length, 2);
  const [a, b] = node.children as THREE.Mesh<
    THREE.BufferGeometry,
    THREE.MeshStandardMaterial
  >[];
  assert.equal(a.geometry, geometry);
  assert.equal(a.material, b.material);
  assert.equal(a.material.name, "silver");
  assert.equal(a.material.color.r, 1);
  assert.equal(silver.color.r, 1.2);

  // Forward is z, and the node turns around the axle
  const close = (o: THREE.Object3D, expected: [number, number, number]) => {
    const p = new THREE.Vector3().setFromMatrixPosition(o.matrixWorld);
    assert.ok(p.distanceTo(new THREE.Vector3(...expected)) < 1e-6);
  };
  close(node, [0, 0.3, 1]);
  close(b, [0, 0.3 + 0.1 * Math.cos(1), 1 - 0.1 * Math.sin(1)]);
});
