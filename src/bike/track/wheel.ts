import * as THREE from "three";
import { RIM_RADIUS } from "../../geometry.ts";
import { arcDecal } from "../decals.ts";
import type { Materials } from "../materials.ts";
import type { BrakeRim } from "../metal/calipers.ts";
import { MotionBlur, type Rod } from "../motion.ts";
import { v3 } from "../shapes.ts";
import {
  addMesh,
  aligned,
  arcSlot,
  roundPath,
  lathe,
  line,
  mergeMeshes,
  stamped,
  sweep,
} from "../tubes.ts";

const FLANGE_Z = 33;
/** Half thickness, and outer radius */
const FLANGE_HALF = 1.6;
const FLANGE_RADIUS = 37.6;
const SPOKE_RADIUS = 0.95;
/** Radius of the circle of the spoke holes, on the high flanges */
const FLANGE_HOLES = 34;
const SPOKES = 32;
/** Around the rim and the tyre */
const SEGMENTS = 112;
/** Inner face of the rim, where the spokes end */
const RIM_INSIDE = 297;

/** Top of the hooks which hold the tyre, and half width between them */
const HOOK_TOP = 316;
const HOOK_INSIDE = 8.2;

/** Half of the rim section, [radius, half width], from the tyre to the hub */
const RIM_PROFILE: [number, number][] = [
  [HOOK_TOP - 5, HOOK_INSIDE],
  [HOOK_TOP - 0.4, HOOK_INSIDE],
  [HOOK_TOP, HOOK_INSIDE + 0.5],
  [HOOK_TOP, 9.4],
  [HOOK_TOP - 0.7, 10],
  [HOOK_TOP - 3, 10],
  [HOOK_TOP - 4, 9.6],
  [301.5, 9.8],
  [299.2, 8.8],
  [297.8, 6.6],
  [RIM_INSIDE, 3.5],
  [RIM_INSIDE, 0],
];

function rimDepth(r: number): number {
  for (let i = 1; i < RIM_PROFILE.length; i++) {
    const [r0, z0] = RIM_PROFILE[i - 1];
    const [r1, z1] = RIM_PROFILE[i];
    if (r >= r1) return z0 + ((z1 - z0) * (r - r0)) / (r1 - r0);
  }
  return 0;
}

export const TRACK_BRAKE_RIM: BrakeRim = { top: HOOK_TOP, half: rimDepth };

interface Tyre {
  /** Of the section */
  radius: number;
  /** From the hub to the centre of the section */
  centre: number;
}

const tyreDepth = (tyre: Tyre) => (r: number) =>
  Math.sqrt(Math.max(0, tyre.radius ** 2 - (r - tyre.centre) ** 2));

/** Part of the tyre between two angles, 0 is the top of the tread */
function tyreSection(
  { radius, centre }: Tyre,
  from: number,
  to: number,
  steps: number,
  relief: (step: number) => number = () => 0,
): THREE.BufferGeometry {
  const profile: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const a = from + ((to - from) * i) / steps;
    const r = radius + relief(i);
    profile.push([centre + r * Math.cos(a), r * Math.sin(a)]);
  }
  return lathe(profile, SEGMENTS);
}

function addTyre(
  wheel: THREE.Group,
  tyre: Tyre,
  { rubber, skinwall }: Materials,
): void {
  // Thin grooves along the wheel; its ribs are what stands on the floor
  const steps = 15;
  const tread = tyreSection(tyre, -1.05, 1.05, steps, (i) => {
    if (i === 0 || i === steps) return -0.1;
    return i % 3 === 0 ? -0.35 : 0;
  });
  addMesh(wheel, tread, rubber);
  // The sidewalls rest on the hooks of the rim, and go down between them
  const rest = HOOK_TOP + 0.1;
  const end = Math.acos((rest - tyre.centre) / tyre.radius);
  addMesh(wheel, tyreSection(tyre, 1, end, 7), skinwall);
  addMesh(wheel, tyreSection(tyre, -end, -1, 7), skinwall);
  const width = tyre.radius * Math.sin(end);
  const bead: [number, number][] = [
    [rest, width],
    [rest, HOOK_INSIDE - 0.1],
    [HOOK_TOP - 5, HOOK_INSIDE - 0.1],
  ];
  const mirrored = bead.map(([r, z]): [number, number] => [r, -z]);
  addMesh(wheel, lathe(bead, SEGMENTS), skinwall);
  addMesh(wheel, lathe(mirrored.reverse(), SEGMENTS), skinwall);
}

