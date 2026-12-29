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
import { type Field, v3 } from "../shapes.ts";
import { addMesh, aligned, lathe, line, mergeMeshes, sweep } from "../tubes.ts";
import { mirror } from "./levers.ts";

/*
 * Shifter with two levers under a flat bar, for a derailleur with a cable,
 * shaped after the Shimano Alivio SL-M430. The points were measured on pictures
 * whose cameras were found from the same corners seen on ten of them. x:
 * outwards along the bar, y: ahead of it, z: upwards; the axis of the bar goes
 * through the origin, and the clamp starts at x = 0.
 */

type Points = [x: number, y: number][];

const { smoothstep, lerp } = THREE.MathUtils;

/** Outer end of the clamp */
export const SHIFTER_CLAMP = 15;

/** Value at x of a line through points, sorted by x */
const along =
  (points: Points) =>
  (x: number): number => {
    const i = points.findIndex(([px]) => px > x);
    if (i === 0) return points[0][1];
    if (i < 0) return points[points.length - 1][1];
    const [[ax, ay], [bx, by]] = [points[i - 1], points[i]];
    return lerp(ay, by, smoothstep(x, ax, bx));
  };

/** What is inside of all of them; k: size of the rounded edges */
const within =
  (k: number, ...solids: Solid[]): Solid =>
  (x, y, z) => {
    let d = solids[0](x, y, z);
    for (let i = 1; i < solids.length; i++) {
      const e = solids[i](x, y, z);
      const h = Math.max(k - Math.abs(d - e), 0) / k;
      d = Math.max(d, e) + (h * h * k) / 4;
    }
    return d;
  };

/**
 * Sloping side of a flat part, from a height at its edge, which goes from a to b
 * with the part on its right, to another one further inside
 */
function bevel(
  [ax, ay]: Points[number],
  [bx, by]: Points[number],
  edge: number,
  inset: number,
  inner: number,
): Solid {
  const length = Math.hypot(bx - ax, by - ay);
  const [nx, ny] = [(by - ay) / length, (ax - bx) / length];
  const up = Math.sign(inner - edge);
  const rise = Math.abs(inner - edge);
  const size = Math.hypot(rise, inset);
  return (x, y, z) =>
    (up * (z - edge) * inset - rise * ((x - ax) * nx + (y - ay) * ny)) / size;
}

/* Upper shell: a flat part ahead, and an arm above the bar with the display */

const A: Points[number] = [-6.8, 69.1];
const B: Points[number] = [15.3, 58];
const C: Points[number] = [15.1, 46.3];
const D: Points[number] = [2.3, 36.6];
const PORT: Points = [
  [-46.2, 32.7],
  [-43.3, 47.2],
  [-40.4, 47],
];
const GAP = -0.4;
/** Height of its flat part */
const TOP = -0.9;
const PLAN = polygonField(
  [...PORT, A, B, C, D, [GAP, 30], [GAP, 22.9], [-38, 22.9], [-38.7, 30.6]],
  0,
);
/** Joint between both shells */
const joint = (y: number) => -10.2 + 0.07 * (y - 23);

/** Side of the arm, y and z */
const ARM = polygonField([
  [31, -2],
  [14.7, 15.9],
  [11.5, 17.9],
  [6.8, 19],
  [-11, 18.9],
  [-14.2, 15],
  [1.6, 15.1],
  [6.2, 13.7],
  [11.6, 7.8],
  [18.3, -0.5],
  [22, -6],
  [22.9, -9],
  [30, -9],
]);
const LEFT = -37.6;
const SCREWS: [x: number, y: number, z: number][] = [
  [-27.4, 49, -2.2],
  [-4.6, 25.2, -1.9],
];

const arm: Solid = within(
  1,
  (x, y, z) =>
    corner(
      0.6 - ARM(y, z),
      Math.abs(x - (LEFT + GAP) / 2) - (GAP - LEFT) / 2 + 0.6,
    ) - 0.6,
  // Sloping side towards the stem, along the arm then around the display
  (x, y, z) =>
    (0.736 * (y - 30.8) + 0.677 * (z + 1.6) - 0.31 * (x + 25.6)) / 1.05,
  (x, _y, z) => 0.77 * (-x - 34) + 0.64 * (z - 19),
  (x, y) => 0.6 * (-x - 34.6) + 0.8 * (-y - 11.4),
);

