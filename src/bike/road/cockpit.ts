import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import type { BarSizes, Cockpit } from "../../cockpit.ts";
import {
  along,
  deg2rad,
  headTubeTop,
  type BikeGeometry,
  type GeometryParams,
  type Point,
} from "../../geometry.ts";
import { barFit } from "../bar-fit.ts";
import { decal } from "../decals.ts";
import type { Materials } from "../materials.ts";
import type { GpsScreen } from "./gps-screen.ts";
import {
  barrel,
  box as block,
  carve,
  corner,
  melt,
  polygonField,
  sculpt,
  slab,
  type Solid,
} from "../sculpt.ts";
import {
  Part,
  addSocketHead,
  at,
  curveThrough,
  ellipse,
  instanced,
  keep,
  rod,
  splined,
  sweep,
  turned,
  v3,
} from "../shapes.ts";
import { spotFaces } from "../stem-bolts.ts";

const LATERAL = v3(0, 0, 1);
const smooth = THREE.MathUtils.smoothstep;
/** Height of the cover of the headset, and of the stem */
export const COVER = 5;
const STEM_HEIGHT = 40;

/**
 * Half handlebar, from the stem to the end of the drop: reach 70 mm, drop
 * 128 mm, the drops are 10 mm wider on each side
 */
const BAR: [number, number, number][] = [
  [0, 0, 0],
  [0, 0, 60],
  [0, 0, 120],
  [2, 0, 160],
  [12, -1, 188],
  [30, -5, 204],
  [50, -17, 209],
  [64, -37, 211],
  [69, -58, 213],
  [63, -82, 215],
  [46, -103, 217],
  [20, -120, 218],
  [-12, -127, 219],
  [-42, -128, 220],
  [-70, -128, 220],
];
/** Where the levers are clamped, and how much they go up */
const LEVER: [number, number, number] = [50, -13, 209];
const LEVER_ANGLE = 0.12;

export interface BarShape {
  /** Half handlebar, from the stem to the end of the drop */
  points: [x: number, y: number, z: number][];
  /** Where the levers are clamped, and how much they go up */
  lever: [x: number, y: number, z: number];
  angle: number;
  /** How much they lean outwards, in radians */
  tilt?: number;
  /** Without it, there are no levers */
  hood?: HoodShape;
  /** Half sizes without tape, along its first part and across it */
  bare: [along: (t: number) => number, across: (t: number) => number];
  material?: keyof Materials;
  /** Not round in the middle: the mount of the computer is not around it */
  slim?: boolean;
  /** Where the tape starts, from 0 to 1, and its radius from there */
  taped: number;
  radius: (t: number) => number;
}

/** The same bar with other sizes: its levers follow it */
export function fitBar(
  shape: BarShape,
  usual: BarSizes,
  wanted: BarSizes,
): BarShape {
  const fit = barFit(shape.points, usual, wanted, shape.lever);
  return {
    ...shape,
    points: shape.points.map(fit),
    lever: fit(shape.lever),
    tilt: deg2rad(wanted.barFlare - usual.barFlare),
  };
}

