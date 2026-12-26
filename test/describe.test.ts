import assert from "node:assert/strict";
import { test } from "node:test";
import { findChainringCombos } from "../src/finder/finder.ts";
import {
  ORDERS,
  rateSkids,
  remarksOn,
  sortCombos,
  sprocketsOf,
  type Order,
} from "../src/finder/describe.ts";

const INPUTS = {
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
};
const combos = findChainringCombos(INPUTS);

test("every set of parts gets remarks", () => {
  for (const combo of combos) {
    assert.ok(remarksOn(combo, INPUTS).length > 0, combo.chainrings.join());
  }
});

test("sorts without losing results", () => {
  for (const order of Object.keys(ORDERS) as Order[]) {
    assert.equal(sortCombos(combos, order).length, combos.length);
  }
  const [first] = sortCombos(combos, "gears");
  assert.equal(first.ratioCount, Math.max(...combos.map((c) => c.ratioCount)));
  const [cheap] = sortCombos(combos, "parts");
  assert.ok(cheap.ratioCount > 1 && sprocketsOf(cheap).length <= 2);
});

test("rates the skid spots", () => {
  assert.equal(rateSkids(1).rating, "bad");
  assert.equal(rateSkids(17).rating, "good");
});
