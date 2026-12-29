import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { ChainView } from "../src/bike/chain.ts";
import { createMaterials } from "../src/bike/materials.ts";
import { GROUPSETS } from "../src/groupsets.ts";
import { PITCH } from "../src/sim/chain.ts";
import type { DrivetrainPose } from "../src/sim/pose.ts";
import { canvases } from "./canvas.ts";

canvases();

test("only the groupsets of SRAM have the flat top chain", () => {
  for (const { id, style, chain } of GROUPSETS)
    assert.equal(chain.flatTop, style === "sram", id);
});

test("the road chain has the sizes of the Shimano HG901", () => {
  const view = new ChainView(createMaterials(), "road");
  // A square of 4 links: 2 inner ones, a quick link and an outer one
  const pins = [0, 0, 0, PITCH, 0, 0, PITCH, -PITCH, 0, 0, -PITCH, 0];
  const pose = { pins, load: [0, 0, 0, 0] } as unknown as DrivetrainPose;
  const size = () => {
    view.group.updateMatrixWorld(true);
    const box = new THREE.Box3();
    for (const mesh of view.group.children as THREE.InstancedMesh[]) {
      if (!mesh.visible) continue;
      mesh.computeBoundingBox();
      box.union(mesh.boundingBox!);
    }
    return box.getSize(new THREE.Vector3());
  };
  view.update(pose, {});
  assert.ok(Math.abs(size().z - 5.66) < 0.01, `${size().z} mm wide`);
  assert.ok(Math.abs(size().x - PITCH - 2 * 4.215) < 0.05, `${size().x} mm`);
  view.update(pose, { width: 7.3 });
  assert.ok(Math.abs(size().z - 7.3) < 0.01, `${size().z} mm wide`);
});