/** Spokes crossed 3 times, on the other side of the last one they cross */
function addSpokes(
  wheel: THREE.Group,
  { chrome, brass, steel }: Materials,
): Rod[] {
  const rods: Rod[] = [];
  const polar = (r: number, a: number, z: number) =>
    v3(r * Math.cos(a), r * Math.sin(a), z);
  const deg = Math.PI / 180;
  // From the hub, where the last crossing is
  const start = polar(FLANGE_HOLES, 0, 0);
  const span = polar(RIM_INSIDE, 67.5 * deg, 0).sub(start);
  const cross = (v: THREE.Vector3) =>
    v.x * Math.sin(56.25 * deg) - v.y * Math.cos(56.25 * deg);
  const crossing = -cross(start) / cross(span);

  // Along the spoke, from its hole to the edge of the flange
  const heading = span.clone().normalize();
  const along = start.dot(heading);
  const edge =
    Math.sqrt(
      (FLANGE_RADIUS + SPOKE_RADIUS) ** 2 - FLANGE_HOLES ** 2 + along ** 2,
    ) - along;
  /** Between the middle of the flange and a spoke lying on it */
  const lying = FLANGE_HALF + SPOKE_RADIUS + 0.1;

  for (let i = 0; i < SPOKES; i++) {
    const side = i % 2 === 0 ? 1 : -1;
    const direction = i % 4 < 2 ? 1 : -1;
    const hole = (i * 2 * Math.PI) / SPOKES;
    const end = hole + direction * 67.5 * deg;
    // The elbow is outside of the flange, or inside
    const a = polar(FLANGE_HOLES, hole, side * FLANGE_Z);
    const b = polar(RIM_INSIDE, end, side * 1.5);
    const middle = a.clone().lerp(b, crossing);
    const forward = b.clone().sub(a).setZ(0).normalize();
    /** On the bent end; offset: from the flange, on the side of the spoke */
    const bent = (distance: number, offset: number) =>
      a
        .clone()
        .addScaledVector(forward, distance)
        .setZ(side * (FLANGE_Z + direction * offset));
    middle.z = side * (FLANGE_Z * (1 - crossing) - direction * 1);
    const neck = b.clone().lerp(middle, 0.065);
    // Lies on the flange up to its edge: straight, it would go through it
    const elbow = bent(0, -2.6);
    const path = [
      elbow,
      bent(0, 1.1),
      bent(0.45, 2.15),
      bent(1.5, lying),
      bent(edge, lying),
      middle,
      neck,
    ];
    addMesh(wheel, sweep(path, SPOKE_RADIUS, { sides: 6 }), chrome);
    const width = 2 * SPOKE_RADIUS;
    rods.push(
      { from: bent(1.5, lying), to: middle, width, color: chrome.color },
      { from: middle, to: neck, width, color: chrome.color },
      { from: neck, to: b, width: 3.9, color: brass.color },
    );
    addMesh(
      wheel,
      sweep(line(neck, b, 4), (t) => (t < 0.3 ? [1.5, 1.5] : [1.95, 1.95]), {
        sides: 6,
      }),
      brass,
    );
    addMesh(
      wheel,
      new THREE.SphereGeometry(2, 7, 4)
        .scale(1, 1, 0.6)
        .translate(elbow.x, elbow.y, elbow.z),
      steel,
    );
    // Eyelet of the rim
    const eyelet = lathe(
      [
        [0, 0],
        [3.6, 0],
        [3.4, 0.7],
        [2.2, 0.9],
      ],
      14,
    );
    const out = polar(1, end, 0);
    const seat = b.clone().addScaledVector(out, 0.3);
    addMesh(wheel, aligned(eyelet, seat, out.negate()), steel);
  }
  return rods;
}

