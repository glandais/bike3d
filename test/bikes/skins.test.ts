import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { skinsOf } from "../../src/bike/skins.ts";
import type { Surface } from "../../src/bike/road/blend.ts";
import { computeGeometry } from "../../src/geometry.ts";
import { BIG_BLOCK } from "../../src/bike/allcity/shape.ts";
import { TIPO_PISTA } from "../../src/bike/cinelli/shape.ts";
import { LANGSTER } from "../../src/bike/langster/shape.ts";
import { wholeStays } from "../../src/bike/metal/skins.ts";
import { STEAMROLLER } from "../../src/bike/surly/shape.ts";
import { teethShape } from "../../src/bike/teeth.ts";
import { HALF } from "../../src/bike/track/drivetrain.ts";
import { TRACK_CHAIN_LINE } from "../../src/sim/chain.ts";
import { PRESETS } from "../../src/presets.ts";

/**
 * Edges of the mesh which no other triangle goes beyond: holes in the skin.
 * Its two meshes, along the tubes and through the junctions, overlap.
 */
function findHoles({ positions, index }: Surface): THREE.Vector3[] {
  const SIZE = 4;
  const at = (i: number) => new THREE.Vector3().fromArray(positions, 3 * i);
  const place = (p: THREE.Vector3) =>
    [p.x, p.y, p.z].map((v) => Math.round(v * 1e3)).join();
  const names = Array.from({ length: positions.length / 3 }, (_, i) =>
    place(at(i)),
  );
  const cells = new Map<string, THREE.Triangle[]>();
  const edges = new Map<
    string,
    {
      count: number;
      from: THREE.Vector3;
      to: THREE.Vector3;
      out: THREE.Vector3;
    }
  >();
  const box = new THREE.Box3();
  for (let i = 0; i < index.length; i += 3) {
    const ids = [index[i], index[i + 1], index[i + 2]];
    const corners = ids.map(at);
    const triangle = new THREE.Triangle(corners[0], corners[1], corners[2]);
    if (triangle.getArea() < 1e-5) continue;
    box.setFromPoints(corners).expandByScalar(0.3);
    const [from, to] = [box.min, box.max].map((v) =>
      v.toArray().map((c) => Math.floor(c / SIZE)),
    );
    for (let x = from[0]; x <= to[0]; x++) {
      for (let y = from[1]; y <= to[1]; y++) {
        for (let z = from[2]; z <= to[2]; z++) {
          const key = [x, y, z].join();
          const cell = cells.get(key);
          if (cell) cell.push(triangle);
          else cells.set(key, [triangle]);
        }
      }
    }
    for (let k = 0; k < 3; k++) {
      const [a, b] = [ids[k], ids[(k + 1) % 3]];
      const key = [names[a], names[b]].sort().join("/");
      const known = edges.get(key);
      if (known) {
        known.count++;
        continue;
      }
      const [p, q] = [corners[k], corners[(k + 1) % 3]];
      const along = q.clone().sub(p).normalize();
      const out = p.clone().sub(corners[(k + 2) % 3]);
      out.addScaledVector(along, -out.dot(along)).normalize();
      edges.set(key, { count: 1, from: p, to: q, out });
    }
  }
  const closest = new THREE.Vector3();
  const isCovered = (p: THREE.Vector3) =>
    cells
      .get([p.x, p.y, p.z].map((c) => Math.floor(c / SIZE)).join())
      ?.some((t) => t.closestPointToPoint(p, closest).distanceTo(p) < 0.25);
  return [...edges.values()].flatMap(({ count, from, to, out }) => {
    if (count > 1) return [];
    const steps = Math.ceil(from.distanceTo(to));
    return Array.from({ length: steps }, (_, i) =>
      from
        .clone()
        .lerp(to, (i + 0.5) / steps)
        .addScaledVector(out, 0.4),
    ).filter((p) => !isCovered(p));
  });
}

