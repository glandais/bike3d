import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { Bike } from "../../src/bike/bike.ts";
import { type Materials, createMaterials } from "../../src/bike/materials.ts";
import { CUSTOM_BAR, createHandlebar } from "../../src/bike/road/cockpit.ts";
import { HOODS, type HoodName } from "../../src/bike/road/hoods.ts";
import {
  cockpitRules,
  usualCockpit,
  type CockpitKind,
} from "../../src/cockpit.ts";
import { computeGeometry } from "../../src/geometry.ts";
import { GROUPSETS, roadParts } from "../../src/groupsets.ts";
import { PRESETS, startState } from "../../src/presets.ts";
import { RoadDrive } from "../../src/sim/road/drive.ts";
import { canvases } from "../canvas.ts";

canvases();

export const BIKES = [
  undefined,
  ...PRESETS.filter(({ style }) => style === "road"),
].map((preset) => ({
  name: preset?.name ?? "custom bike",
  model: preset?.model ?? ("custom" as const),
  state: startState("road", preset),
}));

/** Sizes of the plastic parts of each lever: the rubber follows the bar */
function sizesOf(o: THREE.Object3D, { hood, molded }: Materials): number[][] {
  const found: number[][] = [];
  o.traverse(({ children }) => {
    const meshes = children as THREE.Mesh[];
    if (!meshes.some(({ material }) => material === hood)) return;
    const plastic = meshes.filter(({ material }) => material === molded);
    found.push(
      plastic.flatMap(({ geometry }) => {
        geometry.computeBoundingBox();
        const { min, max } = geometry.boundingBox!;
        return max.clone().sub(min).toArray();
      }),
    );
  });
  return found;
}

export const m = createMaterials();
export const SHAPES = Object.entries(HOODS).map(([name, hood]) => ({
  name,
  sizes: sizesOf(createHandlebar(m, null, CUSTOM_BAR, hood), m),
}));

export const alike = (a: number[], b: number[]) =>
  a.length === b.length && a.every((size, i) => Math.abs(size - b[i]) < 0.3);

export const colorOf = ({ material }: THREE.Mesh) =>
  `#${(material as THREE.MeshStandardMaterial).color.getHexString()}`;

/** Names of the shapes of the levers of a bike */
const levers = (o: THREE.Object3D, materials: Materials) =>
  sizesOf(o, materials).map((lever) =>
    SHAPES.filter(({ sizes }) => alike(sizes[0], lever))
      .map(({ name }) => name)
      .join(),
  );

/** A road bike whose groupset changes, as on the page */
export function onBike(
  { model, state }: (typeof BIKES)[number],
  kind: CockpitKind,
) {
  const { params } = state.bikes.road;
  const geometry = computeGeometry(params);
  const drive = new RoadDrive();
  const bike = new Bike() as any; // Its slots are private
  return (groupset: string) => {
    const { usual } = GROUPSETS.find(({ id }) => id === groupset)!;
    const parts = roadParts({ groupset, ...usual });
    drive.configure(geometry, parts, 0, 5);
    const spec = {
      style: "road",
      model,
      params,
      geometry,
      cockpit: usualCockpit("road", model, kind),
      chainring: state.chainring,
      slot: state.slot,
      sprocket: state.sprocket,
      parts,
      mechanism: drive.mechanism,
      paint: state.bikes.road.paint,
    };
    const build = (wanted: string) =>
      bike
        .parts(spec)
        .find(({ name }: any) => name === wanted)
        .build();
    build("cockpit");
    return {
      cables: (): THREE.Object3D => {
        build("cables");
        return bike.cables;
      },
      materials: bike.materials as Materials,
      shapes: levers(bike.cockpit, bike.materials),
      content: bike.cockpit.children[0] as THREE.Object3D,
    };
  };
}

/** Shifters of a flat bar: their kind, and the gears written on them */
export function shifters(groupset: string) {
  const { usual, control, style } = GROUPSETS.find(
    ({ id }) => id === groupset,
  )!;
  const { chainrings, cassette } = roadParts({ groupset, ...usual });
  const sides = chainrings.length > 1 ? [-1, 1] : [1];
  if (control !== "cable")
    return { kind: style === "sram" ? "pod" : "switch", sides, gears: "" };
  const gears = [chainrings.length, cassette.length].join();
  return { kind: "trigger", sides, gears };
}
export const keyOf = (groupset: string) => JSON.stringify(shifters(groupset));

/** Written out: a new groupset has to be thought about */
export const LEVERS: Record<string, HoodName> = {
  "shimano-105": "di2",
  "shimano-ultegra": "di2",
  "shimano-dura-ace": "di2",
  "shimano-tiagra": "sti",
  "shimano-claris": "sti",
  "shimano-7800": "sti",
  "shimano-grx-2": "sti",
  "shimano-grx-1": "sti",
  "sram-rival": "sram",
  "sram-force": "sram",
  "sram-red": "sram",
  "sram-xplr": "sram",
  "campagnolo-12": "custom",
  "campagnolo-13": "custom",
  "campagnolo-ekar": "custom",
};

/** One of each kind of levers and of shifters, and twice the first one */
const KINDS = [
  "shimano-105",
  "shimano-ultegra",
  "shimano-tiagra",
  "shimano-grx-1",
  "sram-force",
  "sram-xplr",
  "campagnolo-12",
];

/** With all the groupsets on the custom bike, one of each kind on the others */
export function testLevers(bike: (typeof BIKES)[number]): void {
  test(`the levers of the ${bike.name} are those of its groupset`, () => {
    for (const kind of cockpitRules("road", bike.model).kinds) {
      const choose = onBike(bike, kind);
      let before: { id: string; content: THREE.Object3D } | undefined;
      // Each one after another one, then back to the first one
      const ids = GROUPSETS.map(({ id }) => id).filter(
        (id) => bike === BIKES[0] || KINDS.includes(id),
      );
      for (const id of [...ids, ids[0]]) {
        const { shapes, content } = choose(id);
        const name = `${kind} ${id}`;
        assert.deepEqual(
          shapes,
          kind === "flat" ? [] : [LEVERS[id], LEVERS[id]],
          name,
        );
        // Built again only when its levers or its shifters are other ones
        const same =
          before &&
          (kind === "flat"
            ? keyOf(before.id) === keyOf(id)
            : LEVERS[before.id] === LEVERS[id]);
        if (before) assert.equal(content === before.content, same, name);
        before = { id, content };
      }
    }
  });
}
