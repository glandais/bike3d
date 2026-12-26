import assert from "node:assert/strict";
import { test } from "node:test";
import {
  calculateChainstay,
  findChainringCombos,
} from "../src/finder/finder.ts";

test("finds the chainstay of a known drivetrain", () => {
  const chainstay = calculateChainstay(51, 15, 98, 0)!;
  assert.ok(Math.abs(chainstay - 406) < 1, String(chainstay));
});

test("only gives combinations within the limits", () => {
  const combos = findChainringCombos({
    csMin: 381,
    csMax: 396,
    ratioMin: 2.6,
    ratioMax: 3.4,
    cogMin: 13,
    cogMax: 21,
    chainringMin: 46,
    chainringMax: 55,
    chainLinksMin: 80,
    chainLinksMax: 130,
    allowHalfLink: false,
    maxChainWear: 0.0075,
    chainringCount: 2,
  });
  assert.ok(combos.length > 0);
  for (const { chainLinks, allCogs } of combos) {
    assert.equal(chainLinks % 2, 0);
    for (const { chainstay, chainstayWeared } of allCogs) {
      assert.ok(chainstay >= 381 && chainstayWeared <= 396);
    }
  }
});
