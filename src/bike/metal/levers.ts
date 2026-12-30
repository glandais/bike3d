import * as THREE from "three";
import { type Drawing, artwork } from "../decals.ts";
import type { Materials } from "../materials.ts";
import {
  type Solid,
  barrel,
  box,
  carve,
  corner,
  melt,
  polygonField,
  sculpt,
  slab,
} from "../sculpt.ts";
import { type Field, addSocketHead, v3 } from "../shapes.ts";
import {
  addMesh,
  aligned,
  curve,
  lathe,
  line,
  mergeMeshes,
  sweep,
} from "../tubes.ts";

/*
 * Brake lever of the flat bars, shaped after the Shimano Tiagra BL-4700 and
 * traced on photos. x: outwards along the bar, y: ahead of it, z: upwards; the
 * axis of the bar goes through the origin.
 */

type Points = [x: number, y: number][];

const { smoothstep, lerp, degToRad } = THREE.MathUtils;

/** Smooth line through points traced on a photo */
const traced = (points: Points, n: number): Points =>
  curve(
    points.map(([x, y]) => v3(x, y)),
    n,
  ).map(({ x, y }) => [x, y]);

const PIVOT = [1.4, 28.2] as const;
/** Axis of the adjuster, ahead of the bar, and both ends of its parts */
const CABLE = 62.2;
const NOSE = -60;
const HOUSING = -83.3;

/** Lever of a flat bar, for a cable or for a hydraulic brake */
export interface LeverKind {
  /** Of the right or of the left hand, 1 or -1, whose bar is along x */
  create: (m: Materials, side: number) => THREE.Group;
  /**
   * Where the housing or the hose goes in, from the middle of the clamp; angle:
   * between the bar and its direction, which goes ahead, rad
   */
  outlet: { ahead: number; inwards: number; angle: number };
}

/** Sides of the body: towards the stem, then towards the end of the bar */
const INNER: Points = [
  [-9.1, 2],
  [-9.2, 17],
  [-11, 28.8],
  [-14.1, 37.4],
  [-19.9, 44],
  [-27, 47.7],
  [-36, 50.4],
  [-50, 52.7],
  [-60, 54.3],
  [-72, 56],
];
const OUTER: Points = [
  [-72, 66.4],
  [-60, 69.9],
  [-44, 74.7],
  [-27, 79.6],
  [-11.4, 84.1],
];
const MOUTH: Points = [
  [-6.4, 84.3],
  [2.2, 64.7],
  [6, 53.2],
  [8.9, 44.6],
  [11.2, 36],
  [12.1, 28.8],
  [10.6, 20.2],
  [9.5, 10],
  [9.1, 2],
];
const BODY = polygonField([
  ...traced(INNER, 20),
  ...OUTER,
  ...traced(MOUTH, 20),
]);

/** Flat part with the name: a ridge goes from the pivot to the adjuster */
const PANEL = polygonField([
  ...traced(
    [
      [16, 34],
      [5.5, 45],
      [-4, 53.5],
      [-18, 57.5],
      [-38, 58.2],
      [-75, 58.5],
    ],
    24,
  ),
  [-75, 100],
  [16, 100],
]);

/** Height of the top and of the bottom, thicker around the bar */
const thick = (y: number) => 9.5 + 4.9 * (1 - smoothstep(y, 0, 27));
const nose = (x: number) => smoothstep(-x, 18, 58);
const top: Field = (x, y) => {
  const d = PANEL(x, y);
  // Soft edge of the ridge
  const inside = (d + Math.sqrt(d * d + 0.8)) / 2;
  const fall = 1.3 * (1 - Math.exp(-inside / 2.2)) + 0.07 * inside;
  return lerp(thick(y) - fall, 7.7, nose(x));
};
const bottom: Field = (x, y) => lerp(-thick(y) + 0.9, -7.7, nose(x));

const shell: Solid = (x, y, z) => {
  const r = lerp(3, 6.8, nose(x));
  const side = r - BODY(x, y);
  const height = (z > 0 ? z - top(x, y) : bottom(x, y) - z) + r;
  return Math.max(corner(side, height) - r, NOSE - x);
};

/** Bolt which closes the clamp, below the bar */
const BOLT = -15.6;
const clamp: Solid = melt(
  2.5,
  barrel([-9.1, 0, 0], [9.1, 0, 0], 14.6, 2.4),
  box([0, -8.4, -14.4], [7.6, 4.6, 6.8], 3),
  box([0, 8, -13.4], [7.6, 5.6, 7.4], 3),
);

const SLOT = slab(
  polygonField([
    [-8, 17],
    [22, 14],
    [34, 98],
    [-2.5, 98],
    [-5.2, 82],
    [-8.6, 66],
    [-8.6, 42],
  ]),
  -5,
  5,
  0.5,
);

/** Screw which sets the reach, on the side of the stem */
const REACH = 42.9;
/** How much it brings the blade closer, for the fingers of a usual hand, rad */
const CLOSER = 0.11;

