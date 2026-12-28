import * as THREE from "three";
import { RIM_RADIUS } from "../../geometry.ts";
import { decal } from "../decals.ts";
import type { Materials } from "../materials.ts";
import type { Outline } from "../road/derailleur-shapes.ts";
import { common, outerFace, smooth } from "../road/forging.ts";
import {
  type Solid,
  barrel,
  box,
  carve,
  melt,
  pill,
  placed,
  polygonField,
  sculpt,
  slab,
} from "../sculpt.ts";
import { addSocketHead, v3 } from "../shapes.ts";
import {
  addMesh,
  aligned,
  lathe,
  line,
  mergeMeshes,
  sweep,
} from "../tubes.ts";

/*
 * Dual pivot caliper, after the Shimano Dura-Ace BR-R9100. Its outlines are
 * traced on a photo of its front. In its axes, x goes to the right of who looks
 * at it, y up from the bolt in the frame, and z away from the frame.
 */

/** What the pads press */
export interface BrakeRim {
  /** Outer radius of the rim */
  top: number;
  /** Half width of the rim, at a radius */
  half: (radius: number) => number;
}

/** Of the pivots of both arms: the left one holds the housing */
const PIVOTS = { left: [-25.5, -15.4], right: [26.8, -15.4] } as const;
type Side = keyof typeof PIVOTS;
const SIDES: Side[] = ["left", "right"];
/** Inner faces of the legs, for a rim of the usual width */
const LEGS = { left: -29.7, right: 28.8 };
const LEG_WIDTH = 6.6;
/** Middle of the legs, and of the pads, from the frame */
const PAD_Z = 15;
/** Between a pad and the rim when the brake is released */
const GAP = 1.5;
/** Between a pad and the tire when it presses the rim, at the least */
const TIRE_GAP = 0.6;
/** Height of the pads along the rim, and of their bolts below their top */
const PAD_HEIGHT = 10.5;
const PAD_BOLT = 5.6;
/** From the rim to the legs: pad, shoe, then its spacer */
const RUBBER = 6;
const SHOE = 11;
const STACK = 15.4;
/** Usual distance from the bolt to the pads, for the angle of the arms */
const REACH = 46;

const ARCH: Outline = [
  [-56.1, -9.5],
  [-52.6, -8.1],
  [-42.2, -4.2],
  [-27.9, 2.2],
  [-14.3, 7.7],
  [-5.3, 12.1],
  [-1.1, 13.2],
  [2.9, 12.8],
  [16.1, 6.6],
  [26.6, -0.9],
  [33.2, -7.9],
  [35.6, -14.1],
  [35.4, -21.3],
  [33.2, -23.5],
  [26.8, -23.8],
  [21.6, -22.4],
  [18.7, -17.6],
  [16.5, -11.4],
  [12.8, -6.4],
  [7.3, -2.6],
  [-0.4, -0.9],
  [-8.1, -1.5],
  [-19.1, -5.3],
  [-29, -9.7],
  [-32.8, -12.5],
  [-36.7, -18],
  [-41.6, -23.8],
  [-47.3, -26.8],
  [-53.2, -26.4],
  [-58.3, -22.4],
  [-59.8, -17.2],
  [-58.7, -12.3],
];
/** The first points of the arch, from left to right, are its top */
const ARCH_TOP = 12;

const RIGHT_LEG: Outline = [
  [21.6, -20.2],
  [35.4, -19.1],
  [35.6, -33.4],
  [35.4, -56.5],
  [28.8, -56.5],
  [28.8, -33.4],
  [26.6, -29],
  [23.1, -25.1],
];

const LEFT_LEG: Outline = [
  [-33.2, -19.1],
  [-17.8, -19.1],
  [-20, -23.8],
  [-25.3, -29],
  [-28.6, -33.9],
  [-29.7, -40],
  [-29.7, -56.5],
  [-36.3, -56.5],
  [-36.3, -40],
  [-34.5, -29],
];

/** Arm of the housing, behind the arch */
const ARM: Outline = [
  [-42.9, 40.9],
  [-31, 41.4],
  [-25.3, 38.7],
  [-14.3, 27.7],
  [-3.3, 16.7],
  [4, 11.4],
  [12.8, 5.7],
  [16.5, -0.4],
  [15.2, -7.9],
  [9.5, -5.3],
  [0.7, -4],
  [-7, -5.7],
  [-13, -9.7],
  [-16.5, -15],
  [-17.8, -19.1],
  [-25.5, -20.2],
  [-33.2, -19.1],
  [-33.9, -15.4],
  [-31.9, -11],
  [-27.9, -4.8],
  [-26.4, 3.5],
  [-24, 10.6],
  [-23.1, 18.3],
  [-25.1, 25.5],
  [-29.7, 31.2],
  [-33.2, 31.7],
  [-42.5, 33],
];

