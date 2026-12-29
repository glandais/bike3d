import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { HIDDEN } from "../src/bike/occlusion.ts";
import {
  Merged,
  canMerge,
  isThin,
  merge,
  mergeable,
  rigidParts,
  simplify,
} from "../src/bike/stand-ins.ts";
import { solidsOf } from "../src/cad/solids.ts";

function finish<T>(work: Generator<void, T>): T {
  for (;;) {
    const { value, done } = work.next();
    if (done) return value;
  }
}

const material = new THREE.MeshStandardMaterial();
const box = (x: number, of: THREE.Material = material) => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(10, 10, 10), of);
  mesh.receiveShadow = true;
  mesh.position.x = x;
  return mesh;
};

/** Of a closed shape: negative when its triangles are seen from the inside */
function volume({ index, attributes }: THREE.BufferGeometry): number {
  const [a, b, c] = [0, 1, 2].map(() => new THREE.Vector3());
  let sum = 0;
  for (let i = 0; i < index!.count; i += 3) {
    a.fromBufferAttribute(attributes.position, index!.getX(i));
    b.fromBufferAttribute(attributes.position, index!.getX(i + 1));
    c.fromBufferAttribute(attributes.position, index!.getX(i + 2));
    sum += a.dot(b.cross(c)) / 6;
  }
  return sum;
}

test("the meshes go with the joint which moves them", () => {
  const [fixed, moved, deep] = [box(0), box(1), box(2)];
  const joint = new THREE.Group().add(new THREE.Group().add(moved, deep));
  const root = new THREE.Group().add(fixed, joint);
  const parts = rigidParts(root, new Set([joint, deep]));
  assert.deepEqual(
    parts.map(({ node, meshes }) => [node, meshes]),
    [
      [root, [fixed]],
      [joint, [moved]],
      [deep, [deep]],
    ],
  );
});

test("a rough shape has the volume of its meshes, even in a mirror", () => {
  const mirrored = box(50);
  mirrored.scale.z = -1;
  const node = new THREE.Group().add(box(0), mirrored);
  node.position.set(300, 20, 0);
  const meshes = node.children as THREE.Mesh[];
  const shape = finish(simplify({ node, meshes }, 1));
  assert.ok(Math.abs(volume(shape) - 2000) < 1);
  // The 24 vertices of a box are at 8 places
  assert.equal(shape.attributes.position.count, 16);
});

test("what is smaller than the cells is left out", () => {
  const ball = new THREE.Mesh(new THREE.SphereGeometry(100, 200, 100));
  const shape = finish(simplify({ node: ball, meshes: [ball] }, 10));
  assert.ok(shape.index!.count < ball.geometry.index!.count / 4);
  assert.ok(volume(shape) / ((4 / 3) * Math.PI * 1e6) > 0.93);
});

test("the meshes of the same material are merged", () => {
  const glass = new THREE.MeshStandardMaterial({ transparent: true });
  const other = new THREE.MeshStandardMaterial();
  const [a, b] = [box(0), box(50)];
  b.scale.z = -1;
  b.geometry.setAttribute(
    HIDDEN,
    new THREE.BufferAttribute(new Uint8Array(24), 1, true),
  );
  const node = new THREE.Group().add(a, b, box(9, glass), box(9, glass));
  node.add(box(20, other));
  const [part, ...rest] = mergeable(rigidParts(node, new Set())[0]);
  assert.equal(rest.length, 0);
  assert.deepEqual(part.meshes, [a, b]);
  const merged = finish(merge(part));
  assert.equal(merged.material, material);
  assert.ok(Math.abs(volume(merged.geometry) - 2000) < 1e-3);
  const { attributes } = merged.geometry;
  assert.equal(attributes.uv, undefined);
  // It gets its own shade
  assert.equal(attributes[HIDDEN], undefined);
  // The normals still go outwards
  const p = new THREE.Vector3();
  const n = new THREE.Vector3();
  for (let i = 0; i < attributes.position.count; i++) {
    p.fromBufferAttribute(attributes.position, i);
    p.x -= i < 24 ? 0 : 50;
    assert.ok(p.dot(n.fromBufferAttribute(attributes.normal, i)) > 4.99);
  }
});

