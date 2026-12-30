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
  placed,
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
import { type LeverKind, mirror } from "./levers.ts";

/*
 * Lever of the hydraulic brakes on a flat bar, shaped after the Shimano SLX
 * BL-M675 and measured on a 3D model. x: outwards along the bar, y: ahead of
 * it, z: upwards; the axis of the bar goes through the origin.
 */

type Points = [x: number, y: number][];
type Triple = [number, number, number];

const { smoothstep, lerp, degToRad } = THREE.MathUtils;

/** What is inside of all of them; k: size of the rounded edges */
const within = (k: number, first: Solid, ...others: Solid[]): Solid =>
  carve(
    k,
    first,
    ...others.map(
      (s): Solid =>
        (x, y, z) =>
          -s(x, y, z),
    ),
  );
/** Shape seen from the end of the bar: y and z, between two places along x */
const across = (field: Field, x0: number, x1: number, r: number): Solid => {
  const flat = slab(field, x0, x1, r);
  return (x, y, z) => flat(y, z, x);
};
/** Shape seen from the front: x and z, between two places along y */
const upright = (field: Field, y0: number, y1: number, r: number): Solid => {
  const flat = slab(field, y0, y1, r);
  return (x, y, z) => flat(x, z, y);
};
/** The same on both sides of the middle, from its top to its bottom */
const both = (points: Points): Points => [
  ...points,
  ...points.map(([x, y]): [number, number] => [-x, y]).reverse(),
];
/** Smooth line through the points */
const smooth = (points: Points, n: number): Points =>
  curve(
    points.map(([x, y]) => v3(x, y)),
    n,
  ).map(({ x, y }) => [x, y]);

/* The master cylinder is not square to the clamp, and its reservoir leans */

/** Of the cylinder, ahead of the bar towards the stem */
const TILT = degToRad(15);
/** Of the reservoir above it, towards the rider */
const LEAN = degToRad(15);
/** Where its axis passes the middle of the clamp */
const AHEAD = 29.9;
/** Along the cylinder towards the hose, square to it ahead, then upwards */
const CYLINDER = new THREE.Matrix4()
  .makeBasis(
    v3(-Math.cos(TILT), Math.sin(TILT)),
    v3(Math.sin(TILT), Math.cos(TILT)),
    v3(0, 0, 1),
  )
  .setPosition(0, AHEAD, 0);
/** The same, turned around the cylinder as the reservoir is */
const RESERVOIR = CYLINDER.clone().multiply(
  new THREE.Matrix4().makeRotationX(LEAN),
);

/** End of the nut, where the hose goes in */
const HOSE = 85.3;
const END = v3(HOSE - 1, 0.2, 0).applyMatrix4(CYLINDER);
/** Its place from the middle of the clamp, see LeverKind */
const HOSE_OUTLET = { ahead: END.y, inwards: -END.x, angle: TILT };

/* Body: a clamp, two plates around the lever, and the cylinder */