const upper: Solid = carve(
  0.4,
  within(
    0.5,
    melt(
      2.2,
      within(
        0.8,
        slab(PLAN, -14, TOP, 0.5),
        bevel(PORT[2], A, -4, 4.4, TOP),
        bevel(A, B, -4, 9.4, TOP),
        bevel(B, C, -4, 4.2, TOP),
        bevel(C, D, -4, 4.4, TOP),
      ),
      arm,
    ),
    (_x, y, z) => joint(y) + 0.12 - z,
  ),
  barrel([-27.4, 49, -2.4], [-27.4, 49, 12], 2.9, 0.2),
  // The hole goes down into the slope
  barrel([-4.6, 25.2, -2.2], [-4.6, 23.4, 26], 3.4, 0.3),
);

/* Lower shell */

const LOW = polygonField(
  [
    [-47.3, 31],
    [-44, 46.9],
    [-41, 46.6],
    [-7, 69.2],
    [15.6, 58.4],
    [17, 55.4],
    [16.4, 44.4],
    [2.6, 24],
    [2.6, 20.8],
    [GAP, 20.8],
    [GAP, 22.9],
    [-37.4, 22.9],
    [-37.2, 27.4],
  ],
  0,
);
const lower: Solid = within(
  0.5,
  slab(LOW, -20.2, 0, 0.5),
  bevel([-41, 46.6], [-7, 69.2], -14, 1.6, -20.2),
  bevel([-7, 69.2], [15.6, 58.4], -12.4, 5, -20.2),
  bevel([17, 55.4], [16.4, 44.4], -12.4, 5, -20.2),
  bevel([16.4, 44.4], [2.6, 24], -13.4, 3, -20.2),
  (_x, y, z) => z - joint(y) + 0.12,
);

/* Clamp, with the plate beside the shells, and the arm which holds them */

const PLATE = polygonField([
  [31.5, -4.6],
  [27.4, 1.3],
  [11.3, 18.2],
  [6.8, 19.6],
  [-9.5, 19.4],
  [-13.6, 9],
  [-13, -4],
  [10, -9.6],
  [22, -9.9],
  [31.5, -7.9],
]);
const HOLDER = polygonField([
  [46, -2.7],
  [20.5, -2.1],
  [14, 3],
  [8, -6],
  [12, -10.2],
  [27.5, -9.9],
  [31.5, -7.9],
  [46, -7.2],
]);
/** Shape of the side, y and z, between two places along the bar */
const across = (field: Field, x0: number, x1: number, r: number): Solid => {
  const flat = slab(field, x0, x1, r);
  return (x, y, z) => flat(y, z, x);
};
/** The same from x and z, along y */
const upright = (field: Field, y0: number, y1: number, r: number): Solid => {
  const flat = slab(field, y0, y1, r);
  return (x, y, z) => flat(x, z, y);
};
const LOBE = polygonField([
  [0.2, 0],
  [0.2, -15.4],
  [2.4, -20.2],
  [5.6, -22],
  [9.6, -22],
  [12.8, -20.2],
  [15, -15.4],
  [15, 0],
]);
const LOBES = polygonField([
  [-14, -4],
  [-10.4, -12.3],
  [-6.6, -22],
  [10.2, -22],
  [13.4, -10],
  [14, -4],
]);
const BOLT = { x: 7.8, z: -15.4 };
const holder: Solid = carve(
  0.4,
  within(
    0.8,
    melt(
      5,
      across(PLATE, 0.2, 3.4, 0.4),
      melt(
        3,
        barrel([0.2, 0, 0.4], [SHIFTER_CLAMP, 0, 0.4], 15.6, 0.5),
        across(HOLDER, 2, 14, 0.8),
        // Both ends of the clamp, round below
        within(0.8, upright(LOBE, -14, 16, 0.4), across(LOBES, 0.2, 15, 0.6)),
      ),
    ),
    (x) => 0.2 - x,
  ),
  barrel([-30, 0, 0], [40, 0, 0], 11.2, 0.1),
  box([0, 1.2, -20], [40, 1.8, 14], 0.3),
);

