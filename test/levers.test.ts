import assert from "node:assert/strict";
import { test } from "node:test";
import type * as THREE from "three";
import type { HoodName } from "../src/bike/road/hoods.ts";
import { cockpitRules } from "../src/cockpit.ts";
import { GROUPSETS } from "../src/groupsets.ts";
import { BIKES, SHAPES, alike, keyOf, onBike } from "./levers-helpers.ts";

/** Written out: a new groupset has to be thought about */
const LEVERS: Record<string, HoodName> = {
  "shimano-105": "di2",
  "shimano-ultegra": "di2",
  "shimano-dura-ace": "di2",
  "shimano-tiagra": "sti",
  "shimano-claris": "sti",
  "shimano-7800": "sti",
  "shimano-grx-2": "sti",
  "shimano-grx-1": "sti",
  "sram-rival": "sram",
  "sram-force": "sram",
  "sram-red": "sram",
  "sram-xplr": "sram",
  "campagnolo-12": "custom",
  "campagnolo-13": "custom",
  "campagnolo-ekar": "custom",
};

test("the four shapes of levers are different", () => {
  for (const { name, sizes } of SHAPES) {
    const same = SHAPES.filter((s) => alike(s.sizes[0], sizes[0]));
    assert.deepEqual([sizes.length, same.map((s) => s.name)], [2, [name]]);
  }
});

test("each groupset has its levers", () => {
  assert.deepEqual(
    GROUPSETS.map(({ id }) => id).sort(),
    Object.keys(LEVERS).sort(),
  );
});

for (const bike of BIKES) {
  test(`the levers of the ${bike.name} are those of its groupset`, () => {
    for (const kind of cockpitRules("road", bike.model).kinds) {
      const choose = onBike(bike, kind);
      let before: { id: string; content: THREE.Object3D } | undefined;
      // Each one after another one, then back to the first one
      const [first] = GROUPSETS;
      for (const { id } of [...GROUPSETS, first]) {
        const { shapes, content } = choose(id);
        const name = `${kind} ${id}`;
        assert.deepEqual(
          shapes,
          kind === "flat" ? [] : [LEVERS[id], LEVERS[id]],
          name,
        );
        // Built again only when its levers or its shifters are other ones
        const same =
          before &&
          (kind === "flat"
            ? keyOf(before.id) === keyOf(id)
            : LEVERS[before.id] === LEVERS[id]);
        if (before) assert.equal(content === before.content, same, name);
        before = { id, content };
      }
    }
  });
}