test("a merged part has fewer triangles from afar", () => {
  const ball = new THREE.Mesh(
    new THREE.SphereGeometry(20, 200, 100).deleteAttribute("uv"),
    material,
  );
  ball.receiveShadow = true;
  const node = new THREE.Group().add(ball);
  const merged = finish(merge(mergeable({ node, meshes: [ball] })[0]));
  const from = (distance: number) => {
    merged.choose(new THREE.Vector3(distance, 0, 0), 0.001);
    assert.ok(volume(merged.geometry) / ((4 / 3) * Math.PI * 8000) > 0.97);
    return merged.geometry.index!.count;
  };
  const all = ball.geometry.index!.count;
  assert.equal(from(100), all);
  const [middle, far] = [from(1000), from(5000)];
  assert.ok(middle < all && far < middle / 2);
  assert.equal(from(100), all);
});

test("a merged part frees all its levels", () => {
  const ball = new THREE.Mesh(
    new THREE.SphereGeometry(20, 200, 100).deleteAttribute("uv"),
    material,
  );
  ball.receiveShadow = true;
  const node = new THREE.Group().add(ball);
  const merged = finish(merge(mergeable({ node, meshes: [ball] })[0]));
  const used = new Set<unknown>();
  for (const distance of [100, 1000, 2000, 5000]) {
    merged.choose(new THREE.Vector3(distance, 0, 0), 0.001);
    used.add(merged.geometry.index);
  }
  assert.ok(used.size > 1);
  // As three does: what the geometry has when it is disposed
  const freed = new Set<unknown>();
  for (const geometry of [merged.geometry, merged.rough]) {
    geometry.addEventListener("dispose", ({ target }) => {
      freed.add(target.index);
      for (const one of Object.values(target.attributes)) freed.add(one);
    });
  }
  merged.geometry.dispose();
  assert.ok([...used, merged.rough.index].every((index) => freed.has(index)));
});

test("the grooves of a turned metal keep their axis", () => {
  const turned = new THREE.MeshPhysicalMaterial({ anisotropy: 0.6 });
  const [a, b, c] = [0, 0, 30].map((x) => box(x, turned));
  b.rotation.z = 0.4;
  b.position.z = 12;
  const node = new THREE.Group().add(a, b, c);
  assert.deepEqual(mergeable({ node, meshes: [a, b, c] })[0].meshes, [a, b]);
});

test("a stand-in is not a part of the bike", () => {
  const node = new THREE.Group().add(box(0), box(50));
  const meshes = node.children as THREE.Mesh[];
  assert.ok(meshes.every(canMerge));
  node.add(finish(merge({ node, meshes: [...meshes] })));
  assert.ok(node.children[2] instanceof Merged);
  assert.equal(solidsOf("FRAME", node).length, 2);
  assert.equal(rigidParts(node, new Set())[0].meshes.length, 2);
});

test("the drawings of a material are printed at once, in the same order", () => {
  const [ink, other] = [0, 1].map(
    () => new THREE.MeshStandardMaterial({ transparent: true }),
  );
  const print = (x: number, order: number, of = ink) => {
    const mesh = box(x, of);
    mesh.renderOrder = order;
    return mesh;
  };
  const [a, between, b, over] = [
    print(0, 1),
    print(100, 2, other),
    print(50, 3),
    // Above the one of the other material: it cannot go back under it
    print(105, 4),
  ];
  const last = print(200, 5);
  const node = new THREE.Group().add(last, over, b, between, a);
  const meshes = node.children as THREE.Mesh[];
  const groups = mergeable({ node, meshes });
  assert.deepEqual(
    groups.map((group) => group.meshes),
    [
      [a, b],
      [over, last],
    ],
  );
  const merged = finish(merge(groups[1]));
  assert.equal(merged.renderOrder, 4);
  ink.opacity = 0;
  merged.choose(new THREE.Vector3(), 0.001);
  assert.equal(merged.visible, false);
});

test("a cable is thin, a tube is not", () => {
  const rod = (radius: number) =>
    new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 200, 24));
  assert.ok(isThin(rod(0.6), 2));
  assert.ok(!isThin(rod(4), 2));
});
