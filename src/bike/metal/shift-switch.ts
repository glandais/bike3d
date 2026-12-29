import * as THREE from "three";
import { type Drawing, artwork } from "../decals.ts";
import type { Materials } from "../materials.ts";
import {
  type Solid,
  barrel,
  box,
  carve,
  melt,
  pill,
  polygonField,
  sculpt,
  slab,
} from "../sculpt.ts";
import { type Field, v3 } from "../shapes.ts";
import { addMesh, aligned, mergeMeshes } from "../tubes.ts";
import { mirror } from "./levers.ts";
import {
  type Points,
  across,
  addScrew,
  bevel,
  curve,
  hexagon,
  upright,
  within,
} from "./shifter-parts.ts";

/*
 * Electric shifter under a flat bar: two paddles in front of buttons, shaped
 * after the Shimano SW-M8150-R. The points were measured on its pictures, which
 * have no perspective, by the crossing of three of them. x: outwards along the
 * bar, y: ahead of it, z: upwards, square to the top of the shell; the axis of
 * the bar goes through the origin, in the middle of the clamp.
 */

/** Half width of its clamp */
export const SWITCH_CLAMP = 5;

/* Metal shell above, in one piece with the clamp */

const SEAM = -20.5;
const TOP = -12;
const CAP = { x: 6.9, y: 35.4 };
const SCREW = { x: -25.5, y: 31.2 };
const SHELL = polygonField(
  [
    [-29.3, 6.2],
    [5.7, 6.2],
    [5.7, 15],
    [13.6, 27.2],
    [14.9, 32],
    [14.8, 37],
    [13, 40.8],
    [9.8, 43],
    [6, 43.4],
    [2, 41.4],
    [-11, 37.8],
    [-20, 35.7],
    [-29.3, 33.5],
  ],
  0,
);
/** Side of the clamp and of its neck, y and z */
const NECK = polygonField([
  ...curve([
    [13.8, 4.2],
    [15.4, -0.7],
    [18.7, -5.8],
    [23.4, -10],
    [29.5, -12.2],
  ]),
  [30, SEAM],
  [0.7, -20.9],
  [0.7, -9],
  [8, -6],
  [12, 2],
]);
const LUG = polygonField([
  [-1.9, -9],
  [-1.9, -20.4],
  [-6.4, -20.4],
  [-7.6, -19.4],
  [-7.8, -13],
  [-9.6, -10.6],
  [-6, -8],
]);
/** Hollow along the front of the neck */
const GROOVE: Points = [
  [15.9, 1.6],
  [17.3, -1.6],
  [20.2, -5.2],
  [24.4, -8.6],
  [28.6, -10.6],
];
const shell: Solid = carve(
  0.5,
  melt(
    2.5,
    melt(
      0.8,
      within(
        1,
        slab(SHELL, SEAM, TOP, 0.4),
        bevel([5.7, 6.2], [-29.3, 6.2], -14.9, 3.8, TOP),
        bevel([13.6, 27.2], [5.7, 15], -17, 3, TOP),
        bevel([-29.3, 33.5], [2, 41.4], -18, 3.2, TOP),
        bevel([-29.3, 6.2], [-29.3, 33.5], -14, 1.2, TOP),
      ),
      barrel([SCREW.x, SCREW.y, SEAM], [SCREW.x, SCREW.y, TOP], 3.9, 0.6),
      barrel([CAP.x, CAP.y, SEAM], [CAP.x, CAP.y, -11.7], 6.7, 0.9),
    ),
    melt(
      1.5,
      barrel([-SWITCH_CLAMP, 0, 0], [SWITCH_CLAMP, 0, 0], 14.4, 1.2),
      across(NECK, -SWITCH_CLAMP, SWITCH_CLAMP, 1),
      box([0, 10, -16], [5.7, 9.3, 4.5], 0.6),
      across(LUG, -SWITCH_CLAMP, SWITCH_CLAMP, 1),
    ),
  ),
  barrel([-30, 0, 0], [30, 0, 0], 11.2, 0.1),
  box([0, -0.6, -16], [9, 1.3, 7], 0.2),
  ...GROOVE.slice(1).map(([y, z], i) => {
    const [by, bz] = GROOVE[i];
    return pill([0, by, bz], [0, y, z], 2);
  }),
  barrel([CAP.x, CAP.y, -14.2], [CAP.x, CAP.y, 0], 4.6, 0.3),
  barrel([SCREW.x, SCREW.y, -13.9], [SCREW.x, SCREW.y, 0], 2.5, 0.3),
  // For the end of the wire
  pill([-26.8, 20, -9.6], [-33, 20, -12.4], 3.2),
);

