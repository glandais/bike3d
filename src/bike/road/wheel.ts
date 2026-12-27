import * as THREE from "three";
import { RIM_RADIUS } from "../../geometry.ts";
import { arcDecal } from "../decals.ts";
import type { Materials } from "../materials.ts";
import {
  Part,
  circlePath,
  disc,
  instanced,
  plate,
  rodMatrix,
  turned,
  v3,
} from "../shapes.ts";

export const FRONT_ROTOR_Z = -39;
export const REAR_ROTOR_Z = -54;
export const ROTOR_RADIUS = 80;

const SPOKES = 24;
/** Spokes of the same side crossed by each spoke */
const CROSSINGS = 2;
/** Carbon rim: 44 mm deep, 25 mm wide inside */
const RIM_INNER = 273;
const RIM_OUTER = 317;

interface Flange {
  z: number;
  /** Of the circle of the holes */
  radius: number;
}

interface HubSpec {
  /** Non drive side, drive side */
  flanges: [Flange, Flange];
  rotorZ: number;
  halfWidth: number;
  /** Radius of the end caps */
  end: number;
}

const FRONT_HUB: HubSpec = {
  flanges: [
    { z: -21, radius: 22 },
    { z: 31, radius: 22 },
  ],
  rotorZ: FRONT_ROTOR_Z,
  halfWidth: 50,
  end: 9.5,
};
/** The biggest cog is just next to the right flange */
const REAR_HUB: HubSpec = {
  flanges: [
    { z: -35, radius: 24 },
    { z: 14, radius: 28 },
  ],
  rotorZ: REAR_ROTOR_Z,
  halfWidth: 71,
  end: 9.5,
};
const FLANGE_HALF = 1.6;

const polar = (r: number, a: number, z: number) =>
  v3(r * Math.cos(a), r * Math.sin(a), z);

/** Shallow grooves of the tread, repeated around the tire */
let grooves: THREE.CanvasTexture | null = null;
function getGrooves(): THREE.CanvasTexture {
  if (grooves) return grooves;
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 256;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, 64, 256);
  ctx.strokeStyle = "#000";
  ctx.lineWidth = 3;
  ctx.lineCap = "round";
  // Slanted on the shoulders, slick in the middle
  for (const [x0, y0, x1, y1] of [
    [8, 34, 34, 92],
    [40, 18, 58, 66],
    [40, 164, 14, 222],
    [58, 190, 40, 238],
  ]) {
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
  }
  grooves = new THREE.CanvasTexture(canvas);
  grooves.wrapS = THREE.RepeatWrapping;
  grooves.repeat.x = 96;
  grooves.anisotropy = 8;
  return grooves;
}

const treads = new WeakMap<Materials, THREE.Material>();
function treadMaterial(m: Materials): THREE.Material {
  let tread = treads.get(m);
  if (!tread) {
    tread = new THREE.MeshStandardMaterial({
      color: "#1b1b1d",
      roughness: 0.8,
      bumpMap: getGrooves(),
      bumpScale: 1,
    });
    treads.set(m, tread);
  }
  return tread;
}

function addTire(part: Part, m: Materials, width: number) {
  const r = width / 2;
  const center = RIM_RADIUS + r;
  // Tan sidewalls, and a slightly thicker black tread on the outside
  const casing: [number, number][] = [];
  for (let i = 0; i <= 14; i++) {
    const a = 1 + ((2 * Math.PI - 2) * i) / 14;
    casing.push([center + (r - 0.7) * Math.cos(a), (r - 0.7) * Math.sin(a)]);
  }
  part.solid(turned(casing, { segments: 100, crease: 1 }), m.tanwall);

  const half = 1.22;
  const tread: THREE.Vector2[] = [];
  for (let i = 0; i <= 14; i++) {
    const a = -half + (2 * half * i) / 14;
    // Its edges melt into the casing
    const edge = 0.75 * Math.max(0, (Math.abs(a) - half + 0.12) / 0.12);
    tread.push(
      new THREE.Vector2(
        center + (r - edge) * Math.cos(a),
        (r - edge) * Math.sin(a),
      ),
    );
  }
  const band = new THREE.LatheGeometry(tread, 120);
  band.rotateX(Math.PI / 2);
  part.solid(band, treadMaterial(m));

  // Markings of the sidewalls
  const depth = (radius: number) =>
    Math.sqrt(Math.max(0, (r - 0.7) ** 2 - (radius - center) ** 2));
  if (width < 23) return;
  for (const side of [1, -1] as const) {
    for (const angle of [0.2]) {
      part.add(
        arcDecal(
          `700×${Math.round(width)}C TUBELESS`,
          angle,
          center - r * 0.18,
          side,
          depth,
          { height: Math.min(6, r * 0.42), color: "#33241a" },
        ),
      );
    }
  }
}