/* Main lever, pushed by the thumb: a round cover below the lower shell, then a
 * flat lever with a rib along the side of the rider */

const HUB = [-6.8, 44.6] as const;
const COVER = 17.8;
const cover: Solid = (x, y, z) => {
  const r = Math.hypot(x - HUB[0], y - HUB[1]);
  const dome = 4.7 * (1 - smoothstep(r, 2, 17));
  const low = -23 - 0.05 * (45 - y) - dome;
  return (corner(r - COVER + 0.7, 0.9 * (low - z) + 0.7, z + 19) - 0.7) * 0.95;
};
/** From the cover to its tip, first on the side of the bar's end */
const LEVER = polygonField([
  [-4, 46],
  [10.6, 41],
  [13.1, 38.1],
  [16.5, 33.4],
  [20.3, 30.2],
  [29, 21.9],
  [40.1, 12.7],
  [53, 1.6],
  [53.2, 0],
  [51.6, -1.8],
  [49.6, -2.6],
  [46.2, -2.8],
  [39.6, -1.1],
  [34, 0.8],
  [30.2, 2.8],
  [23.6, 7.4],
  [18.6, 11],
  [15.5, 13.8],
  [14.1, 16.8],
  [12.5, 20.2],
  [8.7, 22.8],
  [2.4, 25.1],
  [-8, 30],
]);
/** Its rib, towards the rider; it starts higher than it does below */
const rib = (start: Points): Field =>
  polygonField([
    ...start,
    [31.8, 10.4],
    [38.6, 5.4],
    [43.6, 3.7],
    [54, 1.1],
    [54, -6],
    [30, -6],
    [8, 14],
  ]);
const RIB_BELOW = rib([
  [16.4, 15],
  [21.3, 19.6],
  [23.8, 16.6],
]);
const RIB_ABOVE = rib([[27, 14.2]]);
const ribTop = along([
  [22, -18.2],
  [35, -13.8],
  [44, -12.6],
  [50, -14],
  [54, -17.6],
]);
const ribBottom = along([
  [8, -24],
  [18, -24.2],
  [30, -25.4],
  [44, -25.8],
  [50, -24.6],
  [54, -21],
]);
const between =
  (field: Field, low: (x: number) => number, high: (x: number) => number) =>
  (r: number): Solid =>
  (x, y, z) =>
    (corner(
      r - field(x, y),
      0.95 * (z - high(x)) + r,
      0.95 * (low(x) - z) + r,
    ) -
      r) *
    0.95;
const main: Solid = carve(
  0.3,
  melt(
    0.6,
    cover,
    within(
      0.8,
      melt(
        2.6,
        // Thinner once it is out of the cover
        between(
          LEVER,
          (x) => lerp(-24.4, -22, smoothstep(x, 16, 23)),
          (x) => lerp(-19.4, -18.2, smoothstep(x, 10, 18)),
        )(0.7),
        between(RIB_BELOW, ribBottom, () => -19)(0.7),
        between(RIB_ABOVE, () => -21, ribTop)(0.7),
      ),
      (x, y) => 0.2 - LEVER(x, y),
    ),
  ),
  barrel([29.9, 15.8, -26], [29.9, 15.8, -10], 0.65, 0.1),
  // Screws
  barrel([-15.9, 57.2, -30], [-15.9, 57.2, -23], 1.5, 0.1),
  // Joint between the cover and the lever, only below
  placed(
    new THREE.Matrix4()
      .makeRotationZ(Math.atan2(12.8, 11.2))
      .setPosition(7.6, 31.8, -25.2),
    box([0, 0, 0], [12, 0.15, 1], 0.05),
  ),
);

/* Second lever, for the other way: a metal strip with a plastic end */