const ARM_HOLLOW: Outline = [
  [-20.9, 21.1],
  [-14.3, 16.7],
  [-5.9, 12.1],
  [-15.2, 8.6],
  [-23.1, 4.8],
  [-22.2, 12.8],
];

/** Pockets in the back of this arm */
const ARM_POCKETS: Outline[] = [
  [
  [-27.1, 34.8],
  [-23.1, 33],
  [-9.5, 18.9],
  [-19.1, 18],
  [-20.9, 22],
  [-22.7, 28.2],
],
  [
  [-19.6, 15],
  [-6.8, 15.4],
  [-9.2, 7.3],
  [-15.2, 0.7],
  [-23.1, -3.1],
  [-22.2, 7.3],
],
];

/** Holds both pivots, against the frame */
const BRIDGE: Outline = [
  [-33.7, -16.9],
  [-33.2, -11.4],
  [-27.9, -6.6],
  [-16.9, -0.4],
  [-8.1, 5.1],
  [0.7, 7.9],
  [9.5, 5.1],
  [18.3, -0.4],
  [28.2, -6.6],
  [34.1, -10.6],
  [35, -16.9],
  [31.5, -22.4],
  [26.8, -23.8],
  [21.6, -21.3],
  [18.7, -16.3],
  [16.1, -11.4],
  [9.5, -6.2],
  [0.7, -4.4],
  [-8.1, -6.2],
  [-14.3, -11.4],
  [-16.9, -16.3],
  [-20.2, -21.3],
  [-25.5, -23.8],
  [-31, -21.6],
];

/** Opens the brake to take the wheel off: open here, as on the photo */
const LEVER: Outline = [
  [-57.4, -11.4],
  [-53.5, -9],
  [-48.2, -9.2],
  [-43.8, -10.6],
  [-35.5, -8.8],
  [-32, -10],
  [-31.8, -13.4],
  [-34.6, -16.4],
  [-40.7, -20.2],
  [-44.2, -25.1],
  [-49.1, -27.3],
  [-54.3, -26.8],
  [-58.3, -23.3],
  [-59.8, -18],
];

/** Axis of the adjuster, from its bottom to the end of the housing */
const ADJUSTER = [v3(-40.2, 27, 14), v3(-34.5, 52, 14)];
/** Bolt which holds the cable */
const ANCHOR = v3(-51, -19.8, 14);

/** Inside a traced outline, whose corners are round */
const inside = (outline: Outline) => polygonField(smooth(outline), 0.4);

/** From there to its place on a bike which is ridden: closed, it points down */
const LEVER_CLOSED = THREE.MathUtils.degToRad(-117);

/** Slot for the bolt of a pad */
const slot = (x: number) => box([x, -44, PAD_Z], [12, 9.4, 3.1], 3);

/** With a round end below its slot */
const leg = (outline: Outline) =>
  common(
    1.2,
    slab(polygonField(outline, 1), PAD_Z - 5.6, PAD_Z + 5.6, 1),
    (_x, y, z) => Math.hypot(Math.min(0, y + 50.8), z - PAD_Z) - 5.6,
  );

/** Highest front of the arch, which is folded in the middle */
const archFront = (x: number) => 28 - 0.07 * Math.abs(x);

/** Distance below the top edge of the arch */
const belowTop = inside([
  [-90, -40],
  ...ARCH.slice(0, ARCH_TOP),
  [60, -60],
  [60, -120],
  [-90, -120],
]);

function archSolid(): Solid {
  const field = inside(ARCH);
  const [x, y] = PIVOTS.right;
  const arch = common(
    0.5,
    slab(field, 18.4, 30, 0.8),
    // Folded in the middle, with a wide facet along its top and a bevel below
    (px, _y, z) => z - archFront(px),
    (px, py, z) => 0.82 * (z - archFront(px) + 4.4) - 0.57 * belowTop(px, py),
    (px, py, z) => 0.7 * (z - archFront(px) + 2.2 - field(px, py)),
  );
  return carve(
    0.6,
    melt(
      2.5,
      arch,
      barrel([x, y, 10], [x, y, 25.6], 8, 1.2),
      leg(RIGHT_LEG),
    ),
    barrel([x, y, 23.4], [x, y, 40], 5.9, 0.4),
    slot(LEGS.right + LEG_WIDTH / 2),
  );
}