/** Handlebar with tape and shifters, centered on the stem clamp */
export function createHandlebar(
  m: Materials,
  gps: GpsScreen | null,
  shape = CUSTOM_BAR,
): Part {
  const part = new Part();
  const { points, lever: place, angle, tilt = 0, hood, bare } = shape;
  const { taped: from } = shape;
  const shapes = hood && leverShapes(hood);
  for (const side of [1, -1]) {
    const bar = curveThrough(points.map(([x, y, z]) => v3(x, y, side * z)));
    part.solid(
      // The rest is under the tape
      sweep(
        curveThrough(
          Array.from({ length: 16 }, (_, i) =>
            bar.getPointAt(((from + 0.02) * i) / 15),
          ),
        ),
        {
          // The tops of an aero bar are flat
          side: v3(1),
          section: ellipse(...bare),
          segments: 20,
          radial: 24,
        },
      ),
      m[shape.material ?? "black"],
    );

    // Tape: wrapped, each turn slightly overlaps the previous one
    const taped = curveThrough(
      Array.from({ length: 60 }, (_, i) =>
        bar.getPointAt(from + ((0.995 - from) * i) / 59),
      ),
    );
    const turns = 21;
    part.solid(
      sweep(taped, {
        section: (t, theta) => {
          const phase = t * turns + (side * theta) / (2 * Math.PI);
          const step = phase - Math.floor(phase);
          // Rounded edge, then flat until the next turn
          const r =
            shape.radius(t) +
            0.9 * step -
            (0.8 * Math.max(0, step - 0.86)) / 0.14;
          return [r * Math.cos(theta), r * Math.sin(theta)];
        },
        segments: 190,
        radial: 14,
      }),
      m.tape,
    );
    // Finishing tape and end plug
    const start = taped.getPointAt(0);
    const dir = taped.getTangentAt(0);
    part.solid(
      rod(
        start.clone().addScaledVector(dir, -7),
        start.clone().addScaledVector(dir, 6),
        shape.radius(0) + 1.2,
      ),
      m.black,
    );
    const end = shape.radius(1) + 0.3;
    const plug = part.solid(
      turned(
        [
          [0, 0],
          [end, 0],
          [end, 2.4],
          [end - 2.3, 4.4],
          [0, 5],
        ],
        { segments: 32, crease: 0.9 },
      ),
      m.black,
    );
    plug.position.copy(bar.getPointAt(1));
    plug.quaternion
      .setFromUnitVectors(v3(-1), bar.getTangentAt(1))
      .multiply(new THREE.Quaternion().setFromUnitVectors(LATERAL, v3(-1)));

    if (!hood || !shapes) continue;
    const lever = createLever(m, side, hood, shapes);
    lever.position.set(place[0], place[1], side * place[2]);
    lever.rotation.set(-side * tilt, 0, angle);
    part.add(lever);
  }
  if (gps) addComputer(part, m, gps, !shape.slim);
  return part;
}

/** Side view of the hood, from its mouth on the bar to the tip of the horn */
const HOOD: [number, number][] = [
  [-15, 14],
  [8, 15.5],
  [30, 13],
  [50, 12],
  [67, 18],
  [81, 30],
  [94, 38],
  [106, 37],
  [117, 27],
  [121, 13],
  [115, 0],
  [105, -12],
  [98, -27],
  [84, -31],
  [58, -28],
  [30, -28],
  [8, -25],
  [-9, -14],
];

/** What is not covered by the rubber: it holds the pivot of the lever */
const BRACKET: [number, number][] = [
  [68, -40],
  [66, -24],
  [74, -9],
  [92, -5],
  [108, 7],
  [130, 14],
  [130, -40],
];
const PIVOT: [number, number] = [82, -18];

/** Moulded parts of the right lever, seen from its side */
export interface HoodShape {
  outline: [number, number][];
  bracket: [number, number][];
  pivot: [number, number];
  /** Half width along x, and how much it leans towards the middle of the bar */
  width: (x: number) => number;
  lean: (x: number) => number;
  /** Depth of the ribs on the sides of the grip */
  ribs?: (x: number, y: number) => number;
  /** Paddles behind the blade, and the gap between two of them */
  buttons: [number, number][];
  gap?: [number, number][];
  /** Middle of the blade, downwards */
  blade: [x: number, y: number, z: number][];
  text?: string;
}

/** Same shape for the other hand */
function mirrored(source: THREE.BufferGeometry): THREE.BufferGeometry {
  const geometry = source.clone().scale(1, 1, -1);
  const index = geometry.index!.array;
  for (let i = 0; i < index.length; i += 3) {
    [index[i], index[i + 1]] = [index[i + 1], index[i]];
  }
  return geometry;
}

/** Values of a slow function, computed only once */
function tabulated(f: (x: number) => number, from: number, to: number) {
  const count = 256;
  const step = (to - from) / count;
  const values = Float64Array.from({ length: count + 1 }, (_, i) =>
    f(from + i * step),
  );
  return (x: number) => {
    const k = Math.min(Math.max((x - from) / step, 0), count);
    const i = Math.min(Math.floor(k), count - 1);
    return values[i] + (values[i + 1] - values[i]) * (k - i);
  };
}

/** Half width of the hood; its horn leans towards the middle of the bar */
const hoodWidth = tabulated(
  splined([-15, 16], [15, 17], [45, 14.8], [92, 16.5], [121, 13]),
  -20,
  126,
);
const hoodLean = tabulated(
  splined([-15, 0], [55, 0], [95, -4], [121, -6]),
  -20,
  126,
);

