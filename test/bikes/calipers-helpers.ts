import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { Bike, skinRequest } from "../../src/bike/bike.ts";
import { createMaterials } from "../../src/bike/materials.ts";
import { CALIPERS, type CaliperName } from "../../src/bike/road/calipers.ts";
import { skinsOf } from "../../src/bike/skins.ts";
import { usualCockpit } from "../../src/cockpit.ts";
import { computeGeometry } from "../../src/geometry.ts";
import { GROUPSETS, roadParts } from "../../src/groupsets.ts";
import { PRESETS, startState } from "../../src/presets.ts";
import type { RoadParts } from "../../src/sim/road/parts.ts";
import { RoadDrive } from "../../src/sim/road/drive.ts";
import type { BikeModel } from "../../src/state.ts";
import { canvases } from "../canvas.ts";

canvases();

/** Written out: a new style has to be thought about */
export const SHAPES: Record<RoadParts["style"], CaliperName> = {
  shimano: "shimano",
  sram: "sram",
  classic: "usual",
  campagnolo: "usual",
};

/** The disc brakes of a real bike, or none when they are on its rims */
const BIKES = [
  undefined,
  ...PRESETS.filter(({ style }) => style === "road"),
].map((preset) => ({
  name: preset?.name ?? "custom bike",
  model: preset?.model ?? ("custom" as const),
  discs: preset?.model !== "pacer",
  state: startState("road", preset),
}));

/** Vertices and size of each piece */
const pieces = (o: THREE.Object3D) => {
  const found: string[] = [];
  o.traverse((child) => {
    const { geometry } = child as THREE.Mesh;
    if (!geometry) return;
    geometry.computeBoundingBox();
    const size = geometry.boundingBox!.getSize(new THREE.Vector3());
    const { count } = geometry.attributes.position;
    found.push([count, ...size.toArray().map((v) => v.toFixed(2))].join());
  });
  return found.join(" ");
};

const m = createMaterials();
export const KNOWN = Object.entries(CALIPERS).flatMap(([name, { build }]) =>
  [false, true].map((front) => ({
    name: `${name} ${front ? "front" : "rear"}`,
    look: pieces(build(m, front)),
  })),
);

/** Names of the calipers found in a frame and its fork */
function calipers(frame: THREE.Object3D): string[] {
  const found: string[] = [];
  frame.traverse((o) => {
    if ((o as THREE.Mesh).isMesh || o.children.length < 5) return;
    const look = pieces(o);
    for (const known of KNOWN) if (known.look === look) found.push(known.name);
  });
  return found.sort();
}

/** In two files, which run at the same time */
export function testCalipers(of: (model: BikeModel) => boolean): void {
  for (const { name, model, discs, state } of BIKES) {
    if (!of(model)) continue;
    test(`the calipers of the ${name} follow its groupset`, () => {
      const { params } = state.bikes.road;
      const geometry = computeGeometry(params);
      const drive = new RoadDrive();
      const bike = new Bike() as any; // Its slots are private
      let skins: ReturnType<typeof skinsOf> | undefined;
      let before: { shape: CaliperName; content: THREE.Object3D } | undefined;
      // One of each style, twice the first shape, then back to it
      for (const id of [
        "shimano-105",
        "shimano-ultegra",
        "sram-force",
        "campagnolo-12",
        "shimano-7800",
        "sram-xplr",
        "shimano-105",
      ]) {
        const groupset = GROUPSETS.find((other) => other.id === id)!;
        const parts = roadParts({ groupset: id, ...groupset.usual });
        drive.configure(geometry, parts, 0, 5);
        const spec: any = {
          style: "road",
          model,
          params,
          geometry,
          cockpit: usualCockpit("road", model),
          chainring: state.chainring,
          slot: state.slot,
          sprocket: state.sprocket,
          parts,
          mechanism: drive.mechanism,
          paint: state.bikes.road.paint,
        };
        if (!skins) {
          skins = skinsOf(skinRequest(spec)!);
          // The whole bike once, as on the page: every part of it can be built
          const { saddleHeight } = state.bikes.road;
          bike.update({ ...spec, skins, saddleHeight });
        }
        bike
          .parts({ ...spec, skins })
          .find((slot: any) => slot.name === "frame")
          .build();
        const shape = SHAPES[parts.style];
        const content = bike.frame.children[0] as THREE.Object3D;
        assert.deepEqual(
          calipers(bike.frame),
          discs ? [`${shape} front`, `${shape} rear`] : [],
          id,
        );
        // Built again only when its calipers are other ones
        if (before) {
          const same = !discs || before.shape === shape;
          assert.equal(content === before.content, same, id);
        }
        before = { shape, content };
      }
    });
  }
}