/* Plastic body below: the electronics, then the arms which hold the paddles */

const BODY_END = -11;
const BODY = polygonField([
  [6.4, -18],
  [6.4, -28.4],
  [9.4, -31.4],
  [31, -31.4],
  [33.8, -28.6],
  [35.6, SEAM],
  [35, -18],
]);
const tapered: Solid = (x, _y, z) => 0.98 * (-29.2 - x) + 0.19 * (SEAM - z);
const below: Solid = (_x, _y, z) => z - SEAM + 0.1;
const side = across(BODY, -31, BODY_END - 0.15, 0.4);
const body = within(
  0.7,
  // Its front follows the shell
  (x, y, z) =>
    side(x, y - 0.18 * (x + 29) * THREE.MathUtils.smoothstep(y, 20, 30), z),
  tapered,
  below,
);
/** Cover of the electronics, which goes around the lower rear edge */
const door = (grown: number): Solid =>
  within(
    0.4,
    (x, y, z) => body(x, y, z) - 0.5,
    box([-18.4, 8, -29], [7 + grown, 11.4 + grown, 7.2 + grown], 0.8),
    (x, _y, z) => 0.78 * (-26.3 - x) + 0.62 * (-25 - z) - grown,
  );
const electronics = melt(0, carve(0.3, body, door(0.45)), door(0));

/** Lower than the front one and behind it */
const REAR = v3(-10.4, -25.3, -9.4);
const FRONT_ARM = polygonField(
  [
    [BODY_END, 9],
    [BODY_END, 36.4],
    [-2.4, 37.4],
    [1.3, 39.2],
    [6.9, 43.9],
    [12.4, 49],
    [16.8, 54.2],
    [18.5, 54.6],
    [22.6, 54.6],
    [25.4, 51.6],
    [25.4, 38],
    [17.5, 33.5],
    [15.6, 30],
    [15.2, 25.4],
    [5.4, 24],
    [5.4, 9],
  ],
  0,
);
const REAR_ARM = polygonField(
  [
    [BODY_END, 6.5],
    [1, 6.5],
    [6, 8.2],
    [14.4, 10.5],
    [15.4, 13],
    [15.4, 26],
    [12, 37],
    [BODY_END, 36],
  ],
  0,
);
/** The rear arm goes down from the electronics */
const REAR_SIDE = polygonField([
  [BODY_END, SEAM],
  [BODY_END, -31.4],
  [-6.5, -31.5],
  [1.2, -41.5],
  [15.4, -41.5],
  [15.4, -30.6],
  [5.6, -30.6],
  [5.4, SEAM],
]);
/** Channel along the front of the arm */
const CHANNEL = polygonField([
  [-9, 48],
  [-9, 32.4],
  [0, 33.2],
  [6, 36.6],
  [12.4, 42],
  [15.6, 46.4],
  [14, 60],
]);
const arms: Solid = carve(
  0.5,
  melt(
    2,
    within(
      0.8,
      slab(FRONT_ARM, -31.9, -21.2, 1),
      // Higher where it is under the shell
      (_x, y, z) => z + 21.2 - 0.12 * Math.max(0, y - 30),
    ),
    within(
      1,
      slab(REAR_ARM, -41.5, SEAM - 0.1, 0.9),
      upright(REAR_SIDE, 5, 40, 0.8),
      // Slope towards the front arm
      (_x, y, z) => 0.7 * (y - 25) + 0.72 * (-41.5 - z),
    ),
  ),
  slab(CHANNEL, -29.6, -23.4, 0.6),
  slab(
    polygonField([
      [-3.4, 13.6],
      [1.6, 8.6],
      [2.6, 9.4],
      [1.6, 13.6],
    ]),
    -46,
    -33,
    0.6,
  ),
);
/** Bolts which set the paddles, seen from the front */
const SET = v3(12.6, 49, -26.5);
const SET_AXIS = v3(-0.69, 0.72);

/* Paddle: a fork around the end of the arm, and a wide pad for the thumb. The
 * axis of its pivot goes through the origin, its top is at z = 0 */