/** Points of its upper side, of which the first ones go around it */
const TOPS: [x: number, y: number, z: number][] = [
  [19.8, 36.4, -12.3],
  [28.4, 40.2, -11.8],
  [37, 43.7, -10.8],
  [42.4, 46, -10.2],
  [49.2, 48.5, -9.6],
  [62.1, 47.6, -9.2],
  [68.6, 49.7, -9],
  [70, 47.1, -9],
  [66.3, 41.1, -8],
  [61.1, 36.5, -6.2],
  [56.9, 33.3, -4.8],
  [51.4, 29.5, -4],
  [48.4, 28.9, -5.2],
  [44.7, 28.6, -7.5],
  [39.5, 27.3, -9],
  [33.9, 31.1, -10.5],
  [17.6, 25.2, -12.3],
  [39.5, 36.8, -10.3],
  [45.3, 36.7, -6.7],
  [50.1, 42.2, -6.6],
  [62.9, 43.5, -7.6],
  [52.1, 33, -3.5],
  [43.1, 32.6, -9.8],
  [52.4, 37.9, -7],
];
/** Its facets: a ridge along the front, and two hollows for the finger */
const FACETS = [
  [0, 1, 16],
  [1, 15, 16],
  [1, 2, 15],
  [2, 17, 15],
  [2, 3, 17],
  [3, 18, 17],
  [3, 4, 18],
  [4, 19, 18],
  [4, 5, 19],
  [5, 20, 19],
  [5, 6, 20],
  [6, 7, 20],
  [7, 8, 20],
  [8, 9, 20],
  [9, 10, 20],
  [10, 21, 20],
  [10, 11, 21],
  [18, 19, 23],
  [19, 20, 23],
  [20, 21, 23],
  [21, 18, 23],
  [15, 17, 22],
  [17, 18, 22],
  [18, 21, 22],
  [21, 11, 22],
  [11, 12, 22],
  [12, 13, 22],
  [13, 14, 22],
  [14, 15, 22],
].map((corners) => {
  const [a, b, c] = corners.map((i) => TOPS[i]);
  const area = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
  return { a, b, c, area };
});
const SOFT = [
  [0, 0],
  ...Array.from({ length: 6 }, (_, i) => [
    1.1 * Math.cos((i * Math.PI) / 3),
    1.1 * Math.sin((i * Math.PI) / 3),
  ]),
];
/** Height of the facets, at a place or next to it */
function facetTop(x: number, y: number): number {
  let [best, height] = [Infinity, 0];
  for (const { a, b, c, area } of FACETS) {
    const v = ((x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y - a[1])) / area;
    const w = ((b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1])) / area;
    if (v >= 0 && w >= 0 && v + w <= 1)
      return a[2] + v * (b[2] - a[2]) + w * (c[2] - a[2]);
  }
  // Around them: at the nearest point of the outline
  for (let i = 0; i < 17; i++) {
    const [a, b] = [TOPS[i], TOPS[(i + 1) % 17]];
    const [ex, ey] = [b[0] - a[0], b[1] - a[1]];
    const t = THREE.MathUtils.clamp(
      ((x - a[0]) * ex + (y - a[1]) * ey) / (ex * ex + ey * ey),
      0,
      1,
    );
    const far = Math.hypot(x - a[0] - t * ex, y - a[1] - t * ey);
    if (far < best) {
      best = far;
      height = lerp(a[2], b[2], t);
    }
  }
  return height;
}
const RELEASE = polygonField(
  [
    ...TOPS.slice(0, 6).map(([x, y]): [number, number] => [x, y]),
    [66, 48.8],
    [68.2, 49.5],
    [69.5, 48.8],
    [69.6, 46.9],
    [68.4, 44],
    ...TOPS.slice(8, 14).map(([x, y]): [number, number] => [x, y]),
    [42.2, 27.6],
    [39.8, 27.1],
    [37.4, 27.6],
    [35.6, 29],
    [34.2, 31.2],
    [31.4, 30.6],
    [17.5, 25.2],
    [15.7, 26.9],
    [18.4, 30.4],
  ],
  0,
);
const releaseLow = along([
  [18, -17.8],
  [31, -17.6],
  [43, -16],
  [55, -14.4],
  [69, -14.6],
]);
const release: Solid = (x, y, z) => {
  const side = RELEASE(x, y);
  const low = releaseLow(x) - z;
  // Far from the surface, or below it
  if (side < -3 || z > 0 || low > 3) return Math.max(-side, z, low);
  // Soft edges between the facets
  let top = 0;
  for (const [dx, dy] of SOFT) top += facetTop(x + dx, y + dy) / SOFT.length;
  return (corner(1.2 - side, 0.8 * (z - top) + 1.2, low + 1.2) - 1.2) * 0.9;
};