const body: Solid = carve(
  0.7,
  melt(
    1.6,
    // The sides of both are level: no fillet there
    melt(0.4, shell, clamp),
    // Thicker around the pivot, below
    barrel([...PIVOT, -9.9], [...PIVOT, 0], 9.8, 1),
    barrel([-21, REACH, 0], [-10, REACH, 0], 3.3, 0.7),
  ),
  barrel([-30, 0, 0], [30, 0, 0], 11.2, 0.1),
  box([0, -1.1, -20], [20, 2.9, 11], 0.3),
  SLOT,
  barrel([...PIVOT, 8.4], [...PIVOT, 20], 5.7, 0.2),
  barrel([...PIVOT, -20], [...PIVOT, -9], 6.1, 0.2),
);

/** Sides of the blade: towards the bar, then the front, back to the pivot */
const BLADE_BACK: Points = [
  [8, 28],
  [7, 42],
  [3.8, 53],
  [4.4, 61],
  [9.7, 67.3],
  [18.3, 71],
  [28.3, 71.6],
  [38.4, 70.1],
  [48.4, 68.9],
  [57.1, 69.8],
  [65.7, 73.1],
  [77.2, 78.1],
  [85.8, 82.6],
  [91, 87.2],
  [93.6, 93.4],
  [96.2, 100.5],
];
const BLADE_TIP: Points = [
  [96.6, 104.4],
  [94.8, 106.8],
  [91.4, 106.4],
];
const BLADE_FRONT: Points = [
  [87.6, 102.6],
  [86.4, 97.8],
  [83.6, 93.4],
  [78.2, 90.1],
  [65.7, 84.6],
  [57.1, 80.9],
  [49.4, 79.4],
  [39.8, 80.7],
  [28.3, 83.2],
  [16.8, 84.6],
  [5.3, 84.1],
  [-4.6, 82.7],
];
const BLADE = polygonField([
  ...traced([...BLADE_BACK, ...BLADE_TIP, ...BLADE_FRONT], 130),
  [-7.6, 66],
  [-6.6, 45],
  [-5, 28],
  [1.4, 21.5],
]);
/** Half of its height */
const tall = (x: number) =>
  4.6 + 1.7 * smoothstep(x, 4, 40) + 0.5 * smoothstep(x, 78, 94);

/** The blade is hollow behind, towards the bar: its front is a thin wall */
const HOLLOW = polygonField([
  ...traced(
    [
      [18, 63],
      [20.5, 73],
      [23.8, 77.8],
      [29, 79.2],
      [39.8, 77],
      [49.4, 75.7],
      [57.1, 77.2],
      [65.7, 80.9],
      [78.2, 86.4],
      [85.6, 90.4],
      [89, 94],
      [92.5, 97],
    ],
    60,
  ),
  [101, 97],
  [100, 88],
  [92, 76],
  [70, 64],
  [50, 60],
  [30, 61],
]);
/** Thickness of its upper and lower sides */
const SIDES = 1.6;
const hollow: Solid = (x, y, z) =>
  corner(1.2 - HOLLOW(x, y), Math.abs(z) - tall(x) + SIDES + 1.2) - 1.2;

const lever: Solid = (x, y, z) => {
  // Round where the fingers pull, with sharper edges around the hollow
  const front = lerp(1.7, 4.3, smoothstep(x, 10, 50));
  const r = lerp(front, 0.7, smoothstep(HOLLOW(x, y), -3.5, 2));
  return corner(r - BLADE(x, y), Math.abs(z) - tall(x) + r) - r;
};

/** Notched ring, which locks the adjuster */
const ring: Solid = (x, y, z) => {
  const notch = smoothstep(Math.cos(8 * Math.atan2(y, x)), 0.35, 0.75);
  const side = Math.hypot(x, y) - 10.1 + 1.5 * notch;
  return corner(side + 0.5, Math.abs(z) - 3 + 0.5) - 0.5;
};

/** Knob of the adjuster, thinner at the end where the housing goes in */
const KNOB = 14.6;
const knob: Solid = carve(
  0.4,
  (x, y, z) => {
    const flute = Math.max(0, Math.cos(6 * Math.atan2(y, x))) ** 3;
    const r = lerp(7.5, 6, z / KNOB) - 0.9 * flute * smoothstep(z, 1, 4);
    const d = Math.abs(z - KNOB / 2) - KNOB / 2 + 0.9;
    return corner(Math.hypot(x, y) - r + 0.9, d) - 0.9;
  },
  barrel([0, 0, KNOB - 5], [0, 0, KNOB + 5], 3.3, 0.1),
  // To put the cable in
  box([0, 6, KNOB / 2], [0.8, 6, 20], 0.1),
);