const PIVOT = v3(23.2, 41.7, -17.8);
const PAD_PLAN = polygonField(
  [
    [-6.2, 2.8],
    [-6.8, 0],
    [-6.3, -2.7],
    [-4.7, -5],
    ...curve([
      [-1.7, -7.2],
      [0.9, -10],
      [6.5, -17.6],
      [12, -21.4],
      [15.7, -22.9],
    ]),
    [18.4, -22.4],
    [20.3, -20],
    [20.5, -16.2],
    [16.1, -12.6],
    [11.2, -9],
    [9.2, -6.6],
    [7, -1],
    [6, 3.4],
    [3.4, 6],
    [0, 6.9],
    [-3.8, 5.7],
  ],
  0,
);
/** With a round end */
const PAD: Field = (x, y) => Math.max(PAD_PLAN(x, y), 6.85 - Math.hypot(x, y));
/** From the end of the bar */
const PAD_SIDE = polygonField([
  [10, 0],
  [10, -18],
  [6.5, -18],
  [-5, -19],
  [-9, -20.4],
  [-17.2, -17.2],
  [-20.4, -14],
  [-24.4, -4],
  [-24, 0],
]);
/** From the rider */
const PAD_BACK = polygonField([
  [-9, 0],
  [20.6, 0],
  [20.6, -9],
  [15.4, -17],
  [10, -20],
  [3, -18.6],
  [-9, -18],
]);
/** Raised lines under the thumb: across, then down, x and z */
const GRIPS: Points[] = [
  [
    [0.6, -9.6],
    [8.6, -9.8],
    [9.8, -8.6],
    [9.8, -4],
  ],
  [
    [2.4, -11.2],
    [10.6, -11.4],
    [11.9, -10],
    [11.9, -4],
  ],
  [
    [4.4, -12.8],
    [12.6, -13],
    [14, -11.4],
    [14, -4],
  ],
];
const grips = GRIPS.flatMap((line) =>
  line.slice(1).map(([bx, bz], i): Solid => {
    const [ax, az] = line[i];
    const [ex, ez] = [bx - ax, bz - az];
    const square = ex * ex + ez * ez;
    return (x, _y, z) => {
      const t = Math.min(
        1,
        Math.max(0, ((x - ax) * ex + (z - az) * ez) / square),
      );
      return Math.hypot(x - ax - t * ex, z - az - t * ez) - 0.42;
    };
  }),
);
const pad: Solid = within(
  0.8,
  slab(PAD, -21, 0, 0.8),
  across(PAD_SIDE, -10, 24, 0.8),
  upright(PAD_BACK, -30, 12, 0.8),
  // Its top goes down a bit behind
  (x, y, z) => z - 0.03 * (-7.4 - 0.75 * (x - 5) - y),
);
const lipped: Solid = carve(
  0.4,
  pad,
  // Room for the arm
  barrel([0, 0, -14.6], [0, 0, -3], 9, 0.4),
  box([-6, 9, -8.8], [12, 12, 5.8], 0.4),
  // Groove below the edge of the top, only ahead
  (x, y, z) =>
    Math.max(
      Math.abs(z + 3.2) - 0.45,
      PAD(x, y) - 1.1,
      0.78 * (-6.5 - y) - 0.62 * x,
      9 - x,
    ),
  // Windows of the block which holds it
  ...[-7.2, -14.4].map((z) => box([11, -10.6, z], [1, 1.6, 1.1], 0.2)),
  // Around the ends of the pivot
  (x, y, z) => Math.max(Math.abs(Math.hypot(x, y) - 2.5) - 0.18, -0.35 - z),
  barrel([0, 0, -21], [0, 0, -17], 5.2, 0.3),
);
const paddle: Solid = (x, y, z) => {
  const d = lipped(x, y, z);
  // Only behind, near the surface
  if (Math.abs(d) > 1.5 || y > -9.5 - 0.55 * x) return d;
  let line = Infinity;
  for (const grip of grips) line = Math.min(line, grip(x, y, z));
  return d - 0.45 * THREE.MathUtils.smoothstep(-line, -0.3, 0.25);
};

/* Drawings */