function armSolid(): Solid {
  const [x, y] = PIVOTS.left;
  const field = inside(ARM);
  const arch = inside(ARCH);
  const [low, high] = ADJUSTER;
  const at = (t: number): [number, number, number] =>
    low.clone().lerp(high, t).toArray();
  const web = carve(
    0.8,
    melt(
      2,
      common(
        1,
        slab(field, 10, 30, 1.4),
        // Higher in the middle, with wide bevels
        (px, _y, z) => z - 25 - 0.1 * Math.min(px, 0),
        (px, py, z) =>
          0.8 * (z - 22.2 - 0.1 * Math.min(px, 0)) -
          0.6 * Math.max(0, field(px, py)),
      ),
      barrel(at(0.12), at(0.6), 6.6, 1),
    ),
    // Room for the arch in front of it
    slab((px, py) => belowTop(px, py) + 0.5, 17.9, 60, 0.3),
    slab(polygonField(ARM_HOLLOW, 2), 16.6, 60, 1.6),
    ...ARM_POCKETS.map((pocket) => slab(polygonField(pocket, 1.5), -5, 13, 1)),
  );
  return carve(
    0.6,
    melt(
      1.6,
      web,
      carve(
        0.6,
        barrel([x, y, 10], [x, y, 21], 8, 1.2),
        slab((px, py) => arch(px, py) + 0.5, 17.9, 60, 0.3),
      ),
      leg(LEFT_LEG),
    ),
    barrel([x, y, 18.8], [x, y, 40], 5.9, 0.4),
    slot(LEGS.left - LEG_WIDTH / 2),
  );
}

/** Things which turn together around a pivot */
class Turning {
  readonly group = new THREE.Group();
  readonly matrix: THREE.Matrix4;

  constructor([x, y]: readonly [number, number], angle: number) {
    this.matrix = new THREE.Matrix4()
      .makeTranslation(x, y, 0)
      .multiply(new THREE.Matrix4().makeRotationZ(angle))
      .multiply(new THREE.Matrix4().makeTranslation(-x, -y, 0));
  }

  point(p: THREE.Vector3): THREE.Vector3 {
    return p.clone().applyMatrix4(this.matrix);
  }

  /** Moves everything to its place in a caliper */
  into(caliper: THREE.Group): void {
    for (const part of [...this.group.children]) {
      part.applyMatrix4(this.matrix);
      caliper.add(part);
    }
  }
}

/** Angles of an arm which presses a rim, and to release it */
function angles(side: Side, rim: BrakeRim) {
  const [, y] = PIVOTS[side];
  const lever = REACH + y;
  const half = rim.half(rim.top - PAD_BOLT);
  const inside = Math.abs(LEGS[side]) - STACK - half;
  const sign = side === "left" ? 1 : -1;
  return {
    pressed: sign * Math.asin(inside / lever),
    released: (-sign * GAP) / lever,
  };
}

/** The arm of the housing, once released */
const armTurn = (side: Side, rim: BrakeRim) => {
  const { pressed, released } = angles(side, rim);
  return new Turning(PIVOTS[side], pressed + released);
};

/** Where the housing ends, and its direction */
export function housingEnd(rim: BrakeRim) {
  const turn = armTurn("left", rim);
  const [low, high] = ADJUSTER.map((p) => turn.point(p));
  return { end: high, dir: high.clone().sub(low).normalize() };
}

/** Coil spring around the left pivot */
function addSpring(caliper: THREE.Group, m: Materials): void {
  const [x, y] = PIVOTS.left;
  const turns = 2;
  const path = Array.from({ length: 24 * turns + 1 }, (_, i) => {
    const a = (i / 24) * 2 * Math.PI;
    const z = 7.6 + (1.8 * i) / (24 * turns);
    return v3(x + 6.6 * Math.cos(a), y + 6.6 * Math.sin(a), z);
  });
  addMesh(caliper, sweep(path, 0.9, { sides: 8 }), m.black);
}