/** Half width of the rim, from its inner to its outer radius */
const RIM_PROFILE: [number, number][] = [
  [RIM_INNER, 0],
  [RIM_INNER + 0.6, 2.6],
  [RIM_INNER + 2.2, 5],
  [RIM_INNER + 5, 7.4],
  [RIM_INNER + 10, 10.2],
  [RIM_INNER + 16, 12.6],
  [RIM_INNER + 23, 14.2],
  [RIM_INNER + 30, 14.8],
  [RIM_OUTER - 1.6, 14.2],
  [RIM_OUTER, 12.9],
];

function rimDepth(radius: number): number {
  const i = RIM_PROFILE.findIndex(([r]) => r >= radius);
  if (i <= 0) return 0;
  const [r0, z0] = RIM_PROFILE[i - 1];
  const [r1, z1] = RIM_PROFILE[i];
  return z0 + ((z1 - z0) * (radius - r0)) / (r1 - r0);
}

function addRim(part: Part, m: Materials) {
  // Hookless bead seats, and the well in the middle
  const inside: [number, number][] = [
    [RIM_OUTER - 0.4, 12.4],
    [RIM_RADIUS, 12.4],
    [RIM_RADIUS - 1, 7],
    [RIM_RADIUS - 4, 5],
  ];
  const half = [...RIM_PROFILE, ...inside];
  const profile: [number, number][] = [
    ...half,
    ...half
      .slice(1)
      .reverse()
      .map(([r, z]): [number, number] => [r, -z]),
  ];
  part.solid(turned(profile, { segments: 100, crease: 0.8 }), m.carbon);

  for (const side of [1, -1] as const) {
    for (const angle of [0, Math.PI]) {
      part.add(
        arcDecal("BIKE3D", angle, RIM_INNER + 24, side, rimDepth, {
          height: 19,
          color: "#6d7075",
          font: "italic 800 $px sans-serif",
        }),
      );
    }
  }

  // Valve: nut, stem, and its core
  const valve = part.solid(
    turned(
      [
        [0, 0],
        [4.6, 0],
        [4.6, 3],
        [3, 3.6],
        [3, 24],
        [2, 25],
        [2, 28],
        [2.6, 28.4],
        [2.6, 32],
        [1.4, 33],
        [0, 33],
      ],
      { segments: 16 },
    ),
    m.black,
  );
  valve.position.y = RIM_INNER + 0.6;
  valve.rotation.x = Math.PI / 2;
}

