import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { Bike } from "../src/bike/bike.ts";
import { type Materials, createMaterials } from "../src/bike/materials.ts";
import { CUSTOM_BAR, createHandlebar } from "../src/bike/road/cockpit.ts";
import { HOODS, type HoodName } from "../src/bike/road/hoods.ts";
import {
  cockpitRules,
  usualCockpit,
  type CockpitKind,
} from "../src/cockpit.ts";
import { computeGeometry } from "../src/geometry.ts";
import { GROUPSETS, roadParts } from "../src/groupsets.ts";
import { PRESETS, startState } from "../src/presets.ts";
import { RoadDrive } from "../src/sim/road/drive.ts";
import { canvases } from "./canvas.ts";

canvases();

/** Written out: a new groupset has to be thought about */
const LEVERS: Record<string, HoodName> = {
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

const BIKES = [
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

const m = createMaterials();
const SHAPES = Object.entries(HOODS).map(([name, hood]) => ({
  name,
  sizes: sizesOf(createHandlebar(m, null, CUSTOM_BAR, hood), m),
}));

const alike = (a: number[], b: number[]) =>
  a.length === b.length && a.every((size, i) => Math.abs(size - b[i]) < 0.3);

const colorOf = ({ material }: THREE.Mesh) =>
  `#${(material as THREE.MeshStandardMaterial).color.getHexString()}`;

/** Names of the shapes of the levers of a bike */
const levers = (o: THREE.Object3D, materials: Materials) =>
  sizesOf(o, materials).map((lever) =>
    SHAPES.filter(({ sizes }) => alike(sizes[0], lever))
      .map(({ name }) => name)
      .join(),
  );

/** A road bike whose groupset changes, as on the page */
function onBike({ model, state }: (typeof BIKES)[number], kind: CockpitKind) {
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
    bike
      .parts(spec)
      .find(({ name }: any) => name === "cockpit")
      .build();
    return {
      shapes: levers(bike.cockpit, bike.materials),
      content: bike.cockpit.children[0] as THREE.Object3D,
    };
  };
}

test("the four shapes of levers are different", () => {
  for (const { name, sizes } of SHAPES) {
    const same = SHAPES.filter((s) => alike(s.sizes[0], sizes[0]));
    assert.deepEqual([sizes.length, same.map((s) => s.name)], [2, [name]]);
  }
});

test("each groupset has its levers", () => {
  assert.deepEqual(
    GROUPSETS.map(({ id }) => id).sort(),
    Object.keys(LEVERS).sort(),
  );
});

/** Shifters of a flat bar: their kind, and the gears written on them */
function shifters(groupset: string) {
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
const keyOf = (groupset: string) => JSON.stringify(shifters(groupset));

/** Material which only one kind has */
const KINDS = { trigger: "shifter", switch: "switchShell", pod: "pod" } as const;

test("a flat bar has a shifter for each derailleur, of the right kind", () => {
  const choose = onBike(BIKES[0], "flat");
  for (const { id } of GROUPSETS) {
    const { content } = choose(id);
    const { kind, sides } = shifters(id);
    for (const [name, material] of Object.entries(KINDS)) {
      const color = `#${m[material].color.getHexString()}`;
      const found = new Set<number>();
      content.traverse((o) => {
        if (!(o instanceof THREE.Mesh) || colorOf(o) !== color) return;
        o.updateWorldMatrix(true, false);
        const position = o.geometry.getAttribute("position");
        const p = new THREE.Vector3();
        for (let i = 0; i < position.count; i += 50) {
          p.fromBufferAttribute(position, i).applyMatrix4(o.matrixWorld);
          found.add(Math.sign(p.z));
        }
      });
      const right = name === kind ? sides : [];
      assert.deepEqual([...found].sort(), right, `${id} ${name}`);
    }
  }
});

for (const bike of BIKES) {
  test(`the levers of the ${bike.name} are those of its groupset`, () => {
    for (const kind of cockpitRules("road", bike.model).kinds) {
      const choose = onBike(bike, kind);
      let before: { id: string; content: THREE.Object3D } | undefined;
      // Each one after another one, then back to the first one
      const [first] = GROUPSETS;
      for (const { id } of [...GROUPSETS, first]) {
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