const CUSTOM_HOOD: HoodShape = {
  outline: HOOD,
  bracket: BRACKET,
  pivot: PIVOT,
  width: hoodWidth,
  lean: hoodLean,
  // Where the palm and the fingers are
  ribs: (x, y) => {
    const u = x * 0.35 + y;
    return y < -1 && u < 4 && u > -22 && x > 2 && x < 60
      ? 0.7 *
          (0.5 + 0.5 * Math.cos((u * 2 * Math.PI) / 5)) ** 2 *
          smooth(x, 2, 14) *
          (1 - smooth(x, 44, 60)) *
          smooth(-y, 1, 4)
      : 0;
  },
  buttons: [
    [86, -48],
    [79, -48],
    [66, -55],
    [57, -64],
    [54, -82],
    [58, -98],
    [65, -101],
    [74, -84],
  ],
  gap: [
    [50, -74.6],
    [90, -60.6],
    [90, -61.5],
    [50, -75.5],
  ],
  // Wraps the fingers, then curls forwards at its end
  blade: [
    [93, -14, -3.5],
    [92.5, -31, -3],
    [88, -48, -1],
    [81, -66, 2],
    [74, -84, 6],
    [68.5, -99, 9.5],
    [66.5, -110, 12],
    [68, -120, 14],
  ],
  text: "BIKE3D",
};

export const CUSTOM_BAR: BarShape = {
  points: BAR,
  lever: LEVER,
  angle: LEVER_ANGLE,
  hood: CUSTOM_HOOD,
  bare: [
    splined([0, 15.9], [0.42, 15.9], [0.85, 12.2]),
    splined([0, 15.9], [0.42, 15.9], [0.85, 12.2]),
  ],
  taped: 0.24,
  radius: () => 14.5,
};

/** Bounds of some points, with some room around them */
const around = (
  points: [number, number][],
  room: number,
): [x0: number, y0: number, x1: number, y1: number] => {
  const [xs, ys] = [0, 1].map((k) => points.map((p) => p[k]));
  return [
    Math.floor(Math.min(...xs)) - room,
    Math.floor(Math.min(...ys)) - room,
    Math.ceil(Math.max(...xs)) + room,
    Math.ceil(Math.max(...ys)) + room,
  ];
};

function leverShapes(shape: HoodShape) {
  const { width: hoodWidth, lean: hoodLean, ribs: grooves } = shape;
  const outline = polygonField(
    new THREE.CatmullRomCurve3(
      shape.outline.map(([x, y]) => v3(x, y)),
      true,
    )
      .getPoints(64)
      .slice(0, -1)
      .map(({ x, y }): [number, number] => [x, y]),
  );
  const edge = 11;
  const hood: Solid = (x, y, across) => {
    const d = edge - outline(x, y);
    const h = Math.abs(across - hoodLean(x)) - hoodWidth(x) + edge;
    // Ribs on both sides of the grip
    const ribs = grooves && h > edge * 0.6 ? grooves(x, y) : 0;
    return corner(d, h) - edge + ribs;
  };
  const bracket = polygonField(shape.bracket);
  const [x0, y0, x1, y1] = around(shape.outline, 5);
  const rubber = sculpt(
    carve(1, hood, slab(bracket, -40, 40, 0.1)),
    [x0, y0, -26, x1, y1, 26],
    1.25,
  );
  const holder = sculpt(
    (x, y, across) => Math.max(hood(x, y, across) + 0.7, 0.3 - bracket(x, y)),
    [x0, y0, -26, x1, y1, 26],
    1.1,
  );
  // Shift buttons behind the blade: two plates, the lower one is ribbed
  const buttons = polygonField(shape.buttons, 1.5);
  const middle = 3.5;
  const flat = slab(buttons, middle - 4.5, middle + 4.5, 2);
  const ribbed: Solid = (x, y, across) => {
    const u = y - 0.35 * x;
    const grip =
      shape.gap && u < -87 && x < 70
        ? 0.35 * Math.cos((u * 2 * Math.PI) / 2.6)
        : 0;
    return flat(x, y, across) + grip;
  };
  const [u0, v0, u1, v1] = around(shape.buttons, 5);
  const plates = sculpt(
    shape.gap
      ? carve(0.6, ribbed, slab(polygonField(shape.gap), -20, 20, 0.1))
      : ribbed,
    [u0, v0, middle - 8, u1, v1, middle + 8],
    0.8,
  );
  return { rubber, holder, buttons: plates };
}

