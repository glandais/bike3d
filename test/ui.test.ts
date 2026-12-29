import assert from "node:assert/strict";
import { test } from "node:test";
import { PRESETS } from "../src/presets.ts";
import { contrastWithWhite, readableAccent } from "../src/ui/color.ts";
import { History } from "../src/ui/history.ts";
import { parseNumber } from "../src/ui/number.ts";

test("reads the numbers as they are written in both languages", () => {
  assert.equal(parseNumber("406,25 mm"), 406.25);
  assert.equal(parseNumber("406.25 mm"), 406.25);
  assert.equal(parseNumber("51 dents"), 51);
  assert.equal(parseNumber("-80 rpm"), -80);
  assert.equal(parseNumber("−80 tr/min"), -80);
  assert.equal(parseNumber("0 %"), 0);
  assert.equal(parseNumber(",5"), 0.5);
  assert.equal(parseNumber("mm"), null);
  assert.equal(parseNumber(""), null);
});

test("a white text can be read on the accent of any bike", () => {
  const paints = PRESETS.flatMap(({ paint }) => paint ?? []);
  for (const paint of [...paints, "#ffffff", "#ffff00", "#000000"]) {
    assert.ok(contrastWithWhite(readableAccent(paint)) >= 4.5, paint);
  }
  assert.equal(readableAccent("#0b5563"), "#0b5563");
});

const createHistory = () => new History({ v: 0, gear: 0 }, (s) => String(s.v));

test("goes back and forth in the changes", () => {
  const history = createHistory();
  assert.equal(history.undo(), null);
  history.record({ v: 1, gear: 0 }, null, 0);
  history.record({ v: 2, gear: 0 }, null, 1);
  assert.equal(history.undo()?.v, 1);
  assert.equal(history.undo()?.v, 0);
  assert.equal(history.canUndo, false);
  assert.equal(history.redo()?.v, 1);
  // Another change drops what was undone
  history.record({ v: 5, gear: 0 }, null, 2);
  assert.equal(history.canRedo, false);
  assert.equal(history.undo()?.v, 1);
});

test("ignores what is not a change, and merges the fast ones of a control", () => {
  const history = createHistory();
  history.record({ v: 0, gear: 3 }, null, 0);
  assert.equal(history.canUndo, false);
  const control = {};
  for (let i = 1; i <= 5; i++) {
    history.record({ v: i, gear: 0 }, control, i * 100);
  }
  history.record({ v: 6, gear: 0 }, control, 5000);
  assert.equal(history.undo()?.v, 5);
  assert.equal(history.undo()?.v, 0);
});

test("the states of the history do not follow the current one", () => {
  const history = createHistory();
  const state = { v: 1, gear: 0 };
  history.record(state, null, 0);
  state.v = 2;
  history.record(state, null, 1);
  assert.equal(history.undo()?.v, 1);
});

test("a control which is quickly back where it was leaves nothing to undo", () => {
  const history = createHistory();
  const control = {};
  assert.equal(history.record({ v: 1, gear: 0 }, control, 0), true);
  assert.equal(history.record({ v: 0, gear: 0 }, control, 100), true);
  assert.equal(history.canUndo, false);
  assert.equal(history.canRedo, false);
  assert.equal(history.record({ v: 0, gear: 0 }, null, 200), false);
  history.record({ v: 2, gear: 0 }, control, 300);
  assert.equal(history.undo()?.v, 0);
});
