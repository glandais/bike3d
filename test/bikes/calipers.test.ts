import assert from "node:assert/strict";
import { test } from "node:test";
import { caliperOf } from "../../src/bike/road/calipers.ts";
import { GROUPSETS } from "../../src/groupsets.ts";
import { KNOWN, SHAPES, testCalipers } from "./calipers-helpers.ts";

test("the shapes of calipers are different", () => {
  assert.equal(new Set(KNOWN.map(({ look }) => look)).size, 6);
});

test("each style of groupset has its calipers", () => {
  for (const { id, style } of GROUPSETS) {
    assert.equal(caliperOf({ style }), SHAPES[style], id);
  }
  const styles = new Set(GROUPSETS.map(({ style }) => style));
  assert.deepEqual([...styles].sort(), Object.keys(SHAPES).sort());
});

testCalipers((model) => ["custom", "venge", "pacer"].includes(model));