const BORE = 11.2;
const bore = barrel([-30, 0, 0], [30, 0, 0], BORE, 0.1);
/** Hinge of the clamp, above the bar */
const HINGE = [0.2, 15.6] as const;
const SIDE = polygonField([
  ...smooth(
    [
      [-4.6, 14],
      [-4.4, 17.5],
      [-2.2, 20.1],
      [4, 20.5],
      [8, 19],
      [12, 16.4],
      [14.5, 15.9],
    ],
    36,
  ),
  [60, 15.9],
  [60, -7],
  [17.6, -7],
  [15.6, -8.8],
  [10.8, -18.3],
  [9.8, -18.8],
  [0.5, -19],
  [0, -11],
  [0, 11.1],
  [-3, 12],
]);
/** The plates seen from above, with the side of the cylinder */
const PLAN = polygonField([
  [9.8, -8],
  ...smooth(
    [
      [9.8, 22],
      [9.4, 32],
      [8.4, 39.4],
      [6.4, 43.6],
      [3.6, 45.5],
      [0, 46],
      [-8, 45.2],
    ],
    30,
  ),
  [-15.9, 44.2],
  [-17.7, 39.4],
  [-17.7, 30],
  [-9.8, 28],
  [-9.8, -8],
]);
/** Its lower jaw is narrower */
const JAW = polygonField(
  both([
    [40, 60],
    [40, -7],
    [8.9, -7],
    [7.6, -15.5],
    [6, -19.4],
  ]),
);
/** The upper plate gets thinner along the reservoir */
const TAIL = polygonField([
  [5, 44],
  [0, 46],
  [-8, 45.4],
  [-16, 44.4],
  [-26, 43.3],
  [-37, 43.2],
  [-37, 38],
  [0, 28],
]);
const SHELF = polygonField([
  [-20.3, 38],
  [-20.3, 27.2],
  [-8, 23.7],
  [-8, 38],
]);
/** Room for the lever, between the plates */
const ROOM = polygonField([
  [-8.5, 70],
  [-8.5, 22.4],
  [-7, 19.4],
  [-4.2, 17.4],
  [0, 16.4],
  [30, 16.4],
  [30, 70],
]);
const PIVOT = [0.8, 38.3] as const;
/** Middle of the lever, between the plates */
const MIDDLE = 4.45;

/** Wall which goes into the cap, then the cap: seen from the side */
const BELOW = polygonField([
  [-3.9, -2],
  [-3.9, 24],
  [50.6, 18],
  [57, 9.8],
  [60.4, 8.3],
  [62, 6],
  [62, -2],
]);
const COVER = polygonField([
  [-4.2, 21.5],
  [-4.2, 28.8],
  [-2.4, 30.7],
  [50.3, 24.9],
  [53.2, 22.6],
  [60.8, 8.5],
  [56.1, 8.8],
  [50.1, 15.5],
]);
/** Both from above, along the reservoir */
const MID = 0.65;
const HALF = 6.75;
const WALL = polygonField([
  [-4.2, MID - HALF + 2.1],
  [-2.1, MID - HALF],
  ...Array.from({ length: 13 }, (_, i): [number, number] => {
    const a = ((i - 6) / 6) * (Math.PI / 2);
    return [55.3 + HALF * Math.cos(a), MID + HALF * Math.sin(a)];
  }),
  [-2.1, MID + HALF],
  [-4.2, MID + HALF - 2.1],
]);

const reservoir = placed(
  RESERVOIR,
  within(0.6, (a, q) => 0.15 - WALL(a, q), upright(BELOW, -20, 20, 0.1)),
);
const cylinder = placed(
  CYLINDER,
  melt(
    1.2,
    barrel([0, 0.2, 0], [62.6, 0.2, 0], 7, 0.3),
    // Bleed port, which looks at the lever
    barrel([6.4, 6.2, 19.2], [18, 6.2, 9.9], 2.75, 0.7),
  ),
);

/** Bolt of the clamp, below the bar: from its head to its end */
const BOLT = [v3(0, -11.8, -15.9), v3(0, 13.2, -14.6)];
const along = BOLT[1].clone().sub(BOLT[0]).normalize();
const onBolt = (d: number): Triple =>
  BOLT[0].clone().addScaledVector(along, d).toArray();

const body: Solid = carve(
  0.9,
  melt(
    1.4,
    within(
      1.3,
      across(SIDE, -40, 40, 0.2),
      slab(PLAN, -40, 40, 0.2),
      upright(JAW, -30, 70, 0.2),
    ),
    slab(TAIL, 13.4, 15.9, 1.2),
    slab(SHELF, -7, 7, 0.6),
    melt(1.4, reservoir, cylinder),
  ),
  bore,
  slab(ROOM, MIDDLE - 9, MIDDLE + 9, 1.8),
  // Between both ears of the hinge
  box([0, -2, 18], [4.5, 8.4, 8], 0.4),
  barrel(onBolt(8), onBolt(40), 2.7, 0.1),
);
const bosses = [-3.4, 12.3].map((z) =>
  barrel([...PIVOT, z - 1.5], [...PIVOT, z + 1.5], 5, 0.2),
);