// Not the surfaces with an open end hidden by another part
const CLOSED: [name: string, ...surfaces: ("frame" | "fork")[]][] = [
  ["Specialized Langster", "frame", "fork"],
  ["Merida Scultura Endurance", "frame"],
  ["BMC Teammachine SLR", "frame", "fork"],
  ["All-City Big Block", "fork"],
  ["Surly Steamroller", "fork"],
  ["Surly Pacer", "fork"],
];
for (const [name, ...surfaces] of CLOSED) {
  test(`the paint of the ${name} has no hole`, () => {
    const { model, params } = PRESETS.find((p) => p.name === name)!;
    if (!model || model === "custom") throw new Error("No frame");
    const geometry = computeGeometry(params);
    const skins = skinsOf({ model, geometry, travel: 0 });
    for (const surface of surfaces) {
      const holes = findHoles(skins[surface]);
      assert.deepEqual(
        holes.map((p) => p.toArray().map(Math.round)),
        [],
      );
    }
  });
}

test("the Look can be drawn when its fork is far too long for its frame", () => {
  const { params } = PRESETS.find((p) => p.model === "look-875")!;
  const geometry = computeGeometry({
    ...params,
    forkLength: 500,
    headtubeAngle: 90,
    bbDrop: 100,
    stack: 535,
  });
  assert.ok(geometry.headTubeLength < -50);
  const { frame } = skinsOf({ model: "look-875", geometry, travel: 0 });
  assert.ok(frame.positions.every(Number.isFinite));
  assert.ok(frame.normals.every(Number.isFinite));
});

test("the reflections go on from the track ends to the stays, on both sides", () => {
  const { params } = PRESETS.find((p) => p.model === "steamroller")!;
  const geometry = computeGeometry(params);
  const { frame } = skinsOf({ model: "steamroller", geometry, travel: 40 });
  const { positions, normals, index } = frame;
  // Both meshes overlap along the seat stays, above the axles
  const used = [...new Set(index)].filter((v) => {
    const [x, y, z] = positions.slice(3 * v, 3 * v + 3);
    return Math.hypot(x, y) < 100 && y > 30 && Math.abs(z) > 40;
  });
  for (const side of [1, -1]) {
    const near = used.filter((v) => positions[3 * v + 2] * side > 0);
    let pairs = 0;
    for (const a of near) {
      for (const b of near) {
        // The track ends are after the tubes
        if (b - a < 2000) continue;
        const [p, q] = [a, b].map((v) => positions.slice(3 * v, 3 * v + 3));
        if (Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) > 0.6) continue;
        const [m, n] = [a, b].map((v) => normals.slice(3 * v, 3 * v + 3));
        pairs++;
        assert.ok(m[0] * n[0] + m[1] * n[1] + m[2] * n[2] > 0.985);
      }
    }
    assert.ok(pairs > 5, `${pairs} pairs`);
  }
});

for (const [model, shape] of [
  ["steamroller", STEAMROLLER],
  ["big-block", BIG_BLOCK],
  ["tipo-pista", TIPO_PISTA],
  ["langster", LANGSTER],
] as const) {
  test(`the largest chainring turns beside the chain stay of the ${model}`, () => {
    const { params } = PRESETS.find((p) => p.model === model)!;
    const teeth = teethShape(70, undefined, "chainring").getPoints(4);
    const tip = Math.max(...teeth.map((p) => p.length()));
    const inside = TRACK_CHAIN_LINE - HALF;
    for (const chainStay of [375, params.chainStay, 430]) {
      const g = computeGeometry({ ...params, chainStay });
      const [stay] = wholeStays(shape, g, 0).chainStays;
      for (let i = 0; i <= 200; i++) {
        for (let j = 0; j < 36; j++) {
          const { axis, out } = stay.point(i / 200, (j * Math.PI) / 18);
          const p = axis.add(out);
          const around = Math.hypot(p.x - g.bb.x, p.y - g.bb.y) < tip;
          assert.ok(!around || p.z < inside - 0.6, `${chainStay}: ${p.z}`);
          // The usual tire has its room too
          const tire = params.tireWidth / 2;
          const ring = Math.hypot(p.x, p.y) - (g.wheelRadius - tire);
          assert.ok(Math.hypot(ring, p.z) > tire + 1);
        }
      }
    }
  });
}
