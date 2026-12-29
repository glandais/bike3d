import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { barFit } from "../src/bike/bar-fit.ts";
import { Bike } from "../src/bike/bike.ts";
import {
  CUSTOM_BAR,
  createHandlebar,
  fitBar,
} from "../src/bike/road/cockpit.ts";
import {
  changeKind,
  cockpitLimits,
  cockpitRules,
  usualCockpit,
  type Cockpit,
  type CockpitSize,
} from "../src/cockpit.ts";
import { computeGeometry, DEFAULT_PARAMS } from "../src/geometry.ts";
import { roadParts } from "../src/groupsets.ts";
import { PRESETS, startState } from "../src/presets.ts";
import { RoadDrive } from "../src/sim/road/drive.ts";
import { canvases } from "./canvas.ts";

canvases();

const BIKES = [undefined, ...PRESETS].flatMap((preset) =>
  (preset ? [preset.style] : (["track", "road"] as const)).map((style) => ({
    name: preset?.name ?? `custom ${style}`,
    style,
    model: preset?.model ?? ("custom" as const),
    state: startState(style, preset),
  })),
);
const SIZES = Object.keys(
  cockpitLimits("road", "custom", { kind: "drop" }),
) as CockpitSize[];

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

/** All that the cockpit changes, built as on the page */
function build(
  { style, model, state }: (typeof BIKES)[number],
  cockpit: Cockpit,
): THREE.Box3 {
  const { params } = state.bikes[style];
  const geometry = computeGeometry(params ?? DEFAULT_PARAMS[style]);
  const parts = roadParts(state.road);
  const drive = new RoadDrive();
  drive.configure(geometry, parts, 1, 5);
  const bike = new Bike() as any; // Its slots are private
  const spec = {
    style,
    model,
    params,
    geometry,
    cockpit,
    chainring: state.chainring,
    slot: state.slot,
    sprocket: state.sprocket,
    parts,
    mechanism: drive.mechanism,
    paint: state.bikes[style].paint,
  };
  for (const part of bike.parts(spec)) {
    if (part.name === "cockpit" || part.name === "cables") part.build();
  }
  const box = new THREE.Box3();
  for (const slot of [bike.cockpit, bike.cables]) {
    slot.updateMatrixWorld(true);
    slot.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const { array } = mesh.geometry.attributes.position;
      assert.ok(array.length > 0 && array.every(Number.isFinite));
      mesh.geometry.computeBoundingBox();
      const size = mesh.geometry.boundingBox!.clone();
      box.union(size.applyMatrix4(mesh.matrixWorld));
    });
  }
  return box;
}

for (const bike of BIKES) {
  const { name, style, model } = bike;
  test(`every cockpit of the ${name} is built`, () => {
    for (const kind of cockpitRules(style, model).kinds) {
      const cockpit = usualCockpit(style, model, kind);
      const limits = cockpitLimits(style, model, cockpit);
      const usual = build(bike, cockpit);
      const width = (box: THREE.Box3) => box.max.z - box.min.z;
      assert.ok(Math.abs(width(usual) - cockpit.barWidth) < 95, kind);
      for (const end of [0, 1]) {
        const extreme = { ...cockpit };
        for (const key of SIZES) extreme[key] = limits[key][end];
        const box = build(bike, extreme);
        const change = width(box) - width(usual);
        assert.ok(end ? change > 0 : change < 0, `${kind}: ${change}`);
      }
      // Higher with spacers
      const { spacers } = cockpitRules(style, model);
      if (!spacers) continue;
      const up = (spacers: number) =>
        build(bike, { ...cockpit, spacers }).max.y;
      assert.ok(up(spacers) - up(0) > 0.9 * spacers, kind);
    }
  });
}