/* Cap of the reservoir */

/** Depth below its top and its sloping end */
const DEPTH = polygonField([
  [-100, 41.45],
  [50.3, 24.9],
  [53.2, 22.6],
  [90, -45.7],
  [-100, -100],
]);
/** Its section: from the middle, and below the top. Round, then with flutes */
const section = (points: Points) => both([...smooth(points, 36), [HALF, 40]]);
const ROUND = polygonField(
  section([
    [0.5, 0],
    [2.4, 0.05],
    [4.4, 0.8],
    [5.8, 2.3],
    [6.5, 4.5],
    [HALF, 7],
  ]),
);
const FLUTED = polygonField(
  section([
    [0.5, 0],
    [1.8, 0.1],
    [2.7, 0.8],
    [3.6, 1.5],
    [4.8, 1.8],
    [5.8, 2.6],
    [6.4, 4.3],
    [HALF, 7],
  ]),
);
/** Screw of the reservoir, on a boss, and the one at the end of the cap */
const FILL = { a: 12.6, q: 0.8, h: 30.3 };
const FIX = { a: 47.7, q: 0.5, h: 23.4 };
const cap = carve(
  0.6,
  melt(
    1.8,
    within(
      0.8,
      upright(COVER, -20, 20, 0.2),
      slab(WALL, -30, 60, 0.1),
      (a, q, h) => {
        const depth = DEPTH(a, h);
        const s = q - MID;
        return -lerp(ROUND(s, depth), FLUTED(s, depth), smoothstep(a, 14, 20));
      },
    ),
    barrel([FILL.a, FILL.q, 22], [FILL.a, FILL.q, FILL.h], 4.9, 0.3),
  ),
  barrel([FIX.a, FIX.q, FIX.h], [FIX.a, FIX.q, 40], 2.1, 0.1),
);

/* Rear half of the clamp */

const CLAMP = polygonField([
  ...smooth(
    [
      [0, 20],
      [-4, 19.2],
      [-8, 16.6],
      [-11.6, 11],
      [-13.9, 5],
      [-14.6, 0],
      [-14, -5],
      [-12.4, -11],
    ],
    36,
  ),
  [-9.6, -20.6],
  [-9, -21.8],
  [-2.8, -21.3],
  [-2.4, -20],
  [-3.9, -10.4],
  [-4, 0],
  [-6, 10],
  [-5.8, 12.2],
  [-3, 13],
  [2, 13.2],
  [8, 11],
  [8.2, 13],
  [6, 17.6],
  [3.4, 19.5],
]);
const REAR = polygonField(
  both([
    [9.3, 40],
    [9.2, 16],
    [8.4, 8],
    [7.2, 0],
    [6.2, -8],
    [5.8, -15.5],
    [5.2, -18.2],
    [3.9, -20.3],
    [2.2, -21.6],
    [0.3, -22],
  ]),
);
/** Rounded slot, seen from the rear */
const SLOT = polygonField(
  both([
    [0.1, 12],
    [1.4, 11.4],
    [2, 10],
    [2, -3],
    [1.4, -4.4],
    [0.1, -5],
  ]),
);
const clamp = carve(
  0.3,
  within(
    0.7,
    across(CLAMP, -12, 12, 0.2),
    upright(REAR, -30, 30, 0.2),
    (x, _y, z) => Math.min(Math.abs(x) - 4, z - 16.3),
  ),
  bore,
  // Beside its tongue, which is between the ears
  ...[1, -1].map((s) => box([9 * s, 3.4, 14], [5, 9, 12], 0.3)),
  // Its edges slope outside
  (x, y, z) => {
    const out = Math.max(0, Math.hypot(y, z) - 12.6);
    return Math.max(-SLOT(x, z) - 0.6 * out, y);
  },
  barrel(onBolt(-9), onBolt(4.6), 4.5, 0.1),
  barrel(onBolt(-9), onBolt(20), 2.6, 0.1),
);

/* Lever: a hollow base between the plates, then a blade for two fingers */

