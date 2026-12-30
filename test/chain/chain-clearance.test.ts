import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { createMaterials } from "../../src/bike/materials.ts";
import {
  FrontDerailleurView,
  RearDerailleurView,
} from "../../src/bike/road/derailleurs.ts";
import { ROAD_PARAMS, computeGeometry } from "../../src/geometry.ts";
import { roadParts } from "../../src/groupsets.ts";
import { RoadDrive } from "../../src/sim/road/drive.ts";
import { canvases } from "../canvas.ts";

canvases();
const m = createMaterials();
const geometry = computeGeometry(ROAD_PARAMS);
/** Half of the height of the plates between the pins, mm */
const HALF_HEIGHT = 2.9;

/** Points all over the triangles of a mesh, in the scene */
function* surface(mesh: THREE.Mesh): Generator<THREE.Vector3> {
  const { index, attributes } = mesh.geometry as THREE.BufferGeometry;
  const position = attributes.position as THREE.BufferAttribute;
  const corner = (i: number) =>
    new THREE.Vector3()
      .fromBufferAttribute(position, index ? index.getX(i) : i)
      .applyMatrix4(mesh.matrixWorld);
  for (let i = 0; i < (index ?? position).count; i += 3) {
    const [a, b, c] = [corner(i), corner(i + 1), corner(i + 2)];
    const longest = Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a));
    const n = Math.ceil(longest / 1.5);
    for (let u = 0; u <= n; u++) {
      for (let v = 0; v <= n - u; v++) {
        yield new THREE.Vector3()
          .addScaledVector(a, u / n)
          .addScaledVector(b, v / n)
          .addScaledVector(c, (n - u - v) / n);
      }
    }
  }
}

/** Points of a part which are in the chain, which is laid on a gear */
function pointsInChain(
  groupset: string,
  rings: number,
  cassette: string,
  [ring, cog]: [number, number],
  which: "front" | "rear",
): number {
  const parts = roadParts({ groupset, rings, cassette });
  const drive = new RoadDrive();
  drive.configure(geometry, parts, ring, cog);
  drive.reset();
  let part: THREE.Object3D;
  let center = geometry.r;
  if (which === "front") {
    const view = new FrontDerailleurView(m, parts, geometry);
    view.move(parts.chainrings[ring].z);
    part = view;
    center = geometry.bb;
  } else {
    const view = new RearDerailleurView(m, parts, drive.mechanism);
    view.move(drive.rear, [0, 0]);
    // Without the pulleys, whose teeth are in the chain
    for (const pulley of view.joints.slice(-2)) pulley.clear();
    part = view;
  }
  part.position.set(center.x, center.y, 0);
  part.updateMatrixWorld(true);
  const { pins } = drive.pose;
  const pin = (i: number) => new THREE.Vector3().fromArray(pins, 3 * i);
  const links = Array.from({ length: drive.links }, (_, i) => {
    return new THREE.Line3(pin(i), pin((i + 1) % drive.links));
  });
  const box = new THREE.Box3().setFromObject(part).expandByScalar(20);
  const near = links.filter(({ start }) => box.containsPoint(start));
  const half = parts.chain.width / 2;
  const closest = new THREE.Vector3();
  let count = 0;
  part.traverse((mesh) => {
    if (!(mesh instanceof THREE.Mesh)) return;
    for (const p of surface(mesh)) {
      for (const link of near) {
        link.closestPointToPoint(p, true, closest);
        const [dx, dy] = [p.x - closest.x, p.y - closest.y];
        const inside = Math.abs(p.z - closest.z) < half - 0.3;
        if (inside && Math.hypot(dx, dy) < HALF_HEIGHT) count++;
      }
    }
  });
  return count;
}

test("the chain on both smallest sprockets is above the end of the front cage", () => {
  for (const [groupset, rings, cassette] of [
    ["campagnolo-13", 6, "11-36"],
    ["campagnolo-13", 3, "10-29"],
    ["campagnolo-12", 2, "10-25"],
  ] as const) {
    const points = pointsInChain(groupset, rings, cassette, [0, 0], "front");
    assert.equal(points, 0, `${groupset} ${rings} ${cassette}`);
  }
});

test("the chain on both biggest sprockets is above the end of the rear cage", () => {
  for (const cassette of ["10-25", "10-27", "10-29"]) {
    const points = pointsInChain("campagnolo-12", 0, cassette, [1, 11], "rear");
    assert.equal(points, 0, cassette);
  }
});