/** High flange hub: thin barrel, cut-out flanges and dust caps */
function addHub(wheel: THREE.Group, materials: Materials): void {
  const { silver, black, chrome } = materials;
  const half: [number, number][] = [
    [11.6, 0],
    [11.6, 14],
    [12.2, 19],
    [14, 24],
    [17.5, 28],
    [21, 30.2],
    [21.5, FLANGE_Z],
  ];
  const mirrored = half.slice(1).map(([r, z]): [number, number] => [r, -z]);
  addMesh(wheel, lathe([...mirrored.reverse(), ...half], 36), silver);
  // Spring clip over the oil hole
  addMesh(
    wheel,
    lathe(
      [
        [11.5, -4],
        [12, -4],
        [12, 4],
        [11.5, 4],
      ],
      40,
    ),
    chrome,
  );
  // The hole itself
  addMesh(wheel, sweep(line(v3(0, 11.8), v3(0, 12.3)), 2), black);
  for (const side of [1, -1]) {
    const flange = new THREE.Shape(roundPath(FLANGE_RADIUS, 72).getPoints());
    flange.holes.push(roundPath(8, 24));
    const slots = 6;
    for (let i = 0; i < slots; i++) {
      const a = (i * 2 * Math.PI) / slots;
      flange.holes.push(arcSlot(21, 30, a - 0.36, a + 0.36, 4));
    }
    const z = side * FLANGE_Z;
    addMesh(
      wheel,
      stamped(flange, z - FLANGE_HALF, z + FLANGE_HALF, {
        chamfer: 0.5,
        side,
        curveSegments: 3,
      }),
      silver,
    );
    const cap = lathe(
      [
        [16.5, FLANGE_Z + 1],
        [16.5, FLANGE_Z + 3.4],
        [15.6, FLANGE_Z + 4.2],
        [13.4, FLANGE_Z + 4.4],
        [12.6, FLANGE_Z + 3.4],
        [0, FLANGE_Z + 3.4],
      ],
      40,
    );
    addMesh(wheel, aligned(cap, v3(), v3(0, 0, side)), silver);
  }
}

/** Valve with its nut and its cap, square to the rim */
function addValve(wheel: THREE.Group, materials: Materials): Rod {
  const { brass, chrome } = materials;
  const a = Math.PI / SPOKES;
  const out = v3(-Math.cos(a), -Math.sin(a));
  const add = (
    profile: [number, number][],
    material: THREE.Material,
    segments = 12,
  ) =>
    addMesh(
      wheel,
      aligned(
        lathe(profile, segments),
        out.clone().multiplyScalar(-RIM_INSIDE),
        out,
      ),
      material,
    );
  const thread: [number, number][] = [];
  for (let z = 0; z < 24; z += 1.5) thread.push([3, z], [2.6, z + 0.75]);
  add([...thread, [2.4, 24.5], [0, 24.5]], chrome, 20);
  add(
    [
      [6, 0],
      [6, 2.4],
      [5, 3],
      [0, 3],
    ],
    brass,
    6,
  );
  add(
    [
      [2.2, 24],
      [2.2, 31],
      [2.7, 31.4],
      [2.7, 34],
      [0, 34.6],
    ],
    brass,
  );
  const from = out.clone().multiplyScalar(34 - RIM_INSIDE);
  const to = out.clone().multiplyScalar(-RIM_INSIDE);
  return { from, to, width: 5.5, color: chrome.color };
}

function addTexts(wheel: THREE.Group, tyreSize: Tyre): void {
  const depth = tyreDepth(tyreSize);
  for (const side of [1, -1] as const) {
    const tyre = { height: 9, color: "#2a1a0c", font: "bold $px serif" };
    const rim = { height: 7, color: "#111", font: "bold $px serif" };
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
      arcDecal("Fonderies", -Math.PI / 2, 305.6, side, rimDepth, rim),
      arcDecal("Mercredi 20h30", Math.PI / 2, 305.6, side, rimDepth, rim),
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
  addTyre(wheel, tyre, materials);

  const half = RIM_PROFILE.map(([r, z]): [number, number] => [r, z]);
  const other = half.map(([r, z]): [number, number] => [r, -z]);
  // Listed so that the outside of the section faces the outside
  addMesh(
    wheel,
    lathe([...half.slice(0, -1), ...other.reverse()], SEGMENTS),
    materials.silver,
  );
  addHub(wheel, materials);
  addTexts(wheel, tyre);
  mergeMeshes(wheel);
  // Apart: they are blurred when the wheel turns
  const sharp = new THREE.Group();
  const rods = addSpokes(sharp, materials);
  rods.push(addValve(sharp, materials));
  wheel.add(mergeMeshes(sharp));
  new MotionBlur(wheel, rods, [sharp]);
  return wheel;
}