const FRONT: Points = [
  [66.9, 74],
  [65.2, 76.8],
  [62.6, 75.2],
  [60.6, 71.6],
  [59.6, 67],
  [57, 63.9],
  [52, 61.6],
  [45, 60],
  [36, 57],
  [30, 55.3],
  [25.5, 55.1],
  [20, 56.6],
  [12, 60.6],
  [5, 63.4],
  [-2.4, 64.3],
];
const BACK: Points = [
  [7.2, 49],
  [9.5, 51],
  [13, 51.2],
  [17.5, 49.6],
  [21.5, 48.3],
  [27, 48.2],
  [35, 50.2],
  [43, 53],
  [50, 55.5],
  [55.4, 58],
  [59.6, 61.6],
  [63.7, 66],
  [66.2, 70.4],
];
const LEVER = polygonField([
  ...smooth([...BACK, ...FRONT], 90),
  [-4, 63.4],
  [-5.2, 61.8],
  ...smooth(
    [
      [-10.6, 57.4],
      [-12, 54.6],
      [-12.3, 51],
      [-11, 47.4],
      [-8, 45.2],
    ],
    12,
  ),
  [-6.4, 41],
  [-4.5, 36],
  [-1.8, 32.8],
  [0.8, 31.8],
  [3.4, 33],
  [5.6, 36],
  [5.7, 45],
]);
/** Behind its rear edge */
const BEHIND = polygonField([
  ...smooth(BACK, 50),
  [69, 77],
  [120, 77],
  [120, -20],
  [0, -20],
]);
/** Where the hollow of the base ends, behind its front wall */
const HOLLOW = polygonField([
  [-5, 64.6],
  [-1.4, 62],
  [2, 58.8],
  [6, 53.6],
  [8.4, 50],
  [14, 40],
  [14, 20],
  [-30, 20],
  [-30, 66],
]);
/** Half of its height */
const tall = (x: number) =>
  6.5 -
  1.55 * smoothstep(x, 9, 13.5) +
  1.35 * smoothstep(x, 19, 28) +
  0.4 * smoothstep(x, 58, 65);
const lever: Solid = carve(
  0.8,
  (x, y, z) => {
    // Round in front, where the fingers pull
    const depth = -BEHIND(x, y);
    const round = smoothstep(depth, 1.2, 4.2) * smoothstep(x, -6, 2);
    const r = lerp(0.6, 4.6, round * smoothstep(y, 44, 52));
    const h = Math.abs(z - MIDDLE) - tall(x) + r;
    return corner(r - LEVER(x, y), h) - r;
  },
  (x, y, z) => {
    const r = 4.4;
    return corner(r - HOLLOW(x, y), Math.abs(z - MIDDLE) - 4.95 + r) - r;
  },
  // The blade is hollow behind, all along
  (x, y, z) => {
    const ends = 3 * (1 - smoothstep(x, 21, 31)) + 4 * smoothstep(y, 68, 74);
    const deep = 4 + ends + 0.9 * smoothstep(x, 52, 60);
    return Math.max(Math.hypot(deep - BEHIND(x, y), z - MIDDLE) - 6.5, 20 - x);
  },
  barrel([...PIVOT, -20], [...PIVOT, 30], 2.6, 0.1),
);

/** Cam inside of the lever, which pushes the piston */
const CAM = polygonField([
  ...smooth(
    [
      [7, 50.3],
      [10.4, 45.2],
      [9, 39],
      [9.2, 33],
      [7.8, 26.4],
      [5, 23],
      [3, 24],
      [4.8, 28],
      [4.2, 32],
      [1.8, 33.8],
      [-4, 34],
    ],
    40,
  ),
  [-9.4, 37],
  [0, 45],
  [-0.4, 46.4],
]);

/** Knob which sets the reach: from its axis in the lever, outwards */
const REACH = v3(-4, 54.7, MIDDLE);
const KNOB = new THREE.Matrix4()
  .makeBasis(
    v3(0.69, 0.72).normalize(),
    v3(0, 0, 1),
    v3(-0.72, 0.69).normalize(),
  )
  .setPosition(REACH);