function addAdjuster(turn: Turning, m: Materials): void {
  const [low, high] = ADJUSTER;
  const dir = high.clone().sub(low).normalize();
  const on = (d: number) => low.clone().addScaledVector(dir, d);
  // Threads
  const threads: [number, number][] = [[0, 0]];
  for (let d = 0; d <= 24; d += 0.5)
    threads.push([3.1 - 0.35 * (Math.round(2 * d) % 2), d]);
  threads.push([0, 24]);
  addMesh(
    turn.group,
    aligned(lathe(threads, 20), on(-3.5), dir),
    m.black,
  );
  // Knob with five wide notches
  const knob: Solid = (x, y, z) => {
    const a = Math.atan2(y, x);
    const r = 7.9 - 1.5 * Math.max(0, Math.cos(5 * a)) ** 2;
    const dr = Math.hypot(x, y) - r;
    const dz = Math.abs(z) - 2.9;
    return Math.max(dr, dz, 0.7 * (dr + dz) + 0.5);
  };
  addMesh(
    turn.group,
    aligned(sculpt(knob, [-9, -9, -4, 9, 9, 4], 0.6), on(18.6), dir),
    m.anodized,
  );
  // Collar, then the seat of the housing
  for (const [r, from, to] of [
    [5.2, 13, 16.2],
    [4.2, 21, 25],
  ]) {
    addMesh(turn.group, sweep([on(from), on(to)], r, { sides: 28 }), m.black);
  }
}

/** Lever which releases the cable, and the bolt which holds it */
function addAnchor(turn: Turning, m: Materials): void {
  const { x, y } = ANCHOR;
  const front = archFront(x);
  const closed = new THREE.Matrix4()
    .makeTranslation(x, y, 0)
    .multiply(new THREE.Matrix4().makeRotationZ(LEVER_CLOSED))
    .multiply(new THREE.Matrix4().makeTranslation(-x, -y, 0));
  const lever = carve(
    0.5,
    melt(
      1.5,
      placed(closed, slab(inside(LEVER), front - 1.6, front + 2, 1)),
      barrel([x, y, 17], [x, y, front + 2.6], 8.9, 1.2),
    ),
    barrel([x, y, front + 1.6], [x, y, 60], 5, 0.3),
  );
  addMesh(turn.group, sculpt(lever, [-63, -45, 14, -38, -8, 30], 0.6), m.crank);
  addSocketHead(
    turn.group,
    v3(x, y, front + 1.6),
    v3(0, 0, 1),
    [4.2, 0.9],
    [m.black, m.pit],
  );
  // Behind: the washer on the cable, and its nut
  const cylinder = (r: number, z0: number, z1: number, sides = 28) =>
    sweep([v3(x, y, z0), v3(x, y, z1)], r, { sides });
  addMesh(turn.group, cylinder(5.6, 14.6, 18), m.polished);
  addMesh(turn.group, cylinder(6.4, 9.4, 13.4, 6), m.anodized);
  addMesh(turn.group, cylinder(3.2, 8, 17), m.polished);
}

function addPivots(caliper: THREE.Group, m: Materials): void {
  for (const side of SIDES) {
    const [x, y] = PIVOTS[side];
    const front = side === "left" ? 18.8 : 23.4;
    addMesh(
      caliper,
      sweep([v3(x, y, 1), v3(x, y, front)], 4.6, { sides: 28 }),
      m.black,
    );
    addSocketHead(
      caliper,
      v3(x, y, front),
      v3(0, 0, 1),
      [4.5, 1.6],
      [m.nickel, m.pit],
    );
    // Notched nut at the back
    const nut: Solid = (px, py, z) => {
      const a = Math.atan2(py - y, px - x);
      const d = Math.hypot(px - x, py - y) - 5.6 + 0.5 * Math.cos(10 * a);
      return Math.max(0.8 * d, -2 - z, z - 1.5);
    };
    addMesh(
      caliper,
      sculpt(nut, [x - 8, y - 8, -4, x + 8, y + 8, 3], 0.6),
      m.anodized,
    );
    addMesh(
      caliper,
      sweep([v3(x, y, -2.6), v3(x, y, 0)], 2.7, { sides: 20 }),
      m.steel,
    );
  }
}

