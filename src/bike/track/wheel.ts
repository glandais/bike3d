import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { RIM_RADIUS } from "../../geometry.ts";
import { arcDecal } from "../decals.ts";
import type { Materials } from "../materials.ts";
import { v3 } from "../shapes.ts";
import { addMesh, circle, lathe, line, plate, sweep } from "../tubes.ts";

const FLANGE_Z = 33;
const FLANGE_HOLES = 42;
const SPOKES = 32;

/** Outer half of the rim section, [radius, half width], towards the hub */
const RIM_PROFILE: [number, number][] = [
  [313, 9.3],
  [301, 10.2],
  [294, 9.6],
  [287, 7.6],
  [282, 4.6],
  [279.5, 0],
];

function rimDepth(r: number): number {
  for (let i = 1; i < RIM_PROFILE.length; i++) {
    const [r0, z0] = RIM_PROFILE[i - 1];
    const [r1, z1] = RIM_PROFILE[i];
    if (r >= r1) return z0 + ((z1 - z0) * (r - r0)) / (r1 - r0);
  }
  return 0;
}

interface Tyre {
  /** Of the section */
  radius: number;
  /** From the hub to the centre of the section */
  centre: number;
}

const tyreDepth = (tyre: Tyre) => (r: number) =>
  Math.sqrt(Math.max(0, tyre.radius ** 2 - (r - tyre.centre) ** 2));

function tyreSection(
  { radius, centre }: Tyre,
  from: number,
  to: number,
): THREE.BufferGeometry {
  const profile: [number, number][] = [];
  for (let i = 0; i <= 16; i++) {
    const a = from + ((to - from) * i) / 16;
    profile.push([centre + radius * Math.cos(a), radius * Math.sin(a)]);
  }
  return lathe(profile, 180);
}

function addSpokes(wheel: THREE.Group, materials: Materials): void {
  const spokes: THREE.BufferGeometry[] = [];
  const nipples: THREE.BufferGeometry[] = [];
  const polar = (r: number, a: number, z: number) =>
    v3(r * Math.cos(a), r * Math.sin(a), z);
  // 32 spokes, crossed 3 times
  for (let i = 0; i < SPOKES; i++) {
    const side = i % 2 === 0 ? 1 : -1;
    const direction = i % 4 < 2 ? 1 : -1;
    const hole = (i * 2 * Math.PI) / SPOKES;
    const end = hole + direction * ((67.5 * Math.PI) / 180);
    const a = polar(FLANGE_HOLES, hole, side * (FLANGE_Z + direction * 2));
    const b = polar(281, end, side * 1.5);
    const neck = b.clone().lerp(a, 0.045);
    spokes.push(sweep(line(a, neck), 0.95, { sides: 8 }));
    nipples.push(sweep(line(neck, b), 1.9, { sides: 8 }));
    spokes.push(new THREE.SphereGeometry(2, 8, 6).translate(a.x, a.y, a.z));
  }
  for (const s of spokes) s.deleteAttribute("uv");
  addMesh(wheel, mergeGeometries(spokes), materials.chrome);
  addMesh(wheel, mergeGeometries(nipples), materials.brass);
}

function addHub(wheel: THREE.Group, materials: Materials): void {
  addMesh(
    wheel,
    lathe([
      [19, -FLANGE_Z],
      [15, -24],
      [13.5, -10],
      [13.5, 10],
      [15, 24],
      [19, FLANGE_Z],
    ]),
    materials.polished,
  );
  for (const side of [1, -1]) {
    const flange = new THREE.Shape().absarc(0, 0, 46, 0, 2 * Math.PI, false);
    flange.holes.push(circle(0, 0, 12));
    for (let i = 0; i < 8; i++) {
      const a = ((i + 0.5) * Math.PI) / 4;
      flange.holes.push(circle(28 * Math.cos(a), 28 * Math.sin(a), 7.5));
    }
    const z = side * FLANGE_Z;
    addMesh(wheel, plate(flange, z - 1.5, z + 1.5, 0.5), materials.polished);
  }
}

function addValve(wheel: THREE.Group, materials: Materials): void {
  const a = Math.PI / SPOKES;
  const at = (r: number) => v3(r * Math.cos(a), r * Math.sin(a));
  addMesh(wheel, sweep(line(at(282), at(252)), 3), materials.brass);
  addMesh(
    wheel,
    sweep(line(at(279), at(276)), 5, { sides: 6 }),
    materials.brass,
  );
  addMesh(wheel, sweep(line(at(252), at(244)), 2), materials.steel);
}

function addTexts(wheel: THREE.Group, tyreSize: Tyre): void {
  const depth = tyreDepth(tyreSize);
  for (const side of [1, -1] as const) {
    const tyre = { height: 9, color: "#2a1a0c", font: "bold $px serif" };
    const rim = { height: 13, color: "#111", font: "bold $px serif" };
    wheel.add(
      arcDecal("N-Peloton", 0, tyreSize.centre, side, depth, tyre),
      arcDecal(
        "My drinking team has a cycling problem",
        Math.PI,
        tyreSize.centre,
        side,
        depth,
        tyre,
      ),
      arcDecal("Fonderies", -Math.PI / 2, 292, side, rimDepth, rim),
      arcDecal("Mercredi 20h30", Math.PI / 2, 292, side, rimDepth, rim),
    );
  }
}

/** Wheel centred on the origin, the same in front and at the rear */
export function createTrackWheel(
  materials: Materials,
  tireWidth: number,
): THREE.Group {
  const tyre = { radius: tireWidth / 2, centre: RIM_RADIUS + tireWidth / 2 };
  const wheel = new THREE.Group();
  addMesh(wheel, tyreSection(tyre, -1, 1), materials.rubber);
  addMesh(wheel, tyreSection(tyre, 1, 2.7), materials.skinwall);
  addMesh(wheel, tyreSection(tyre, -2.7, -1), materials.skinwall);

  const half = RIM_PROFILE.map(([r, z]): [number, number] => [r, z]);
  const other = half.map(([r, z]): [number, number] => [r, -z]);
  // Listed so that the outside of the section faces the outside
  addMesh(
    wheel,
    lathe([...half.slice(0, -1), ...other.reverse()], 180),
    materials.polished,
  );
  addSpokes(wheel, materials);
  addHub(wheel, materials);
  addValve(wheel, materials);
  addTexts(wheel, tyre);
  return wheel;
}