/** Round bar with four flutes, from its radius and their depth at a height */
const fluted =
  (
    radius: (z: number) => number,
    depth: (z: number) => number,
    [z0, z1]: [number, number],
    turn: number,
  ): Solid =>
  (x, y, z) => {
    const wave = Math.cos(4 * (Math.atan2(y, x) - turn));
    const side =
      Math.hypot(x, y) -
      radius(z) +
      depth(z) * (1 - smoothstep(wave, -1, 0.45)) ** 1.3;
    const ends = Math.abs(z - (z0 + z1) / 2) - (z1 - z0) / 2;
    return (corner(side + 0.4, ends + 0.4) - 0.4) * 0.85;
  };
const knob = melt(
  0.3,
  fluted(
    (z) =>
      7.1 - 1.1 * (1 - smoothstep(z, 6.4, 8.2)) - 0.3 * smoothstep(z, 11, 12.4),
    () => 1.9,
    [6.6, 12.4],
    0.1,
  ),
  barrel([0, 0, -1], [0, 0, 8], 3.5, 0.2),
);
/** Nut of the hose, whose height goes along the cylinder */
const nut = carve(
  0.3,
  fluted(
    (z) => lerp(6.95, 5.95, smoothstep(z, 73.5, 79.5)),
    (z) => 1 * smoothstep(z, 78.6, 80),
    [62.2, HOSE],
    0.1,
  ),
  barrel([0, 0, 78], [0, 0, 100], 4.1, 0.1),
);