/* Adjuster of the cable */

/** Axis of the adjuster, from the shell */
const OUT = v3(-0.98, 0.19, -0.03).normalize();
const NECK = v3(-45, 38.1, -10.3);
const KNOB = 16.6;
/** Where the housing goes in, and its direction */
export const SHIFTER_CABLE = {
  point: NECK.clone().addScaledVector(OUT, KNOB - 1),
  direction: OUT,
};
/** Star with four points, larger next to the shell */
const star =
  (radius: (z: number) => number, z0: number, z1: number, r = 0.5): Solid =>
  (x, y, z) => {
    const a = Math.atan2(y, x) - Math.PI / 4;
    const q = Math.abs(a - (Math.PI / 2) * Math.round(a / (Math.PI / 2)));
    const size = Math.hypot(x, y);
    const [u, v] = [size * Math.cos(q), size * Math.sin(q)];
    const R = radius(z);
    // Points with flat ends, then sides which come back towards the middle
    const side = Math.max(u - R, 0.417 * (u - R) + 0.909 * (v - 0.17 * R));
    const ends = Math.abs(z - (z0 + z1) / 2) - (z1 - z0) / 2;
    return (corner(side + r, ends + r) - r) * 0.85;
  };
const knob: Solid = carve(
  0.3,
  melt(
    0.4,
    star(
      along([
        [6.6, 8.8],
        [10.6, 7],
        [16.6, 6.5],
      ]),
      4.6,
      KNOB,
    ),
    // Nut which locks it
    star(() => 6.8, 2, 3.6, 0.4),
    barrel([0, 0, -1], [0, 0, 6], 4.4, 0.3),
    barrel([0, 0, 5], [0, 0, KNOB + 0.4], 2.5, 0.2),
  ),
  barrel([0, 0, KNOB - 5], [0, 0, KNOB + 4], 1.6, 0.1),
);

/* Drawings */

const INK = "#d6d8d6";
const NAME: Drawing = {
  name: "shifter name",
  aspect: 4.2,
  draw: (ctx, w, h) => {
    ctx.fillStyle = INK;
    ctx.textBaseline = "alphabetic";
    const put = (
      text: string,
      x: number,
      y: number,
      size: number,
      width: number,
    ) => {
      ctx.font = `bold ${size}px Arial, Helvetica, sans-serif`;
      const wide = width / ctx.measureText(text).width;
      ctx.setTransform(wide, 0, -0.32, 1, x, y);
      ctx.textAlign = "left";
      ctx.fillText(text, 0, 0);
    };
    put("TRIGGER", 0.04 * w, 0.92 * h, 0.78 * h, 0.9 * w);
    put("BIKE3D", 0.5 * w, 0.3 * h, 0.38 * h, 0.44 * w);
  },
};

