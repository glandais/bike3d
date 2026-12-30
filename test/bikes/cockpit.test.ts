import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { barFit } from "../../src/bike/bar-fit.ts";
import { Bike } from "../../src/bike/bike.ts";
import {
  CUSTOM_BAR,
  createHandlebar,
  fitBar,
} from "../../src/bike/road/cockpit.ts";
import {
  changeKind,
  cockpitLimits,
  cockpitRules,
  usualCockpit,
} from "../../src/cockpit.ts";
import { BIKES, SIZES, testCockpits } from "./cockpit-helpers.ts";

test("the cockpit of each bike can be chosen with its sliders", () => {
  for (const { name, style, model } of BIKES) {
    const { kinds, usual } = cockpitRules(style, model);
    assert.ok(kinds.includes(usual.kind), name);
    for (const kind of kinds) {
      const cockpit = usualCockpit(style, model, kind);
      const limits = cockpitLimits(style, model, cockpit);
      for (const key of SIZES) {
        const [min, max, step] = limits[key];
        const steps = (cockpit[key] - min) / step;
        assert.ok(cockpit[key] >= min && cockpit[key] <= max, name + key);
        assert.ok(Math.abs(steps - Math.round(steps)) < 1e-6, name + key);
      }
    }
  }
});

test("another kind of bar keeps the place of the stem", () => {
  const before = {
    ...usualCockpit("road", "custom"),
    spacers: 25,
    stemLength: 90,
  };
  for (const kind of ["flat", "integrated"] as const) {
    const after = changeKind("road", "custom", before, kind);
    assert.equal(after.spacers, 25);
    assert.equal(after.stemLength, 90);
    const back = changeKind("road", "custom", after, "drop");
    assert.deepEqual(back, before);
  }
});

test("a bar takes the asked width, reach and flare", () => {
  const points: [number, number, number][] = [
    [0, 0, 0],
    [0, 0, 150],
    [30, 0, 190],
    [70, -30, 200],
    [0, -120, 210],
  ];
  const usual = { barWidth: 400, barReach: 70, barFlare: 0 };
  assert.deepEqual(points.map(barFit(points, usual, usual)), points);
  const wanted = { barWidth: 440, barReach: 90, barFlare: 20 };
  const fitted = points.map(barFit(points, usual, wanted));
  assert.deepEqual(fitted[0], [0, 0, 0]);
  assert.deepEqual(fitted[3].map(Math.round), [90, -30, 220]);
  const [end, bend] = [fitted[4], fitted[3]];
  const flare = Math.atan2(end[2] - bend[2] - 10, bend[1] - end[1]);
  assert.ok(Math.abs((flare * 180) / Math.PI - 20) < 0.1);
});

test("the end plugs are on the tape, whatever the size of the bar", () => {
  const { materials } = new Bike() as any; // Private
  const usual = usualCockpit("road", "custom");
  const limits = cockpitLimits("road", "custom", usual);
  for (const end of [0, 1]) {
    const wanted = { ...usual };
    for (const key of ["barWidth", "barReach", "barFlare"] as const)
      wanted[key] = limits[key][end];
    const bar = createHandlebar(
      materials,
      null,
      fitBar(CUSTOM_BAR, usual, wanted),
    );
    bar.updateMatrixWorld(true);
    const boxes = (material: THREE.Material) =>
      bar.children
        .filter((o) => (o as THREE.Mesh).material === material)
        .map((o) => new THREE.Box3().setFromObject(o, true));
    const tapes = boxes(materials.tape);
    assert.equal(tapes.length, 2);
    for (const tape of tapes) {
      const plug = boxes(materials.black)
        .filter((box) => box.min.z * tape.min.z > 0)
        .reduce((a, b) => (b.min.x < a.min.x ? b : a));
      assert.ok(plug.min.x < tape.min.x, "outside");
      assert.ok(plug.max.x > tape.min.x + 0.5, "no gap");
      const tall = (box: THREE.Box3) => box.max.y - box.min.y;
      assert.ok(tall(plug) > 29 && tall(plug) < 33, "as wide as the tape");
    }
  }
});

testCockpits(({ style }) => style === "track");