/** Hydraulic brake and shift lever; the origin is on the bar */
function createLever(
  m: Materials,
  side: number,
  hood: HoodShape,
  shapes: ReturnType<typeof leverShapes>,
): Part {
  const { pivot, width: hoodWidth, lean: hoodLean, text } = hood;
  const part = new Part();
  const z = (v: number) => side * v;
  const shape = (geometry: THREE.BufferGeometry) =>
    side > 0 ? geometry : mirrored(geometry);
  part.solid(shape(shapes.rubber), m.hood);
  part.solid(shape(shapes.holder), m.molded);
  part.solid(shape(shapes.buttons), m.molded);
  for (const s of [1, -1]) {
    const seat = z(hoodLean(pivot[0])) + s * (hoodWidth(pivot[0]) - 0.7);
    part.solid(
      rod(v3(...pivot, seat - 3 * s), v3(...pivot, seat + 0.4 * s), 3.6),
      m.black,
    );
    addSocketHead(
      part,
      v3(...pivot, seat + 0.4 * s),
      v3(0, 0, s),
      [2.6, 1.6],
      [m.steel, m.rubber],
    );
  }

  // Forged blade
  const spine = curveThrough(hood.blade.map(([x, y, d]) => v3(x, y, z(d))));
  const width = splined([0, 11], [0.2, 10.5], [0.6, 8.6], [0.9, 7], [1, 4]);
  const depth = splined([0, 7], [0.2, 6], [0.75, 5], [0.92, 4.2], [1, 2.4]);
  part.solid(
    sweep(spine, {
      side: LATERAL,
      section: ellipse(width, depth, 2.4),
      segments: 48,
      radial: 28,
    }),
    m.anodized,
  );
  if (!text) return part;
  const total = spine.getLength();
  part.add(
    decal(
      text,
      (x, y) => {
        const t = 0.5 + x / total;
        const front = spine.getTangentAt(t).cross(LATERAL).normalize();
        if (front.x < 0) front.negate();
        const k = Math.abs(y / width(t)) ** 2.4;
        return spine
          .getPointAt(t)
          .addScaledVector(front, depth(t) * (1 - k) ** (1 / 2.4) + 0.15)
          .add(v3(0, 0, y));
      },
      { height: 8, color: "#a9acb0", font: "italic 800 $px sans-serif" },
    ),
  );

  return part;
}

/** Out-front mount with a GPS computer; ring: around the bar */
export function addComputer(
  part: Part,
  m: Materials,
  gps: GpsScreen,
  ring = true,
): void {
  if (ring) part.solid(rod(v3(0, 0, 27), v3(0, 0, 37), 18), m.black);
  part.solid(
    sweep(
      curveThrough([
        v3(14, 8, 32),
        v3(34, 15, 30),
        v3(48, 17, 12),
        v3(52, 17, 0),
      ]),
      {
        side: v3(0, 1, 0),
        section: ellipse(3, 6, 3),
        segments: 24,
        radial: 16,
      },
    ),
    m.black,
  );
  const base = part.solid(
    turned([
      [0, 0],
      [15, 0],
      [15, 5],
      [0, 5],
    ]),
    m.black,
  );
  base.position.set(56, 14.5, 0);
  base.rotation.x = -Math.PI / 2;
  const body = new RoundedBoxGeometry(86, 15, 50, 4, 5);
  body.translate(60, 27, 0);
  part.solid(body, m.rubber);
  const screen = new RoundedBoxGeometry(66, 1.2, 42, 2, 0.6);
  screen.translate(64, 34.4, 0);
  part.solid(screen, m.screen);
  part.add(gps.createMesh(64, 35.12));
}