/** Arms and bridge of a caliper, without its pads; depth: of its bolt */
export function createCaliper(
  m: Materials,
  rim: BrakeRim,
  depth = 14,
): THREE.Group {
  const caliper = new THREE.Group();
  const bridge = carve(
    0.6,
    melt(
      2,
      slab(inside(BRIDGE), 0, 7, 1.4),
      barrel([0, 0, -0.4], [0, 0, 8.6], 8.4, 1),
      ...SIDES.map((side) => {
        const [x, y] = PIVOTS[side];
        return barrel([x, y, 0], [x, y, side === "left" ? 7 : 9.6], 7.8, 1);
      }),
    ),
  );
  addMesh(
    caliper,
    sculpt(bridge, [-37, -27, -3, 38, 12, 13], 0.9),
    m.crank,
  );
  addPivots(caliper, m);
  addSpring(caliper, m);

  const [left, right] = SIDES.map((side) => armTurn(side, rim));
  addMesh(
    left.group,
    sculpt(armSolid(), [-46, -59, 7, 20, 45, 29], 0.8),
    m.crank,
  );
  addAdjuster(left, m);
  const arch = archSolid();
  addMesh(
    right.group,
    sculpt(arch, [-63, -59, 7, 38, 16, 31], 0.8),
    m.crank,
  );
  addAnchor(right, m);
  // Screw which centres the brake, on the right leg
  addMesh(
    right.group,
    sweep([v3(33, -27.8, PAD_Z), v3(37.6, -27.8, PAD_Z)], 1.3, { sides: 14 }),
    m.steel,
  );
  addMesh(
    right.group,
    sweep([v3(37, -27.8, PAD_Z), v3(38.2, -27.8, PAD_Z)], 2.2, { sides: 18 }),
    m.steel,
  );

  // Bare cable down to its bolt, with its end
  const from = left.point(ADJUSTER[0]);
  const to = right.point(ANCHOR.clone().add(v3(-3.2, 0, 0)));
  const along = to.clone().sub(from).normalize();
  const end = to.clone().addScaledVector(along, 17);
  addMesh(caliper, sweep(line(from, end), 0.8, { sides: 8 }), m.steel);
  addMesh(
    caliper,
    sweep(line(end, end.clone().addScaledVector(along, -8)), 1.3, {
      sides: 12,
    }),
    m.polished,
  );
  // Bolt in the frame, with its serrated washer
  addMesh(
    caliper,
    sweep(line(v3(0, 0, -depth), v3(0, 0, 5)), 3, { sides: 16 }),
    m.polished,
  );

  const name = decal(
    "DURA-ACE",
    (d, above) => {
      const x = -24 + 0.95 * d - 0.31 * above;
      const y = -2.4 + 0.31 * d + 0.95 * above;
      return right.point(v3(x, y, outerFace(arch, x, y, 34) + 0.12));
    },
    {
      height: 6,
      color: "#c3c6cb",
      font: "italic 500 $px sans-serif",
    },
  );
  for (const turn of [left, right]) turn.into(caliper);
  mergeMeshes(caliper);
  caliper.add(name);
  return caliper;
}

export interface PadPlace {
  /** Highest radius of the pads which press the rim */
  top: number;
  /** Middle of this edge, in the axes of the caliper */
  y: number;
  /** Of the wheel at the pads, around x */
  tilt: number;
}

/**
 * The top of the pads is level with the top of the rim, or a bit lower when
 * the tire bulges over it. axle: y and z, in the axes of the caliper.
 */
export function padPlace(
  rim: BrakeRim,
  tireWidth: number,
  axle: [y: number, z: number],
): PadPlace {
  const radius = tireWidth / 2;
  const half = rim.half(rim.top - 1.6);
  const clear = radius + TIRE_GAP;
  const below =
    half < clear
      ? RIM_RADIUS + radius - Math.sqrt(clear * clear - half * half)
      : Infinity;
  const top = Math.min(rim.top, below);
  const [y, z] = axle;
  const tilt = Math.asin((PAD_Z - z) / top);
  return { top, y: y + top * Math.cos(tilt), tilt };
}

/**
 * One pad in its shoe. x: from the rim towards the leg, y: from the top of the
 * pad, z: along the wheel; everything is bent around the axle.
 */
function padSolids(top: number, slope: number) {
  const bent =
    (solid: Solid): Solid =>
    (x, y, z) =>
      solid(x, Math.hypot(y + top, z) - top, z);
  const middle = -PAD_HEIGHT / 2;
  const rubber = bent(
    carve(
      0.4,
      box([RUBBER / 2 - 0.5, middle, 0], [RUBBER / 2 + 0.5, -middle, 26.5], 0.7),
      // Follows the side of the rim
      (x, y) => x - slope * y,
      ...[-13, 0, 13].map((z) => box([0, middle, z], [2.6, 20, 0.7], 0.2)),
    ),
  );
  const shoe = bent(
    melt(
      2,
      box([7, middle, 0], [1.6, 4.9, 27.4], 1.2),
      box([8.2, middle, 0], [1.6, 3.7, 20], 1.4),
      barrel([6, -PAD_BOLT, 0], [SHOE, -PAD_BOLT, 0], 5, 1),
      // Holds the pad, in front, above the guide for the wheel
      barrel([6, middle - 1, 19], [10.6, middle - 1, 19], 3, 0.8),
      pill([8, -8.6, 21], [13.4, -18.5, 24], 2.3, 1.3),
    ),
  );
  return { rubber, shoe };
}

