import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { createMaterials } from "../../src/bike/materials.ts";
import { FrontDerailleurView } from "../../src/bike/road/derailleurs.ts";
import { ROAD_PARAMS, computeGeometry } from "../../src/geometry.ts";
import { GROUPSETS, findGroupset, roadParts } from "../../src/groupsets.ts";
import { pitchRadius } from "../../src/sim/chain.ts";
import { canvases } from "../canvas.ts";

canvases();
const m = createMaterials();
const geometry = computeGeometry(ROAD_PARAMS);

function create(groupset: string, rings?: number) {
  const { usual } = findGroupset(groupset);
  const parts = roadParts({ groupset, ...usual, rings: rings ?? usual.rings });
  const view = new FrontDerailleurView(m, parts, geometry);
  const joints = [...view.joints];
  const wire = parts.control === "cable" ? joints.shift() : undefined;
  const [cage, ...links] = joints;
  const place = (ring: number) => {
    view.move(parts.chainrings[ring].z);
    view.updateMatrixWorld(true);
  };
  return { parts, view, wire, cage, links, place };
}

function triangles(o: THREE.Object3D): number {
  let sum = 0;
  o.traverse((mesh) => {
    if (!(mesh instanceof THREE.Mesh)) return;
    const { index, attributes } = mesh.geometry as THREE.BufferGeometry;
    sum += (index ?? attributes.position).count / 3;
  });
  return sum;
}

/** Every point of the meshes, where they are */
function* points(o: THREE.Object3D): Generator<THREE.Vector3> {
  const meshes: THREE.Mesh[] = [];
  o.traverse((c) => {
    if (c instanceof THREE.Mesh) meshes.push(c);
  });
  for (const { geometry: g, matrixWorld } of meshes) {
    const position = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < position.count; i++) {
      yield new THREE.Vector3()
        .fromBufferAttribute(position, i)
        .applyMatrix4(matrixWorld);
    }
  }
}

const limit = triangles(create("sram-force").view);
const SHIMANO = GROUPSETS.filter(
  ({ style, chainLine }) => style === "shimano" && chainLine.length > 1,
);

for (const { id, chainrings } of SHIMANO) {
  test(`${id}: no more triangles than the one of SRAM`, (t) => {
    const count = triangles(create(id).view);
    t.diagnostic(`${count} triangles, SRAM ${limit}`);
    assert.ok(count <= limit);
  });

  test(`${id}: the cage follows the size of the big ring`, (t) => {
    const gaps = chainrings.map((teeth, rings) => {
      const { cage, parts, place } = create(id, rings);
      place(1);
      const ring = parts.chainrings[1];
      let gap = Infinity;
      // The outer plate, on the outer side of the ring
      for (const p of points(cage)) {
        if (p.z < ring.z + 3) continue;
        gap = Math.min(gap, Math.hypot(p.x, p.y) - pitchRadius(teeth[1]));
      }
      return gap;
    });
    t.diagnostic(gaps.map((gap) => gap.toFixed(2)).join(", "));
    // Above the teeth
    for (const gap of gaps) assert.ok(gap > 3 && gap < 9);
    assert.ok(Math.max(...gaps) - Math.min(...gaps) < 0.3);
  });

  test(`${id}: the cage and its links move together`, () => {
    const { cage, links, parts, place } = create(id);
    const at = [0, 1].map((ring) => {
      place(ring);
      assert.equal(cage.position.z, parts.chainrings[ring].z);
      return links.map((link) => link.rotation.x);
    });
    // A parallelogram: both links turn by the same angle, outwards
    for (const [a, b] of at) assert.equal(a, b);
    assert.ok(at[0][0] - at[1][0] > 0.1);
  });

  if (create(id).wire) {
    test(`${id}: the cable stays in its clamp`, () => {
      const { links, wire, place } = create(id);
      for (const ring of [0, 1]) {
        place(ring);
        const ends = [-0.5, 0.5].map((y) =>
          new THREE.Vector3(0, y, 0).applyMatrix4(wire!.matrixWorld),
        );
        // The highest end of the wire
        const [end] = ends.sort((a, b) => b.y - a.y);
        let gap = Infinity;
        for (const p of points(links[0]))
          gap = Math.min(gap, p.distanceTo(end));
        assert.ok(gap < 4, `${gap.toFixed(1)} mm from the clamp`);
      }
    });
  }
}