/** Center of the stem clamp */
export function handlebarCenter(g: BikeGeometry, cockpit: Cockpit): Point {
  const base = along(
    headTubeTop(g),
    g.steerAxis,
    -(COVER + cockpit.spacers + STEM_HEIGHT / 2),
  );
  return along(base, stemDirection(g, cockpit), cockpit.stemLength);
}

function stemDirection(g: BikeGeometry, { stemAngle }: Cockpit): Point {
  const a = Math.atan2(g.steerNormal.y, g.steerNormal.x) + deg2rad(stemAngle);
  return { x: Math.cos(a), y: Math.sin(a) };
}

/** Cover of the headset and spacers, along the steerer from the head tube */
export function createHeadsetCover(
  m: Materials,
  g: BikeGeometry,
  { spacers }: Cockpit,
): Part {
  const top = headTubeTop(g);
  const column = new Part();
  column.position.copy(at(top));
  column.quaternion.setFromUnitVectors(
    LATERAL,
    v3(-g.steerAxis.x, -g.steerAxis.y),
  );
  // Cover of the headset: the hoses go through it, from under the stem
  column.solid(
    turned([
      [0, 0.6],
      [25.6, 0.6],
      [25.6, 1.4],
      [19.5, 5],
      [0, 5],
    ]),
    m.black,
  );
  const count = Math.ceil(spacers / 5);
  const h = spacers / count;
  const edge = Math.min(0.6, h / 4);
  for (let i = 0; i < count; i++) {
    const [z0, z1] = [COVER + i * h + 0.3, COVER + (i + 1) * h - 0.1];
    column.solid(
      turned([
        [0, z0],
        [18.2, z0],
        [18.8, z0 + edge],
        [18.8, z1 - edge],
        [18.2, z1],
        [0, z1],
      ]),
      m.carbon,
    );
  }
  return column;
}

/** Stem, spacers and headset: everything depending on the head tube */
export function createStem(
  m: Materials,
  g: BikeGeometry,
  cockpit: Cockpit,
): Part {
  const part = new Part();
  const column = createHeadsetCover(m, g, cockpit);
  const clampTop = COVER + cockpit.spacers + STEM_HEIGHT;
  // Top cap, with the bolt of the headset
  column.solid(
    turned(
      [
        [4.2, clampTop],
        [17, clampTop],
        [17, clampTop + 2],
        [15.5, clampTop + 3.6],
        [4.2, clampTop + 4],
      ],
      { crease: 0.9 },
    ),
    m.black,
  );
  column.solid(
    turned([
      [1.8, clampTop],
      [3.9, clampTop],
      [3.9, clampTop + 3.6],
      [1.8, clampTop + 3.6],
    ]),
    m.steel,
  );
  part.add(column);

  const dir = stemDirection(g, cockpit);
  const center = handlebarCenter(g, cockpit);
  const stem = stemBody(m, cockpit);
  stem.position.copy(at(center));
  stem.rotation.z = Math.atan2(dir.y, dir.x);
  part.add(stem);
  return part;
}

