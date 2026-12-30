import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { createMaterials } from "../../src/bike/materials.ts";
import {
  HUB_FACE,
  PEDAL_FACE,
  createRoadCrankset,
} from "../../src/bike/road/drivetrain.ts";
import { GROUPSETS, roadParts } from "../../src/groupsets.ts";
import { canvases } from "../canvas.ts";

canvases();
const m = createMaterials();
const LENGTHS = [155, 172.5, 185];
const MODERN = GROUPSETS.filter(({ id }) => /^(shimano|sram)/.test(id)).filter(
  ({ id }) => id !== "shimano-7800",
);

function create(groupset: string, rings: number, length: number) {
  const { usual } = GROUPSETS.find((g) => g.id === groupset)!;
  const parts = roadParts({ groupset, ...usual, rings });
  const crankset = createRoadCrankset(m, parts, length);
  crankset.updateMatrixWorld(true);
  const [right, left] = crankset.children.slice(-2);
  return { parts, crankset, right, left };
}

/** Every point of the meshes, where they are */
function points(o: THREE.Object3D): THREE.Vector3[] {
  const all: THREE.Vector3[] = [];
  o.traverse((mesh) => {
    if (!(mesh instanceof THREE.Mesh)) return;
    const { position } = mesh.geometry.attributes;
    for (let i = 0; i < position.count; i++) {
      const p = new THREE.Vector3().fromBufferAttribute(position, i);
      all.push(p.applyMatrix4(mesh.matrixWorld));
    }
  });
  return all;
}

test("the crank arms reach the pedals, for all the lengths and chainrings", () => {
  for (const { id, chainrings } of MODERN) {
    for (const rings of chainrings.keys()) {
      for (const length of LENGTHS) {
        const { right, left } = create(id, rings, length);
        for (const [arm, side] of [
          [right, 1],
          [left, -1],
        ] as const) {
          const name = `${id} ${chainrings[rings]} ${length} ${side}`;
          const all = points(arm);
          assert.ok(
            all.every(({ x, y, z }) => Number.isFinite(x + y + z)),
            name,
          );
          const ends = all.map(({ x }) => x * side);
          const end = Math.max(...ends);
          assert.ok(end > length + 15 && end < length + 22, `${name}: ${end}`);
          const face = Math.max(...all.map(({ z }) => z * side));
          assert.ok(face >= PEDAL_FACE - 0.2, `${name}: ${face}`);
          assert.ok(face <= PEDAL_FACE + 0.5, `${name}: ${face}`);
        }
      }
    }
  }
});

test("the drive arm goes outside of the cage of the front derailleur", () => {
  for (const { id, chainrings } of MODERN) {
    for (const length of LENGTHS) {
      const { right } = create(id, 0, length);
      const inner = points(right)
        .filter(({ x, y }) => Math.hypot(x, y) > 96)
        .reduce((z, p) => Math.min(z, p.z), Infinity);
      const name = `${id} ${chainrings[0]} ${length}: ${inner}`;
      assert.ok(inner > PEDAL_FACE - 13, name);
      assert.ok(inner < PEDAL_FACE - 10, name);
    }
  }
});

test("the drive arm of Shimano is one piece with its spider", () => {
  for (const { id } of MODERN.filter(({ id }) => id.startsWith("shimano"))) {
    const { right } = create(id, 0, 172.5);
    const reach = (angle: number) => {
      const [x, y] = [Math.cos(angle), Math.sin(angle)];
      return Math.max(
        ...points(right)
          .filter((p) => Math.abs(p.y * x - p.x * y) < 3)
          .map((p) => p.x * x + p.y * y),
      );
    };
    for (const arm of [57, 128, 233, 307]) {
      const length = reach(THREE.MathUtils.degToRad(arm));
      assert.ok(length > 45, `${id} ${arm}: ${length}`);
    }
    // Nothing between the arms, but the end of the hub
    assert.ok(reach(Math.PI) < 45, id);
    const hub = points(right).filter(({ x, y }) => Math.hypot(x, y) < 10);
    assert.ok(hub.every(({ z }) => z < HUB_FACE + 3));
  }
});