/** Window of the display: the first and the last gear, and a red mark */
const windows = (gears: number, side: number): Drawing => ({
  name: `shifter display ${gears} ${side}`,
  aspect: 1.9,
  draw: (ctx, w, h) => {
    ctx.fillStyle = "#211f1d";
    ctx.fillRect(0, 0, w, h);
    const cells: [number, number][] = [
      [0.05, 0.34],
      [0.36, 0.63],
      [0.65, 0.94],
    ];
    const mark = side > 0 ? 0.68 : 0.22;
    for (const [i, [a, b]] of cells.entries()) {
      ctx.beginPath();
      ctx.roundRect(a * w, 0.16 * h, (b - a) * w, 0.62 * h, 0.09 * h);
      ctx.fillStyle = "#34332f";
      ctx.fill();
      if (i === (side > 0 ? 2 : 0)) {
        ctx.fillStyle = "#a01a1e";
        ctx.fillRect(mark * w, 0.19 * h, 0.09 * w, 0.34 * h);
      }
      ctx.strokeStyle = "#6b6a66";
      ctx.lineWidth = 0.012 * h;
      ctx.stroke();
    }
    ctx.fillStyle = "#a9acab";
    ctx.font = `bold ${0.34 * h}px Arial, Helvetica, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const [first, last] = side > 0 ? [gears, 1] : [1, gears];
    ctx.fillText(String(first), 0.13 * w, 0.48 * h);
    ctx.fillText(String(last), 0.87 * w, 0.48 * h);
  },
});

/** Oval badge with the number of gears */
const badge = (gears: number): Drawing => ({
  name: `shifter badge ${gears}`,
  aspect: 1.6,
  draw: (ctx, w, h) => {
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.ellipse(w / 2, h / 2, 0.48 * w, 0.46 * h, 0, 0, 2 * Math.PI);
    ctx.ellipse(w / 2, 0.53 * h, 0.37 * w, 0.29 * h, 0, 0, 2 * Math.PI, true);
    ctx.fill();
    ctx.font = `italic 900 ${0.6 * h}px Arial, Helvetica, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(gears), w / 2, 0.55 * h);
  },
});

/** Top of the window */
const PANE = 19.2;
const PANEL = polygonField([
  [-30.6, 6.4],
  [-29, 7],
  [-3.6, 5.2],
  [-2.4, 4],
  [-2.4, -7.2],
  [-3.2, -8.2],
  [-29.6, -8.2],
  [-30.8, -7.2],
]);

/** Cross-head screw, whose head is at a point and looks along an axis */
function addScrew(
  group: THREE.Object3D,
  m: Materials,
  at: THREE.Vector3,
  axis: THREE.Vector3,
  radius: number,
): void {
  const head: Points = [
    [0, -2.4],
    [radius, -2.4],
    [radius, -0.5],
    [0.8 * radius, -0.1],
    [0, 0.1],
  ];
  addMesh(group, aligned(lathe(head, 28), at.clone(), axis), m.steel);
  const across = Math.abs(axis.z) > 0.9 ? v3(1, 1) : v3(1, 0, 0);
  across.addScaledVector(axis, -across.dot(axis)).normalize();
  const other = across.clone().cross(axis);
  for (const dir of [across, other]) {
    const ends = [-1, 1].map((s) =>
      at
        .clone()
        .addScaledVector(dir, 0.62 * s * radius)
        .addScaledVector(axis, -0.06),
    );
    addMesh(
      group,
      sweep(line(ends[0], ends[1]), 0.2 * radius, { sides: 8 }),
      m.pit,
    );
  }
}

/** Head or nut with six sides around an axis */
const hexagon = (radius: number, z0: number, z1: number): Solid =>
  slab(
    polygonField(
      Array.from({ length: 6 }, (_, i): [number, number] => [
        radius * Math.cos((i * Math.PI) / 3),
        radius * Math.sin((i * Math.PI) / 3),
      ]),
    ),
    z0,
    z1,
    0.35,
  );