const NAME: Drawing = {
  name: "hydraulic lever name",
  aspect: 4.4,
  draw: (ctx, w, h) => {
    ctx.fillStyle = "#c9cbcd";
    ctx.font = `900 ${0.98 * h}px Arial, Helvetica, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const wide = (0.88 * w) / ctx.measureText("BIKE3D").width;
    ctx.setTransform(wide, 0, -0.3, 1, w / 2 + 0.15 * h, 0.54 * h);
    ctx.fillText("BIKE3D", 0, 0);
  },
};

/** Lever of the right or of the left hand, 1 or -1, whose bar is along x */
function createLever(m: Materials, side: number): THREE.Group {
  const parts = new THREE.Group();
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material) =>
    addMesh(parts, geometry, material);
  /** The axes of the cylinder are mirrored ones */
  const put = (
    geometry: THREE.BufferGeometry,
    matrix: THREE.Matrix4,
    material: THREE.Material,
  ) => {
    mirror(geometry);
    add(geometry.applyMatrix4(matrix.clone().scale(v3(-1, 1, 1))), material);
  };
  add(sculpt(body, [-63, -7, -21, 12, 56, 24], 0.65), m.leverBody);
  for (const boss of bosses)
    add(sculpt(boss, [-5, 32, -6, 7, 45, 15], 0.7), m.leverBody);
  put(sculpt(cap, [-6, -8, 7, 63, 9, 33], 0.55), RESERVOIR, m.brushed);
  add(sculpt(clamp, [-11, -16, -24, 11, 10, 22], 0.7), m.leverBody);
  add(sculpt(lever, [-14, 30, -4, 69, 79, 13], 0.65), m.leverBlade);
  add(
    sculpt(slab(CAM, 0.6, 8.3, 0.9), [-11, 21, -1, 13, 52, 10], 0.7),
    m.leverBody,
  );
  const pushed = melt(
    0.2,
    barrel([-3.5, -0.6, MIDDLE], [5, -0.6, MIDDLE], 3.4, 0.4),
    barrel([4, -0.6, MIDDLE], [16, -0.6, MIDDLE], 2.9, 0.2),
  );
  put(sculpt(pushed, [-5, -5, 0, 17, 4, 9], 0.7), CYLINDER, m.polished);
  put(sculpt(knob, [-9, -9, -2, 9, 9, 14], 0.55), KNOB, m.black);
  // Its nut goes through both sides of the lever
  put(
    sculpt(box([0, 0, 0], [3.8, 6.65, 1.7], 0.2), [-5, -8, -3, 5, 8, 3], 0.5),
    KNOB,
    m.polished,
  );
  const hose = new THREE.Matrix4()
    .makeBasis(v3(0, 1), v3(0, 0, 1), v3(1))
    .setPosition(0, 0.2, 0)
    .premultiply(CYLINDER);
  put(sculpt(nut, [-8, -8, 61, 8, 8, 87], 0.75), hose, m.black);

  const up = v3(0, 0, 1);
  const lean = v3(0, 0, 1).transformDirection(RESERVOIR);
  const on = ({ a, q, h }: typeof FILL) => v3(a, q, h).applyMatrix4(RESERVOIR);
  const turned = (
    profile: Points,
    at: THREE.Vector3,
    axis: THREE.Vector3,
    material: THREE.Material,
  ) => add(aligned(lathe(profile, 36), at, axis), material);
  // Screws of the reservoir
  turned(
    [
      [0, 0],
      [4.75, 0],
      [4.75, 0.7],
      [4.4, 1.05],
      [1.4, 1.35],
      [1.3, 0.3],
      [0, 0.3],
    ],
    on(FILL),
    lean,
    m.black,
  );
  addSocketHead(
    parts,
    on({ ...FIX, h: FIX.h + 0.9 }),
    lean,
    [1.7, 1],
    [m.black, m.pit],
  );
  // Two small holes in the bleed port
  const port = v3(-11.6, 0, 9.3).transformDirection(CYLINDER);
  for (const s of [1, -1])
    turned(
      [
        [0, -0.5],
        [0.45, -0.5],
        [0.45, 0.04],
        [0, 0.04],
      ],
      v3(6.4, 6.2 + 1.5 * s, 19.2).applyMatrix4(CYLINDER),
      port,
      m.pit,
    );
  // Pivot of the lever
  const pivot = (z: number) => v3(...PIVOT, z);
  add(sweep(line(pivot(-6.5), pivot(15.4)), 2.5, { sides: 28 }), m.polished);
  const button = (r: number): Points => [
    [0, 0],
    [r, 0],
    [r, 0.7],
    [r - 0.4, 1.1],
    [0, 1.2],
  ];
  turned(button(2.4), pivot(15.4), up, m.polished);
  turned(button(3.5), pivot(-6.7), up.clone().negate(), m.polished);
  // Pin of the hinge, then bolt of the clamp
  const pin = (x: number) => v3(x, ...HINGE);
  add(sweep(line(pin(-9.6), pin(9.6)), 1.5, { sides: 20 }), m.polished);
  for (const s of [1, -1])
    turned(
      [
        [0, 0],
        [1.5, 0],
        [0, 0.05],
      ],
      pin(9.58 * s),
      v3(s),
      m.polished,
    );
  const thread: Points = [[0, 4]];
  for (let d = 4; d <= 25; d += 0.4)
    thread.push([2.5 - 0.35 * (Math.round(d / 0.4) % 2), d]);
  thread.push([0, 25]);
  turned(thread, BOLT[0].clone(), along, m.polished);
  addSocketHead(
    parts,
    BOLT[0].clone().addScaledVector(along, 4.4),
    along.clone().negate(),
    [4.1, 4.4],
    [m.polished, m.black],
  );

  mergeMeshes(parts);
  if (side < 0)
    for (const { geometry } of parts.children as THREE.Mesh[]) mirror(geometry);

  // On the cap, not mirrored: read from the front of the bike
  parts.add(
    artwork(
      NAME,
      (x, y) => {
        const [a, q] = [31.5 + side * x, MID + 0.4 - y];
        let h = 34;
        for (let i = 0; i < 40; i++) h -= cap(a, q, h);
        const p = v3(a, q, h + 0.07).applyMatrix4(RESERVOIR);
        return p.setX(side * p.x);
      },
      5.9,
    ),
  );
  return parts;
}

export const HYDRAULIC_LEVER: LeverKind = {
  create: createLever,
  outlet: HOSE_OUTLET,
};