/** Stem alone; the origin is on the bar, x: along the stem */
function stemBody(m: Materials, { stemLength, stemAngle }: Cockpit): Part {
  const stem = new Part();
  // Forged body: around the steerer, then up to the middle of the bar
  const lean = deg2rad(-stemAngle);
  /** On the axis of the steerer, or behind it */
  const on = (d: number, back = 0): [number, number] => [
    -stemLength - d * Math.sin(lean) - back * Math.cos(lean),
    d * Math.cos(lean) - back * Math.sin(lean),
  ];
  const up = (d: number): [number, number, number] => [...on(d), 0];
  const lugs = [11, -11].map((d) => on(d, 20));
  const slot = on(0, 24);
  const middle = -stemLength / 2 - 2;
  const half = STEM_HEIGHT / 2;
  const bore = barrel([0, 0, -40], [0, 0, 40], 15.9, 0.1);
  const corners = [1, -1].flatMap((y) => [1, -1].map((z) => [y, z]));
  const body = melt(
    7,
    barrel(up(-half), up(half), 19.6, 1.6),
    block([middle, 0, 0], [stemLength / 2 - 4, 14.5, 15], 9),
    barrel([0, 0, -21.5], [0, 0, 21.5], 21, 2),
  );
  const ears = (x: number, depth: number) =>
    corners.map(([y, z]) =>
      block([x, 20.5 * y, 14.8 * z], [depth, 6, 6.4], 2.4),
    );
  stem.solid(
    sculpt(
      carve(
        0.8,
        melt(
          4,
          body,
          ...lugs.map(([x, y]) => block([x, y, 0], [6.5, 5.6, 12], 2.6)),
          ...ears(-7, 7),
        ),
        bore,
        // In front of it: the face plate
        block([40, 0, 0], [40.8, 60, 60], 0.1),
        // Slot closed by the bolts
        block([...slot, 0], [12, 40, 0.8], 0.1),
      ),
      [-stemLength - 38, -36, -26, 6, 36, 26],
      1.15,
    ),
    m.black,
  );
  const cover = carve(
    1.6,
    melt(4, barrel([0, 0, -21.5], [0, 0, 21.5], 20, 1.6), ...ears(4.5, 4)),
    block([18, 0, 0], [8, 8.5, 12], 4),
  );
  stem.solid(
    sculpt(
      carve(
        0.6,
        cover,
        bore,
        block([-40, 0, 0], [40.8, 60, 60], 0.1),
        ...spotFaces(8.4, [20.5, 14.8], 3.7),
      ),
      [-2, -32, -26, 26, 32, 26],
      1,
    ),
    m.black,
  );
  for (const [y, z] of corners) {
    addSocketHead(
      stem,
      v3(8.4, 20.5 * y, 14.8 * z),
      v3(1),
      [3.7, 2.4],
      [m.steel, m.rubber],
    );
  }
  for (const [i, side] of [1, -1].entries()) {
    addSocketHead(
      stem,
      v3(lugs[i][0] - 1, lugs[i][1], 11.9 * side),
      v3(0, 0, side),
      [3.6, 2],
      [m.steel, m.rubber],
    );
  }
  for (const side of [1, -1]) {
    stem.add(
      decal("BIKE3D", (x, y) => v3(middle + side * x, y, side * 15.12), {
        height: 9,
        color: "#8d9095",
        font: "italic 800 $px sans-serif",
      }),
    );
  }
  return stem;
}

/** Half size of the saddle, and of its cut-out */
const SADDLE_REAR = -128;
const SADDLE_FRONT = 118;
const saddleWidth = splined(
  [-128, 48],
  [-105, 66],
  [-78, 75],
  [-50, 71],
  [-5, 45],
  [38, 26],
  [80, 21],
  [118, 20],
);

/**
 * Cradle and bridge holding the rails: an ear along each rail, narrow arms
 * between the ears and the bolts
 */
function saddleClamp(m: Materials): Part {
  const part = new Part();
  const half = (ear: number, middle: number, height: number): Solid => {
    const ears = [22, -22].map((z) => block([0, ear, z], [18, 4, 6.2], 3));
    const notches = [1, -1].flatMap((x) =>
      [1, -1].map((z) =>
        barrel([x * 23, -70, z * 12], [x * 23, -30, z * 12], 10.5, 0.5),
      ),
    );
    return carve(
      1.5,
      melt(5, block([0, middle, 0], [21, height, 24], 2.5), ...ears),
      ...notches,
      // Pocket between the bolts
      block([0, middle + Math.sign(middle - ear) * 5, 0], [7, 4, 9], 2),
      ...[22, -22].map((z) => barrel([-60, -49, z], [60, -49, z], 3.55, 0.2)),
    );
  };
  // They do not touch: a gap stays open between the two halves
  const split = (solid: Solid, side: number): Solid => {
    return (x, y, z) => corner(solid(x, y, z), side * (y + 49) + 0.7);
  };
  const cradle = split(half(-52, -55, 3.3), 1);
  const bridge = split(half(-46, -43.4, 3.2), -1);
  part.solid(sculpt(cradle, [-24, -62, -31, 24, -47, 31], 0.8), m.black);
  part.solid(sculpt(bridge, [-24, -51, -31, 24, -37, 31], 0.8), m.black);
  return part;
}

