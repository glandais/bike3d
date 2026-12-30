import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { Bike } from "../../src/bike/bike.ts";
import {
  cockpitLimits,
  cockpitRules,
  usualCockpit,
  type Cockpit,
  type CockpitSize,
} from "../../src/cockpit.ts";
import { computeGeometry, DEFAULT_PARAMS } from "../../src/geometry.ts";
import { roadParts } from "../../src/groupsets.ts";
import { PRESETS, startState } from "../../src/presets.ts";
import { RoadDrive } from "../../src/sim/road/drive.ts";
import { canvases } from "../canvas.ts";

canvases();

export const BIKES = [undefined, ...PRESETS].flatMap((preset) =>
  (preset ? [preset.style] : (["track", "road"] as const)).map((style) => ({
    name: preset?.name ?? `custom ${style}`,
    style,
    model: preset?.model ?? ("custom" as const),
    state: startState(style, preset),
  })),
);
export const SIZES = Object.keys(
  cockpitLimits("road", "custom", { kind: "drop" }),
) as CockpitSize[];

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
      // Not finite as soon as one of them is not: millions of numbers
      let sum = 0;
      for (let i = 0; i < array.length; i++) sum += Math.abs(array[i]);
      assert.ok(array.length > 0 && Number.isFinite(sum));
      mesh.geometry.computeBoundingBox();
      const size = mesh.geometry.boundingBox!.clone();
      box.union(size.applyMatrix4(mesh.matrixWorld));
    });
  }
  return box;
}

/** In several files, which run at the same time */
export function testCockpits(
  of: (bike: (typeof BIKES)[number]) => boolean,
): void {
  for (const bike of BIKES) {
    const { name, style, model } = bike;
    if (!of(bike)) continue;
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
}