const word = (name: string, text: string, ink: string, lean: number) => ({
  name,
  aspect: 6,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.fillStyle = ink;
    ctx.textBaseline = "alphabetic";
    ctx.textAlign = "left";
    ctx.font = `bold ${h}px Arial, Helvetica, sans-serif`;
    const wide = (0.88 * w) / ctx.measureText(text).width;
    ctx.setTransform(wide, 0, -lean, 1, 0.08 * w, 0.88 * h);
    ctx.fillText(text, 0, 0);
  },
});
const NAME = word("switch name", "BIKE3D", "#101012", 0.15) as Drawing;
const LOGO = word("switch logo", "TRIGGER", "#a9aaa8", 0.4) as Drawing;

/** Electric shifter of the right or of the left hand, 1 or -1 */
export function createSwitch(m: Materials, side: number): THREE.Group {
  const parts = new THREE.Group();
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material) =>
    addMesh(parts, geometry, material);
  add(sculpt(shell, [-31, -16, -22, 17, 45, 16], 0.5), m.switchShell);
  add(sculpt(electronics, [-32, 4, -33, -10, 38, -19], 0.5), m.molded);
  add(sculpt(arms, [-12, 4, -43, 27, 57, -19], 0.55), m.molded);
  // End of the wire
  add(
    sculpt(
      within(
        0.5,
        pill([-29, 20, -18.8], [-37, 20, -18.8], 3.3, 2),
        (x) => -34.6 - x,
      ),
      [-37, 15, -24, -27, 25, -14],
      0.45,
    ),
    m.rubber,
  );

  const up = v3(0, 0, 1);
  const socket = (
    radius: number,
    height: number,
    hole: number,
    at: THREE.Vector3,
    axis: THREE.Vector3,
    material: THREE.Material,
  ) =>
    add(
      aligned(
        sculpt(
          carve(
            0.2,
            barrel([0, 0, -height], [0, 0, 0], radius, 0.5),
            hexagon(hole, -2.4, 3),
          ),
          [-6, -6, -height - 1, 6, 6, 1],
          0.35,
        ),
        at,
        axis,
      ),
      material,
    );
  socket(4.2, 3, 1.9, v3(CAP.x, CAP.y, -12.6), up, m.molded);
  addScrew(parts, m, v3(SCREW.x, SCREW.y, -13.4), up, 1.9);

  // Bolt of the clamp, from behind
  const rear = v3(0, -1);
  socket(3.7, 4.2, 2.3, v3(0, -11.8, -16.2), rear, m.black);
  add(
    sculpt(
      barrel([0, -8, -16.2], [0, 3, -16.2], 2.4, 0.1),
      [-3, -9, -20, 3, 4, -13],
      0.45,
    ),
    m.polished,
  );

  const paddles = sculpt(paddle, [-8, -26, -22, 23, 9, 1.5], 0.5);
  for (const move of [v3(), REAR]) {
    const pivot = PIVOT.clone().add(move);
    add(
      paddles.clone().translate(pivot.x, pivot.y, pivot.z) as typeof paddles,
      m.molded,
    );
    add(
      sculpt(
        barrel([0, 0, -18.8], [0, 0, -0.1], 2.1, 0.4),
        [-4, -4, -20, 4, 4, 1],
        0.4,
      ).translate(pivot.x, pivot.y, pivot.z),
      m.molded,
    );
    // Clip which holds it below
    add(
      sculpt(
        carve(
          0.1,
          barrel([0, 0, -17.9], [0, 0, -17.2], 3, 0.2),
          box([0, 4, -18], [1.2, 3, 2], 0.2),
        ),
        [-4, -4, -19, 4, 4, -16],
        0.3,
      ).translate(pivot.x, pivot.y, pivot.z),
      m.steel,
    );
    socket(2.8, 5, 1.4, SET.clone().add(move), SET_AXIS, m.black);
  }

  mergeMeshes(parts);
  if (side < 0)
    for (const { geometry } of parts.children as THREE.Mesh[]) mirror(geometry);

  // Read from the front of the bike, then by the rider
  parts.add(
    artwork(
      NAME,
      (a, h) => v3(side * -15.6 - a, 31 - h + 0.05 * side * a, TOP + 0.07),
      2.1,
    ),
    artwork(
      LOGO,
      (a, h) => v3(side * -17 + a, 6.2 - 0.09, -17.8 + h),
      2.7,
      15,
    ),
  );
  return parts;
}