/** Saddle, centered on the seatpost clamp; the origin is on its top */
export function createSaddle(m: Materials): Part {
  const part = new Part();
  const middle = (SADDLE_REAR + SADDLE_FRONT) / 2;
  const length = (SADDLE_FRONT - SADDLE_REAR) / 2;
  const power = (v: number, p: number) => Math.sign(v) * Math.abs(v) ** p;
  const outer = (a: number, inset: number): [number, number] => {
    const x = middle + (length - inset) * Math.cos(a);
    return [
      x,
      (saddleWidth(x) - inset) * power(Math.sin(a), x > middle ? 0.62 : 0.5),
    ];
  };
  const hole = (a: number): [number, number] => {
    const c = Math.cos(a);
    const x = 8 + 63 * c;
    return [x, (x < 0 ? 11 : 9) * power(Math.sin(a), 0.85)];
  };
  // Raised at the rear, wings going down along the thighs
  const wave = splined(
    [-128, 9],
    [-70, 3],
    [-10, -2],
    [70, 1],
    [105, -1],
    [118, -5],
  );
  const top = (x: number, z: number) => {
    const k = Math.min(1, Math.abs(z) / saddleWidth(x));
    const drop = splined(
      [-128, 14],
      [-70, 32],
      [0, 30],
      [60, 17],
      [118, 10],
    )(x);
    // Shallow channel before and after the hole
    const channel =
      3.5 *
      Math.exp(-((z / 9) ** 2)) *
      splined([-110, 0], [-70, 1], [70, 1], [95, 0])(x);
    return wave(x) - drop * k ** 2.7 - channel;
  };

  /**
   * Skin going from the hole to the edge on the top, and back below: rows are
   * the distance from the hole, columns go around the saddle
   */
  const around = 84;
  const skin = (rows: { k: number; depth: number; inset: number }[]) => {
    const positions: number[] = [];
    const index: number[] = [];
    rows.forEach(({ k, depth, inset }, i) => {
      for (let j = 0; j < around; j++) {
        const a = (2 * Math.PI * j) / around;
        const [x0, z0] = hole(a);
        const [x1, z1] = outer(a, inset);
        const x = x0 + (x1 - x0) * k;
        const z = z0 + (z1 - z0) * k;
        positions.push(x, top(x, z) - depth, z);
        const next = (i + 1) % rows.length;
        const p = i * around + j;
        const q = i * around + ((j + 1) % around);
        const [r, s] = [p, q].map((v) => v + (next - i) * around);
        index.push(p, q, r, q, s, r);
      }
    });
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(positions, 3),
    );
    geometry.setIndex(index);
    geometry.computeVertexNormals();
    return geometry;
  };
  const steps = [0.02, 0.08, 0.2, 0.34, 0.48, 0.62, 0.75, 0.86, 0.94];
  part.solid(
    skin([
      { k: 0, depth: 9, inset: 0 },
      { k: 0, depth: 2.5, inset: 0 },
      ...steps.map((k) => ({
        k,
        depth: 1.6 * Math.max(0, 1 - k / 0.08) ** 2,
        inset: 0,
      })),
      { k: 0.985, depth: 0.8, inset: 0 },
      { k: 1, depth: 3, inset: 0 },
      { k: 1, depth: 7, inset: 0 },
      { k: 1, depth: 10, inset: 1.5 },
      { k: 0.96, depth: 10.5, inset: 1.5 },
    ]),
    m.saddle,
  );
  part.solid(
    skin([
      { k: 0, depth: 6, inset: 3 },
      { k: 0.5, depth: 6, inset: 3 },
      { k: 1, depth: 8, inset: 3 },
      { k: 1, depth: 12, inset: 3 },
      { k: 0.75, depth: 12, inset: 3 },
      { k: 0.4, depth: 12, inset: 3 },
      { k: 0.05, depth: 11, inset: 3 },
    ]),
    m.carbon,
  );

  // Holes for the air, in rows along the thighs
  const holes: THREE.Matrix4[] = [];
  const facing = new THREE.Quaternion();
  const onTop = (x: number, z: number) => v3(x, top(x, z), z);
  for (let i = 0; i < 26; i++) {
    for (let j = 0; j < 9; j++) {
      const x = -92 + 3.6 * i + 1.8 * (j % 2);
      const across = (18 + 3.4 * j) * (1 - Math.max(0, x + 60) * 0.0065);
      // The pattern gets narrower at both ends
      if (Math.abs(j - 4) > 5 - 4.5 * (Math.abs(x + 46) / 48) ** 2) continue;
      for (const side of [1, -1]) {
        const z = side * across;
        const normal = onTop(x, z + 1)
          .sub(onTop(x, z - 1))
          .cross(onTop(x + 1, z).sub(onTop(x - 1, z)))
          .normalize();
        facing.setFromUnitVectors(LATERAL, normal);
        holes.push(
          new THREE.Matrix4().compose(
            onTop(x, z).addScaledVector(normal, 0.08),
            facing,
            v3(1, 1, 1),
          ),
        );
      }
    }
  }
  part.add(instanced(new THREE.CircleGeometry(0.75, 10), m.pit, holes));
  for (const side of [1, -1]) {
    part.add(
      decal(
        "BIKE3D",
        (x, y) => {
          const u = 78 + side * x;
          const p = onTop(u, side * (saddleWidth(u) * 0.8 - 0.55 * y));
          return p.add(v3(0, 0.35, side * 0.3));
        },
        { height: 8, color: "#a9acb0", font: "italic 800 $px sans-serif" },
      ),
    );
  }

  // Rails
  for (const side of [1, -1]) {
    part.solid(
      sweep(
        curveThrough([
          v3(-108, -14, side * 34),
          v3(-96, -20, side * 32),
          v3(-66, -41, side * 25),
          v3(-44, -48, side * 22),
          v3(0, -49, side * 22),
          v3(36, -48, side * 21.5),
          v3(58, -42, side * 17),
          v3(90, -21, side * 9),
          v3(102, -14, side * 8),
        ]),
        { section: ellipse(3.5), segments: 48, radial: 10 },
      ),
      m.alloy,
    );
    const socket = new RoundedBoxGeometry(22, 12, 14, 2, 4);
    socket.translate(-106, -11, side * 34);
    part.solid(socket, m.carbon);
  }
  const nose = new RoundedBoxGeometry(24, 10, 26, 2, 4);
  nose.translate(100, -13, 0);
  part.solid(nose, m.carbon);

  // Clamp: forged cradle on the post, upper bridge, and their two bolts
  part.add(keep("saddle clamp", () => saddleClamp(m)));
  for (const x of [-15, 15]) {
    // Tight: the head and its washer touch the cradle, the nut the yoke
    part.solid(rod(v3(x, -60, 0), v3(x, -36, 0), 2.5), m.steel);
    part.solid(rod(v3(x, -59.6, 0), v3(x, -58.3, 0), 5.6), m.steel);
    part.solid(rod(v3(x, -62, 0), v3(x, -59.6, 0), 4.4), m.steel);
    addSocketHead(part, v3(x, -62), v3(0, -1), [4.4, 3], [m.steel, m.black]);
    part.solid(rod(v3(x, -40.2, 0), v3(x, -37, 0), 4.4), m.steel);
  }
  return part;
}