/** Shifter of the right or of the left hand, 1 or -1, whose bar is along x */
export function createShifter(
  m: Materials,
  side: number,
  /** Written on its display */
  gears: number,
  /** Turns the main lever around its pivot, rad, 0: as on the pictures */
  pushed = 0,
): THREE.Group {
  const parts = new THREE.Group();
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material) =>
    addMesh(parts, geometry, material);
  add(sculpt(upper, [-49, -16, -12, 18, 71, 22], 0.6), m.shifter);
  add(sculpt(lower, [-49, 19, -22, 19, 71, -5], 0.6), m.shifter);
  add(sculpt(holder, [-1, -18, -23, 17, 48, 22], 0.5), m.shifter);
  const lever = new THREE.Group();
  addMesh(lever, sculpt(main, [-26, -5, -31, 56, 64, -10], 0.6), m.shifter);
  add(sculpt(release, [14, 23, -20, 72, 52, 0], 0.5), m.shifter);
  add(
    aligned(
      sculpt(knob, [-9, -9, -2, 9, 9, 17], 0.45),
      NECK.clone(),
      OUT.clone(),
    ),
    m.shifter,
  );
  add(
    sculpt(slab(PANEL, 18, PANE, 0.3), [-32, -10, 18, -1, 9, 21], 0.5),
    m.shifter,
  );

  // Strip of the second lever, from inside of the shell
  add(
    sculpt(
      slab(
        polygonField([
          [9, 40],
          [9, 27],
          [22, 28.4],
          [22, 34.4],
          [14, 35],
        ]),
        -16,
        -13.4,
        0.3,
      ),
      [0, 24, -18, 24, 43, -12],
      0.6,
    ),
    m.steel,
  );

  add(
    sculpt(
      box([6, 33, -15], [6.4, 8, 3.2], 0.6),
      [-1, 24, -19, 13, 42, -11],
      0.6,
    ),
    m.shifter,
  );

  // Bolt of the clamp, from its head behind to its nut
  const rear = v3(0, -1);
  const bolt = (y: number) => v3(BOLT.x, y, BOLT.z);
  add(
    aligned(
      sculpt(
        carve(0.2, barrel([0, 0, 0], [0, 0, 5], 4.3, 0.9), hexagon(2.9, 2, 9)),
        [-5, -5, -1, 5, 5, 6],
        0.4,
      ),
      bolt(-9.4),
      rear,
    ),
    m.polished,
  );
  const thread: Points = [[0, 0]];
  for (let d = 0; d <= 25; d += 0.5)
    thread.push([2.5 - 0.35 * (Math.round(2 * d) % 2), d]);
  thread.push([0, 25]);
  add(aligned(lathe(thread, 20), bolt(17.4), rear), m.polished);
  add(
    aligned(
      sculpt(hexagon(4.6, 0, 3.6), [-6, -6, -1, 6, 6, 5], 0.4),
      bolt(15.8),
      rear,
    ),
    m.polished,
  );

  const [up, down] = [v3(0, 0, 1), v3(0, 0, -1)];
  for (const [x, y, z] of SCREWS) addScrew(parts, m, v3(x, y, z), up, 2.3);
  addScrew(lever, m, v3(-15.9, 57.2, -23.1), down, 1.3);
  addScrew(lever, m, v3(7.6, 31.3, -24.7), down, 1.4);
  addScrew(parts, m, v3(-2.6, 24.4, -20.5), down, 1.3);
  for (const x of [-33, -4.6]) addScrew(parts, m, v3(x, 3, 14.2), down, 1.3);

  const pivot = v3(...HUB);
  for (const mesh of [...lever.children]) {
    mesh.rotation.z = pushed;
    mesh.position.copy(pivot).sub(pivot.clone().applyEuler(mesh.rotation));
    parts.add(mesh);
  }
  mergeMeshes(parts);
  if (side < 0)
    for (const { geometry } of parts.children as THREE.Mesh[]) mirror(geometry);
  addMarks(parts, side, gears);
  return parts;
}

/** Drawings which are not mirrored; side 1: right shifter */
function addMarks(group: THREE.Group, side: number, gears: number): void {
  // Read from the front of the bike
  const lean = 0.22;
  const [c, s] = [Math.cos(lean), Math.sin(lean)];
  group.add(
    artwork(
      NAME,
      (a, h) => {
        const x = -25.4 - side * a * c + h * s * side;
        const y = 38.8 + a * s * side - h * c;
        return v3(side * x, y, TOP + 0.08);
      },
      7.8,
    ),
  );
  // Read by the rider
  group.add(
    artwork(
      windows(gears, side),
      (a, h) => v3(side * (-16.6 + side * a), -1 + h, PANE + 0.06),
      13.4,
      26,
    ),
  );
  // On the slope of the arm, read from the front of the bike
  group.add(
    artwork(
      badge(gears),
      (a, h) =>
        v3(side * (-5.2 - side * a), 17.35 - 0.673 * h, 13 + 0.739 * h).add(
          v3(0, 0.12, 0.11),
        ),
      4.2,
    ),
  );
}