/** Both pads of a caliper with their bolts; closed: they press the rim */
export function createPads(
  m: Materials,
  rim: BrakeRim,
  { top, y, tilt }: PadPlace,
  closed = false,
): THREE.Group {
  const pads = new THREE.Group();
  const [low, high] = [top - PAD_HEIGHT + 0.7, top - 1.6];
  // Up from the bottom of the pad
  const slope = (rim.half(high) - rim.half(low)) / (high - low);
  const { rubber, shoe } = padSolids(top, slope);
  // Against the widest part of the rim
  let face = 0;
  for (let r = low - 0.7; r < Math.min(top, rim.top - 0.7); r += 0.5)
    face = Math.max(face, rim.half(r) + slope * (top - r));
  for (const side of SIDES) {
    const sign = side === "left" ? -1 : 1;
    const { pressed, released } = angles(side, rim);
    const group = new THREE.Group();
    addMesh(
      group,
      sculpt(rubber, [-1, -14, -29, 8, 1.5, 29], 0.7),
      m.tape,
    );
    addMesh(group, sculpt(shoe, [3, -23, -30, 17, 2, 30], 0.8), m.crank);
    addSocketHead(
      group,
      v3(10.6, -PAD_HEIGHT / 2 - 1, 19),
      v3(1),
      [2, 0.7],
      [m.steel, m.pit],
    );
    // Turned around y for the left side: along the wheel, the pads are alike
    const place = new THREE.Matrix4()
      .makeTranslation(sign * face, y, PAD_Z)
      .multiply(new THREE.Matrix4().makeRotationX(tilt));
    for (const mesh of group.children as THREE.Mesh[]) {
      if (sign < 0) flip(mesh);
      mesh.updateMatrix();
      mesh.applyMatrix4(place);
    }

    // The bolt is square to the leg, once it presses the rim
    const bolt = v3(0, -PAD_BOLT).applyMatrix4(place).setX(0);
    const [px, py] = PIVOTS[side];
    const [cos, sin] = [Math.cos(pressed), Math.sin(pressed)];
    const inner = LEGS[side] - px;
    const down = (bolt.y - py - inner * sin) / cos;
    const seat = v3(px + inner * cos - down * sin, bolt.y, bolt.z);
    const out = v3(sign * cos, sign * sin);
    const on = (d: number) => seat.clone().addScaledVector(out, d);
    const shoeEnd = v3(sign * (face + SHOE - 1), bolt.y, bolt.z);
    addMesh(
      group,
      sweep([shoeEnd, on(0.1)], 4.7, { sides: 28 }),
      m.polished,
    );
    addMesh(group, sweep([on(-1), on(LEG_WIDTH + 2)], 2.9), m.steel);
    addMesh(
      group,
      aligned(
        lathe(
          [
            [0, 0],
            [5.4, 0],
            [5.4, 1.4],
            [4.8, 1.6],
            [4.8, 2.8],
            [3.6, 3.8],
            [0, 3.8],
          ],
          32,
        ),
        on(LEG_WIDTH - 0.1),
        out,
      ),
      m.black,
    );
    addSocketHead(
      group,
      on(LEG_WIDTH + 3.4),
      out,
      [3.2, 0.9],
      [m.nickel, m.pit],
    );
    const turn = new Turning(PIVOTS[side], closed ? 0 : released);
    turn.group.add(...group.children);
    turn.into(pads);
  }
  return mergeMeshes(pads);
}

/** Mirror image of a mesh, on the other side of the wheel */
function flip({ geometry }: THREE.Mesh): void {
  geometry.scale(-1, 1, 1);
  const { index } = geometry;
  const attributes = index
    ? [index]
    : Object.values(
        geometry.attributes as Record<string, THREE.BufferAttribute>,
      );
  for (const { array, itemSize: n } of attributes) {
    for (let i = 0; i < array.length; i += 3 * n) {
      for (let k = 0; k < n; k++) {
        const keep = array[i + n + k];
        array[i + n + k] = array[i + 2 * n + k];
        array[i + 2 * n + k] = keep;
      }
    }
  }
}