const SADDLE_HEIGHT = 745;
const RAIL_CLAMP = 49;

/** Top of the saddle, above its clamp which is on the seat tube axis */
export function saddlePosition(p: GeometryParams, g: BikeGeometry): Point {
  const height = Math.max(SADDLE_HEIGHT, p.seattubeCT + 110);
  const top = along(g.bb, g.seatAxis, height);
  const x = top.x - (RAIL_CLAMP * g.seatAxis.x) / g.seatAxis.y;
  return { x, y: top.y };
}

/** Aero seatpost, in the shape of the seat tube, with a narrow head */
export function createSeatpost(
  m: Materials,
  p: GeometryParams,
  g: BikeGeometry,
): Part {
  const part = new Part();
  const saddle = saddlePosition(p, g);
  const base = at(along(g.j, g.seatAxis, -40));
  const head = at({ x: saddle.x, y: saddle.y - RAIL_CLAMP - 5 });
  const length = base.distanceTo(head);
  const below = (d: number) => 1 - d / length;
  part.solid(
    sweep(curveThrough([base, head]), {
      side: LATERAL,
      section: ellipse(
        splined([0, 12.6], [below(55), 12.6], [below(12), 17], [1, 17]),
        splined([0, 18], [below(60), 18], [below(15), 13], [1, 13]),
        2.3,
      ),
      segments: 24,
      radial: 28,
    }),
    m.carbon,
  );
  return part;
}
