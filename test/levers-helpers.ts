import * as THREE from "three";
import { Bike } from "../src/bike/bike.ts";
import { type Materials, createMaterials } from "../src/bike/materials.ts";
import { CUSTOM_BAR, createHandlebar } from "../src/bike/road/cockpit.ts";
import { HOODS } from "../src/bike/road/hoods.ts";
import { usualCockpit, type CockpitKind } from "../src/cockpit.ts";
import { computeGeometry } from "../src/geometry.ts";
import { GROUPSETS, roadParts } from "../src/groupsets.ts";
import { PRESETS, startState } from "../src/presets.ts";
import { RoadDrive } from "../src/sim/road/drive.ts";
import { canvases } from "./canvas.ts";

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
