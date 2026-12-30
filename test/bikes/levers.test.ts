import assert from "node:assert/strict";
import { test } from "node:test";
import { GROUPSETS } from "../../src/groupsets.ts";
import { BIKES, LEVERS, SHAPES, alike, testLevers } from "./levers-helpers.ts";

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

// The custom bike is with the shifters, which are built on it
BIKES.slice(1).forEach(testLevers);
