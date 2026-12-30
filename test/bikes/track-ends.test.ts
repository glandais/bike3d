import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { BIG_BLOCK } from "../../src/bike/allcity/shape.ts";
import { TIPO_PISTA } from "../../src/bike/cinelli/shape.ts";
import { LANGSTER } from "../../src/bike/langster/shape.ts";
import { computeMetalSkins } from "../../src/bike/metal/skins.ts";
import { STEAMROLLER } from "../../src/bike/surly/shape.ts";
import { computeGeometry } from "../../src/geometry.ts";
import { PRESETS, startState } from "../../src/presets.ts";

/** Boxes around the pieces of a mesh which do not touch each other */
function pieces(positions: Float32Array, index: Uint32Array): THREE.Box3[] {
  const parent = Array.from({ length: positions.length / 3 }, (_, i) => i);
  const root = (i: number) => {
    while (parent[i] !== i) i = parent[i] = parent[parent[i]];
    return i;
  };
  for (let i = 0; i < index.length; i += 3) {
    parent[root(index[i])] = root(index[i + 1]);
    parent[root(index[i + 1])] = root(index[i + 2]);
  }
  const boxes = new Map<number, THREE.Box3>();
  for (const i of index) {
    const box = boxes.get(root(i)) ?? new THREE.Box3();
    boxes.set(
      root(i),
      box.expandByPoint(new THREE.Vector3().fromArray(positions, 3 * i)),
    );
  }
  return [...boxes.values()];
}

for (const [name, shape] of [
  ["All-City Big Block", BIG_BLOCK],
  ["Cinelli Tipo Pista", TIPO_PISTA],
  ["Specialized Langster", LANGSTER],
  ["Surly Steamroller", STEAMROLLER],
] as const) {
  test(`the track ends of the ${name} are in one piece, without crumbs`, () => {
    const preset = PRESETS.find((p) => p.name === name)!;
    const { params } = startState("track", preset).bikes.track;
    const { frame } = computeMetalSkins(shape, computeGeometry(params), 20);
    // Those which end near the axle are the track ends, right and left
    const ends = pieces(frame.positions, frame.index).filter(
      ({ max }) => max.x < 100,
    );
    assert.equal(ends.length, 2, JSON.stringify(ends));
  });
}