function addSpokes(part: Part, m: Materials, hub: HubSpec) {
  const ends: THREE.Matrix4[] = [];
  const blades: THREE.Matrix4[] = [];
  const nipples: THREE.Matrix4[] = [];
  const heads: THREE.Matrix4[] = [];
  // On each flange, the holes are as far apart as the crossed spokes
  const turn = (CROSSINGS * 2 * Math.PI) / (SPOKES / 2);
  for (let i = 0; i < SPOKES; i++) {
    // Shifted by half a spoke to leave room for the valve
    const rimAngle = Math.PI / 2 + ((i + 0.5) * 2 * Math.PI) / SPOKES;
    const drive = i % 2;
    const leading = Math.floor(i / 2) % 2 ? 1 : -1;
    const { z, radius } = hub.flanges[drive];
    const hole = rimAngle + leading * turn;
    // J-bend: one spoke out of two goes out of the flange, its head is inside
    const out = (drive ? 1 : -1) * leading;
    const elbow = polar(radius, hole, z + out * (FLANGE_HALF + 0.9));
    const nipple = polar(RIM_INNER + 1, rimAngle, drive ? 1.2 : -1.2);
    const at = (k: number) => elbow.clone().lerp(nipple, k);
    ends.push(rodMatrix(elbow, at(0.1), 1), rodMatrix(at(0.9), nipple, 1));
    // Flat blade, seen by its edge from the front
    blades.push(rodMatrix(at(0.08), at(0.92), 1.25, 0.6));
    nipples.push(rodMatrix(at(0.945), nipple, 1.9));
    heads.push(
      rodMatrix(
        polar(radius, hole, z - out * (FLANGE_HALF + 1)),
        polar(radius, hole, z + out * (FLANGE_HALF + 1.5)),
        1.15,
      ),
      rodMatrix(
        polar(radius, hole, z - out * (FLANGE_HALF + 1.1)),
        polar(radius, hole, z - out * FLANGE_HALF),
        2,
      ),
    );
  }
  const cylinder = () => new THREE.CylinderGeometry(1, 1, 1, 7);
  part.add(
    instanced(cylinder(), m.spoke, [...ends, ...blades]),
    instanced(cylinder(), m.spoke, heads),
    instanced(cylinder(), m.alloy, nipples),
  );
}

function addHub(part: Part, m: Materials, hub: HubSpec) {
  const [left, right] = hub.flanges;
  const { halfWidth: w, rotorZ, end } = hub;
  const flange = ({ z, radius }: Flange): [number, number][] => [
    [radius + 3, z - FLANGE_HALF + 0.4],
    [radius + 3.4, z],
    [radius + 3, z + FLANGE_HALF - 0.4],
  ];
  part.solid(
    turned(
      [
        [6.2, -w],
        [end - 0.6, -w],
        [end, 0.6 - w],
        [end, rotorZ - 7],
        [17, rotorZ - 6],
        [17, rotorZ + 3],
        [19, rotorZ + 5],
        [19, left.z - 5],
        [left.radius - 4, left.z - FLANGE_HALF - 0.6],
        [left.radius, left.z - FLANGE_HALF],
        ...flange(left),
        [left.radius, left.z + FLANGE_HALF],
        [left.radius - 4, left.z + FLANGE_HALF + 0.8],
        [17.5, left.z + 7],
        [15.5, left.z + 14],
        [15, (left.z + right.z) / 2],
        [16.5, right.z - 14],
        [19, right.z - 7],
        [right.radius - 4, right.z - FLANGE_HALF - 0.8],
        [right.radius, right.z - FLANGE_HALF],
        ...flange(right),
        [right.radius, right.z + FLANGE_HALF],
        [15, right.z + FLANGE_HALF + 0.6],
        [14, right.z + 5],
        [end + 1.5, right.z + 6],
        [end, right.z + 8],
        [end, w - 0.6],
        [end - 0.6, w],
        [6.2, w],
      ],
      { segments: 32, crease: 0.5 },
    ),
    m.black,
  );
}