/** Wide slanted letters, as the ones of the real lever */
const NAME: Drawing = {
  name: "lever name",
  aspect: 4.6,
  draw: (ctx, w, h) => {
    ctx.fillStyle = "#d3d6d6";
    ctx.font = `bold ${0.98 * h}px Arial, Helvetica, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const wide = (0.86 * w) / ctx.measureText("BIKE3D").width;
    ctx.setTransform(wide, 0, -0.3, 1, w / 2 + 0.16 * h, 0.54 * h);
    ctx.fillText("BIKE3D", 0, 0);
  },
};
const PLATE: Drawing = {
  name: "lever plate",
  aspect: 1.35,
  draw: (ctx, w, h) => {
    ctx.fillStyle = "#0b0c0c";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#c9cccc";
    ctx.font = `bold ${0.32 * h}px sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("BIKE3D", w / 2, 0.3 * h, 0.9 * w);
    ctx.fillText("22.2", w / 2, 0.72 * h);
  },
};

/** Drawings which are not mirrored; side 1: right lever */
function addMarks(group: THREE.Group, side: number): void {
  const lean = degToRad(13);
  const [c, s] = [Math.cos(lean), Math.sin(lean)];
  // Read from the front of the bike
  group.add(
    artwork(
      NAME,
      (along, above) => {
        const x = -31.5 - side * along * c + above * s;
        const y = 66.4 - side * along * s - above * c;
        return v3(side * x, y, top(x, y) + 0.08);
      },
      8.6,
    ),
  );
  group.add(
    artwork(
      PLATE,
      (along, above) => {
        const x = -14 + side * along;
        const y = 59 - above;
        return v3(side * x, y, bottom(x, y) - 0.08);
      },
      9.5,
    ),
  );
}

function createLever(m: Materials, side: number): THREE.Group {
  const parts = new THREE.Group();
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material) =>
    addMesh(parts, geometry, material);
  add(sculpt(body, [-63, -17, -23, 15, 88, 16], 0.7), m.leverBody);
  const [px, py] = PIVOT;
  add(
    sculpt(carve(0.8, lever, hollow), [-11, 19, -8, 99, 109, 8], 0.7)
      .translate(-px, -py, 0)
      .rotateZ(-CLOSER)
      .translate(px, py, 0) as THREE.BufferGeometry,
    m.leverBlade,
  );

  const inwards = v3(-1);
  const on = (x: number) => v3(x, CABLE);
  add(
    aligned(
      sculpt(ring, [-11, -11, -4, 11, 11, 4], 0.6),
      on(NOSE - 3.2),
      inwards,
    ),
    m.black,
  );
  const threads: [number, number][] = [[0, 0]];
  for (let d = 0; d <= 5; d += 0.5)
    threads.push([4.3 - 0.4 * (Math.round(2 * d) % 2), d]);
  threads.push([0, 5]);
  add(aligned(lathe(threads, 24), on(NOSE - 5), inwards), m.black);
  add(
    aligned(
      sculpt(knob, [-9, -9, -1, 9, 9, KNOB + 1], 0.55),
      on(HOUSING + KNOB),
      inwards,
    ),
    m.black,
  );

  const rod = (a: THREE.Vector3, b: THREE.Vector3, r: number) =>
    add(sweep(line(a, b), r, { sides: 24 }), m.polished);
  // Pivot, with a cap on each side
  const cap: [number, number][] = [
    [0, -2],
    [4.9, -2],
    [4.9, 0.9],
    [4.3, 1.4],
    [0, 1.6],
  ];
  add(aligned(lathe(cap, 40), v3(px, py, 8.6), v3(0, 0, 1)), m.brushed);
  add(aligned(lathe(cap, 40), v3(px, py, -9.1), v3(0, 0, -1)), m.brushed);
  // Screw of the reach
  rod(v3(-24, REACH), v3(-5, REACH), 1.9);
  addSocketHead(
    parts,
    v3(-23.2, REACH),
    inwards,
    [3, 3.4],
    [m.polished, m.black],
  );
  // Bolt of the clamp
  rod(v3(0, -10, BOLT), v3(0, 8, BOLT), 2.4);
  addSocketHead(
    parts,
    v3(0, -12.6, BOLT),
    v3(0, -1),
    [4.2, 2.8],
    [m.polished, m.black],
  );

  mergeMeshes(parts);
  if (side < 0)
    for (const { geometry } of parts.children as THREE.Mesh[]) mirror(geometry);
  addMarks(parts, side);
  return parts;
}

export const CABLE_LEVER: LeverKind = {
  create: createLever,
  outlet: { ahead: CABLE, inwards: -HOUSING - 1, angle: 0 },
};

/** The same shape for the other hand */
export function mirror(geometry: THREE.BufferGeometry): void {
  geometry.scale(-1, 1, 1);
  const { index } = geometry;
  const attributes = index
    ? [index]
    : Object.values(
        geometry.attributes as Record<string, THREE.BufferAttribute>,
      );
  for (const attribute of attributes) {
    const n = attribute.itemSize;
    const { array } = attribute;
    for (let i = 0; i < array.length; i += 3 * n) {
      for (let k = 0; k < n; k++) {
        const keep = array[i + n + k];
        array[i + n + k] = array[i + 2 * n + k];
        array[i + 2 * n + k] = keep;
      }
    }
  }
}
