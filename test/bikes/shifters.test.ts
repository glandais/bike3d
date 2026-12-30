import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { GROUPSETS } from "../../src/groupsets.ts";
import {
  BIKES,
  colorOf,
  m,
  onBike,
  shifters,
  testLevers,
} from "./levers-helpers.ts";

/** Material which only one kind has */
const KINDS = {
  trigger: "shifter",
  switch: "switchShell",
  pod: "pod",
} as const;

test("a flat bar has a shifter for each derailleur, of the right kind", () => {
  const choose = onBike(BIKES[0], "flat");
  for (const { id } of GROUPSETS) {
    const { content } = choose(id);
    const { kind, sides } = shifters(id);
    for (const [name, material] of Object.entries(KINDS)) {
      const color = `#${m[material].color.getHexString()}`;
      const found = new Set<number>();
      content.traverse((o) => {
        if (!(o instanceof THREE.Mesh) || colorOf(o) !== color) return;
        o.updateWorldMatrix(true, false);
        const position = o.geometry.getAttribute("position");
        const p = new THREE.Vector3();
        for (let i = 0; i < position.count; i += 50) {
          p.fromBufferAttribute(position, i).applyMatrix4(o.matrixWorld);
          found.add(Math.sign(p.z));
        }
      });
      const right = name === kind ? sides : [];
      assert.deepEqual([...found].sort(), right, `${id} ${name}`);
    }
  }
});

// Same parts as above: they are only computed once
testLevers(BIKES[0]);