/** Steel braking ring, fixed by rivets on an aluminium spider */
function addRotor(part: Part, m: Materials, z: number) {
  const arms = 7;
  const rivets = 60;
  const step = (2 * Math.PI) / arms;
  const point = (r: number, a: number) =>
    new THREE.Vector2(r * Math.cos(a), r * Math.sin(a));
  const curve = (
    steps: number,
    at: (a: number, u: number) => number,
  ): THREE.Vector2[] =>
    Array.from({ length: steps * arms }, (_, i) => {
      const u = (i % steps) / steps;
      const a = (i / steps) * step;
      return point(at(a, u), a);
    });

  const ring = new THREE.Shape(
    curve(20, (a) => ROTOR_RADIUS - 0.8 + 0.8 * Math.cos(2 * arms * a)),
  );
  // Tabs around the rivets, which are at the angles of the arms
  const tab = (u: number) => {
    const d = Math.min(u, 1 - u) * step * rivets;
    return d < 5 ? Math.sqrt(25 - d * d) : 0;
  };
  ring.holes.push(
    new THREE.Path(
      curve(28, (a, u) =>
        Math.min(66 + 0.8 * Math.cos(2 * arms * a), rivets + 6 - 2.2 * tab(u)),
      ).reverse(),
    ),
  );
  // Slots, longer on the outside, in two staggered rows
  for (let i = 0; i < 2 * arms; i++) {
    for (const [r, from, to] of [
      [70.3, 0.06, 0.4],
      [74.6, 0.1, 0.44],
      [71.6, 0.56, 0.9],
      [75.6, 0.62, 0.88],
    ]) {
      const [a0, a1] = [from, to].map((u) => ((i + u) * step) / 2);
      const slot = new THREE.Path();
      slot.absarc(0, 0, r + 0.9, a0, a1, false);
      const end = point(r, a1);
      slot.absarc(end.x, end.y, 0.9, a1, a1 + Math.PI, false);
      slot.absarc(0, 0, r - 0.9, a1, a0, true);
      const start = point(r, a0);
      slot.absarc(start.x, start.y, 0.9, a0 + Math.PI, a0 + 2 * Math.PI, false);
      ring.holes.push(new THREE.Path(slot.getPoints(2).reverse()));
    }
  }
  part.solid(plate(ring, z - 0.9, z + 0.9, 0, 6), m.steel);

  // Arms swept backwards, each one with a window
  const outline: THREE.Vector2[] = [];
  const lean = (r: number) => -0.32 * (1 - r / rivets);
  const spider = new THREE.Shape();
  for (let i = 0; i < arms; i++) {
    const a = i * step;
    outline.push(
      point(31, a - step / 2 + lean(31)),
      point(36, a - 0.22 + lean(36)),
      point(56, a - 0.105),
      point(63, a - 0.085),
      point(65.5, a - 0.04),
      point(65.5, a + 0.04),
      point(63, a + 0.085),
      point(56, a + 0.105),
      point(36, a + 0.22 + lean(36)),
    );
    spider.holes.push(
      new THREE.Path([
        point(33, a - 0.09 + lean(33)),
        point(33, a + 0.09 + lean(33)),
        point(51, a + 0.05 + lean(51)),
        point(51, a - 0.05 + lean(51)),
      ]),
    );
  }
  spider.setFromPoints(outline);
  spider.holes.push(circlePath(0, 0, 17));
  part.solid(plate(spider, z - 1.7, z + 1.7, 0.4, 12), m.black);
  const rivet = Array.from({ length: arms }, (_, i) => {
    const { x, y } = point(rivets, i * step);
    return rodMatrix(v3(x, y, z - 2.6), v3(x, y, z + 2.6), 3.4);
  });
  part.add(instanced(new THREE.CylinderGeometry(1, 1, 1, 20), m.alloy, rivet));
  // Notched ring of the center lock
  part.solid(disc(21.5, z - 3.6, z - 1.5, { hole: 10, chamfer: 0.6 }), m.black);
  const notches = Array.from({ length: 20 }, (_, i) => {
    const { x, y } = point(20.6, (i * Math.PI) / 10);
    return rodMatrix(v3(x, y, z - 4.4), v3(x, y, z - 2), 1.5);
  });
  part.add(instanced(new THREE.CylinderGeometry(1, 1, 1, 8), m.black, notches));
}

export function createRoadWheel(
  m: Materials,
  position: "front" | "rear",
  tireWidth: number,
): Part {
  const hub = position === "front" ? FRONT_HUB : REAR_HUB;
  const part = new Part();
  addTire(part, m, tireWidth);
  addRim(part, m);
  addSpokes(part, m, hub);
  addHub(part, m, hub);
  addRotor(part, m, hub.rotorZ);
  return part;
}
