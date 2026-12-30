import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { type Materials, createMaterials } from "../../src/bike/materials.ts";
import { HYDRAULIC_LEVER } from "../../src/bike/metal/hydraulic-lever.ts";
import { Bike } from "../../src/bike/bike.ts";
import { cockpitRules, usualCockpit } from "../../src/cockpit.ts";
import { computeGeometry } from "../../src/geometry.ts";
import { GROUPSETS, roadParts } from "../../src/groupsets.ts";
import { PRESETS, startState } from "../../src/presets.ts";
import { RoadDrive } from "../../src/sim/road/drive.ts";
import { canvases } from "../canvas.ts";

canvases();

const m = createMaterials();
const { create, outlet } = HYDRAULIC_LEVER;

for (const side of [1, -1]) {
  const lever = create(m, side);
  lever.updateMatrixWorld();
  /** Of the parts made of a material, else of all of them */
  const hits = (from: THREE.Vector3, to: THREE.Vector3) =>
    new THREE.Raycaster(from, to).intersectObject(lever, true);

  test(`the clamp of the hydraulic lever is around the bar, ${side}`, () => {
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * 2 * Math.PI;
      const out = new THREE.Vector3(0, Math.cos(a), Math.sin(a));
      for (const x of [-7, 7]) {
        const [hit] = hits(new THREE.Vector3(x, 0, 0), out);
        if (hit) assert.ok(hit.distance > 11.1, `${i} ${hit.distance}`);
      }
    }
    const box = new THREE.Box3().setFromObject(lever);
    // Its reservoir is on the side of the stem, its blade on the other one
    const [stem, end] = side > 0 ? [box.min, box.max] : [box.max, box.min];
    assert.ok(Math.abs(stem.x + side * 83.8) < 1, `${stem.x}`);
    assert.ok(Math.abs(end.x - side * 66.5) < 1, `${end.x}`);
  });

  test(`the hose goes in the nut of the hydraulic lever, ${side}`, () => {
    const end = new THREE.Vector3(-side * outlet.inwards, outlet.ahead, 0);
    const across = new THREE.Vector3(0, 0, 1);
    for (const dir of [across, across.clone().negate()]) {
      const [hit] = hits(end, dir);
      assert.ok(hit && Math.abs(hit.distance - 4.1) < 0.5, `${hit?.distance}`);
    }
  });
}

/** Of the cap of the reservoir, of which the lever with a cable has none */
function hasReservoir(o: THREE.Object3D, { brakeCap }: Materials): boolean {
  let widest = 0;
  o.traverse((mesh) => {
    if (!(mesh instanceof THREE.Mesh) || mesh.material !== brakeCap) return;
    widest = Math.max(widest, mesh.geometry.getAttribute("position").count);
  });
  return widest > 10000;
}

test("a flat bar has hydraulic levers, but with brakes on the rims", () => {
  const bikes = [undefined, ...PRESETS.filter((p) => p.style === "road")];
  for (const preset of bikes) {
    const model = preset?.model ?? ("custom" as const);
    if (!cockpitRules("road", model).kinds.includes("flat")) continue;
    const state = startState("road", preset);
    const { params, paint } = state.bikes.road;
    const geometry = computeGeometry(params);
    const [{ id, usual }] = GROUPSETS;
    const parts = roadParts({ groupset: id, ...usual });
    const drive = new RoadDrive();
    drive.configure(geometry, parts, 0, 5);
    const bike = new Bike() as any; // Its slots are private
    const spec = {
      style: "road",
      model,
      params,
      geometry,
      cockpit: usualCockpit("road", model, "flat"),
      chainring: state.chainring,
      slot: state.slot,
      sprocket: state.sprocket,
      parts,
      mechanism: drive.mechanism,
      paint,
    };
    bike
      .parts(spec)
      .find(({ name }: any) => name === "cockpit")
      .build();
    assert.equal(
      hasReservoir(bike.cockpit, bike.materials),
      model !== "pacer",
      model,
    );
  }
});
