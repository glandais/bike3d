import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import type { BarSizes, Cockpit } from "../../cockpit.ts";
import {
  along,
  deg2rad,
  headTubeTop,
  type BikeGeometry,
  type Point,
} from "../../geometry.ts";
import { barFit } from "../bar-fit.ts";
import { decal } from "../decals.ts";
import type { Materials } from "../materials.ts";
import { BarPlace } from "../rider/bar-place.ts";
import { addSpacers } from "../metal/stem.ts";
import {
  type Blade,
  type Ray,
  type Station,
  bladeSolid,
  etched,
  hollowBlade,
} from "./blade.ts";
import { common } from "./forging.ts";
import type { GpsScreen } from "./gps-screen.ts";
import { addComputer } from "./mount.ts";
import { BAND, type Taped, finishingTape, tapeOver } from "./tape.ts";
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
/** Height of the cover of the headset, and of the stem */
export const COVER = 5;
export const STEM_HEIGHT = 40;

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
const LEVER_ANGLE = 0.06;

export interface BarShape {
  /** Half handlebar, from the stem to the end of the drop */
  points: [x: number, y: number, z: number][];
  /** Where the levers are clamped, and how much they go up */
  lever: [x: number, y: number, z: number];
  angle: number;
  /** How much they lean outwards, in radians */
  tilt?: number;
  /** Half sizes without tape, along its first part and across it */
  bare: [along: (t: number) => number, across: (t: number) => number];
  material?: keyof Materials;
  /** Not round in the middle: the mount of the computer is under it */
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

/** Along a curve, to the closest place to a point */
function distanceTo(curve: THREE.Curve<THREE.Vector3>, p: THREE.Vector3) {
  const steps = 200;
  let [best, near] = [0, Infinity];
  for (let i = 0; i <= steps; i++) {
    const far = curve.getPointAt(i / steps).distanceTo(p);
    if (far < near) [best, near] = [i / steps, far];
  }
  return best * curve.getLength();
}

/** How far the end plug goes over the tape, mm */
const PLUGGED = 1.5;

/** Handlebar with tape and shifters, centered on the stem clamp */
export function createHandlebar(
  m: Materials,
  gps: GpsScreen | null,
  shape: BarShape,
  /** Without it, there are no levers */
  hood?: HoodShape,
  /** Housings under the tape of a side, which come out of it */
  hoses: (side: number) => Taped[] = () => [],
): Part {
  const part = new Part();
  const { points, lever: place, angle, tilt = 0, bare } = shape;
  const { taped: from } = shape;
  const shapes = hood && leverShapes(hood, shape);
  const closer = hood ? leverReach(hood, shape).closer : 0;
  for (const side of [1, -1]) {
    const bar = curveThrough(points.map(([x, y, z]) => v3(x, y, side * z)));
    // A wide bar gets as narrow as the band which holds the tape
    const band = shape.radius(0) + 1.2;
    const length = bar.getLength();
    const bareLength = (from + 0.02) * length;
    const narrowed = (t: number) => {
      const before = from * length - BAND - t * bareLength;
      const wide = bare[0](t);
      return THREE.MathUtils.lerp(
        Math.min(wide, band - 0.6),
        wide,
        THREE.MathUtils.smoothstep(before, 0, 26),
      );
    };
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
          section: ellipse(narrowed, bare[1]),
          segments: 32,
          radial: 24,
        },
      ),
      m[shape.material ?? "black"],
    );

    // Tape: wrapped, each turn slightly overlaps the previous one
    const taped = curveThrough(
      Array.from({ length: 60 }, (_, i) =>
        bar.getPointAt(from + ((1 - from) * i) / 59),
      ),
    );
    const turns = 21;
    const clamp = v3(place[0], place[1], side * place[2]);
    const under = hoses(side);
    const over = tapeOver(taped, under, distanceTo(taped, clamp));
    const tapeLength = taped.getLength();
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
          const wide = over(t * tapeLength, theta, r);
          return [wide * Math.cos(theta), wide * Math.sin(theta)];
        },
        segments: 190,
        radial: under.length ? 48 : 22,
      }),
      m.tape,
    );
    // Finishing tape and end plug
    const start = taped.getPointAt(0);
    const dir = taped.getTangentAt(0);
    part.solid(
      finishingTape(start, dir, [-BAND, 6], (theta) => over(0, theta, band)),
      m.black,
    );
    // As wide as the last turn, which it holds
    const end = shape.radius(1) + 1;
    const plug = part.solid(
      turned(
        [
          [0, -PLUGGED],
          [end, -PLUGGED],
          [end, 1.4],
          [end - 2.3, 3.4],
          [0, 4],
        ],
        { segments: 40, crease: 0.9 },
      ),
      m.black,
    );
    plug.position.copy(bar.getPointAt(1));
    plug.quaternion
      .setFromUnitVectors(v3(-1), bar.getTangentAt(1))
      .multiply(new THREE.Quaternion().setFromUnitVectors(LATERAL, v3(-1)));

    if (!hood || !shapes) continue;
    const lever = createLever(m, side, hood, shapes, closer);
    lever.position.set(place[0], place[1], side * place[2]);
    lever.rotation.set(-side * tilt, 0, angle + (hood.pitch ?? 0));
    part.add(lever);
  }
  if (gps) addComputer(part, m, gps, !shape.slim);
  let solids: [Solid, Solid] | undefined;
  const lever = hood && {
    hood,
    bar: shape,
    solids: () => (solids ??= leverSolids(hood, shape)),
  };
  const girth = (at: number, length: number): [number, number] => {
    const t = at / length;
    if (t < from) return [0, 1].map((k) => bare[k](t / (from + 0.02))) as Pair;
    // The edges of its turns
    const r = shape.radius((t - from) / (1 - from)) + 0.7;
    return [r, r];
  };
  const radius = shape.radius(0.5);
  part.add(new BarPlace({ half: points, radius, girth, lever }));
  return part;
}

type Pair = [x: number, y: number];

/** Moulded parts of the right lever, seen from its side */
export interface HoodShape {
  /** From the top of its mouth, forwards; it ends with the mouth, upwards */
  outline: Pair[];
  /** How many points of it, at its end, follow the tape */
  mouth?: number;
  bracket: Pair[];
  pivot: [number, number];
  /** Under the middle of the palm, on its top */
  palm: [number, number];
  /**
   * From the axes of its outline to those of a bar, upwards, in radians: the
   * palm is then level on any lever, but for the angle of the bar
   */
  pitch?: number;
  /** Half width, and how much it leans towards the middle of the bar */
  width: (x: number, y: number) => number;
  lean: (x: number, y: number) => number;
  /** Radius of the edges, when it is not the same everywhere */
  edge?: (x: number, y: number) => number;
  /** Depth of the ribs on the sides of the grip */
  ribs?: (x: number, y: number) => number;
  lever: PlainLever | TracedLever;
}

/** Paddles in one block, and a blade whose section hardly changes */
export interface PlainLever {
  /** Paddles behind the blade, and the gap between two of them */
  buttons: Pair[];
  gap?: Pair[];
  /** Middle of the blade, downwards */
  blade: [x: number, y: number, z: number][];
  text?: string;
}

/** A plate behind the blade */
export interface Paddle {
  outline: Pair[];
  /** Its outer face, across the bike, and the lines moulded in it */
  outer: (x: number, y: number) => number;
  lines?: Ray[][];
  thickness: number;
  /** Radius of its edges */
  round?: number;
  /** Part which goes under another one, which is so much lower */
  under?: { outline: Pair[]; by: number };
}

/** Each part has its own shape, from photos */
export interface TracedLever {
  /** Pieces of the bracket, with a joint between them */
  pieces: Pair[][];
  /** Room of the blade under them, and its half width */
  slot?: { outline: Pair[]; half: number };
  /** Moulded in the rubber */
  lines: Ray[][];
  blade: {
    stations: Station[];
    /** Length of its rounded ends */
    ends: [top: number, tip: number];
    /** Part of its length where its outer side is lighter */
    painted: [number, number];
    /** Marking, on its front or on its outer side; at: along it */
    text: {
      on: "front" | "side";
      at: number;
      height: number;
      color?: string;
    };
  };
  paddles: Paddle[];
  /** Pins and screws, from one end to the other */
  pins: {
    from: [number, number, number];
    to: [number, number, number];
    radius: number;
    material: keyof Materials;
  }[];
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

export const CUSTOM_BAR: BarShape = {
  points: BAR,
  lever: LEVER,
  angle: LEVER_ANGLE,
  bare: [
    splined([0, 15.9], [0.42, 15.9], [0.85, 12.2]),
    splined([0, 15.9], [0.42, 15.9], [0.85, 12.2]),
  ],
  taped: 0.24,
  radius: () => 14.5,
};

/** Bounds of some points, with some room around them */
const around = (
  points: Pair[],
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

/** Without the points which are on a straight line between others */
function simplified(points: Pair[]): Pair[] {
  const [[ax, ay], [bx, by]] = [points[0], points[points.length - 1]];
  const length = Math.hypot(bx - ax, by - ay) || 1;
  const off = points.map(([x, y]) =>
    Math.abs(((x - ax) * (by - ay) - (y - ay) * (bx - ax)) / length),
  );
  const far = off.indexOf(Math.max(...off));
  if (off[far] < 0.08) return [points[0], points[points.length - 1]];
  return [
    ...simplified(points.slice(0, far + 1)).slice(0, -1),
    ...simplified(points.slice(far)),
  ];
}

/** The lip of a hood may be this far from the tape: its edge is round */
const OPEN = 5.1;
/** The same for the rest of its mouth */
const CLOSED = 1;

/**
 * The rubber of the mouth goes down to the tape, when the bar has not the bend
 * which its shape was drawn for: the rest of the hood stays the same.
 */
function seated(
  { outline, mouth, pitch = 0 }: HoodShape,
  bar: BarShape,
): Pair[] {
  if (!mouth) return outline;
  const { points, taped, radius, lever, angle, tilt = 0 } = bar;
  const place = new THREE.Object3D();
  place.position.set(...lever);
  place.rotation.set(-tilt, 0, angle + pitch);
  place.updateMatrix();
  const toLever = place.matrix.invert();
  const curve = curveThrough(points.map((p) => v3(...p)));
  const tape = Array.from({ length: 121 }, (_, i) => {
    const t = i / 120;
    return {
      p: curve.getPointAt(t).applyMatrix4(toLever),
      r: radius(Math.max(0, (t - taped) / (1 - taped))) + 0.5,
    };
  });
  /** From a point to the tape, when it is too far from it */
  const drop = ([x, y]: Pair, open: number): Pair => {
    let [far, dx, dy] = [Infinity, 0, 0];
    for (const { p, r } of tape) {
      const d = Math.hypot(p.x - x, p.y - y, p.z);
      if (d - r >= far) continue;
      [far, dx, dy] = [d - r, (p.x - x) / d, (p.y - y) / d];
    }
    const by = Math.max(0, far - open);
    return [dx * by, dy * by];
  };
  const last = outline.length - mouth;
  const lip = drop(outline[0], OPEN);
  return outline.map(([x, y], i) => {
    const k = i === 1 ? 0.45 : 1;
    const [dx, dy] = i < 2 ? lip : i < last ? [0, 0] : drop([x, y], CLOSED);
    return [x + k * dx, y + k * dy];
  });
}

/** Smooth outline of a hood */
function outlineOf(outline: Pair[], lever: HoodShape["lever"]): Pair[] {
  const curve = new THREE.CatmullRomCurve3(
    outline.map(([x, y]) => v3(x, y)),
    true,
  );
  const points = curve
    .getPoints("pieces" in lever ? 8 * outline.length : 64)
    .slice(0, -1)
    .map(({ x, y }): [number, number] => [x, y]);
  if (!("pieces" in lever)) return points;
  const half = points.length / 2;
  return [
    ...simplified(points.slice(0, half + 1)).slice(0, -1),
    ...simplified([...points.slice(half), points[0]]).slice(0, -1),
  ];
}

/** The rubber, with what it covers */
function hoodSolid(shape: HoodShape, bar: BarShape): Solid {
  const { width: hoodWidth, lean: hoodLean, ribs: grooves, lever } = shape;
  const { edge: radius = () => 11 } = shape;
  const outline = polygonField(outlineOf(seated(shape, bar), lever));
  // Seen from the side, which is asked again by the next cells across
  let [lastX, lastY] = [NaN, NaN];
  let [edge, d, lean, width, rib] = [0, 0, 0, 0, 0];
  return (x, y, across) => {
    if (x !== lastX || y !== lastY) {
      [lastX, lastY] = [x, y];
      edge = radius(x, y);
      d = edge - outline(x, y);
      lean = hoodLean(x, y);
      width = hoodWidth(x, y);
      rib = grooves ? grooves(x, y) : 0;
    }
    const h = Math.abs(across - lean) - width + edge;
    // Ribs on both sides of the grip
    return corner(d, h) - edge + (h > edge * 0.6 ? rib : 0);
  };
}

/**
 * What a hand touches on a right lever, in its axes, without its details: the
 * hood, then the blade with its paddles
 */
function leverSolids(shape: HoodShape, bar: BarShape): [Solid, Solid] {
  const { pivot, lever } = shape;
  const hood = hoodSolid(shape, bar);
  const { closer } = leverReach(shape, bar);
  const [sin, cos] = [Math.sin(closer), Math.cos(closer)];
  const blade = bladeSolid(
    "pieces" in lever ? lever.blade.stations : plainStations(lever.blade),
  );
  const plates =
    "pieces" in lever
      ? lever.paddles.map(({ outline, outer, thickness }): Solid => {
          const flat = slab(polygonField(outline), -thickness, 0, 0.1);
          return (x, y, z) => flat(x, y, z - outer(x, y));
        })
      : [slab(polygonField(lever.buttons), -1, 8, 0.1)];
  const moving: Solid = (x, y, z) => {
    // It was turned around its pivot
    const [dx, dy] = [x - pivot[0], y - pivot[1]];
    const u = pivot[0] + dx * cos - dy * sin;
    const v = pivot[1] + dx * sin + dy * cos;
    let least = blade(u, v, z);
    for (const plate of plates) least = Math.min(least, plate(u, v, z));
    return least;
  };
  return [hood, moving];
}

/** A plain blade as the sections of a hollow one */
const plainStations = (
  blade: PlainLever["blade"],
): Pick<Station, "front" | "back" | "across">[] =>
  blade.map(([x, y, z], i) => {
    const t = i / (blade.length - 1);
    const [half, deep] = [11 - 4 * t, 7 - 2.5 * t];
    return {
      front: [x + deep, y],
      back: [x - deep, y],
      across: [z - half, z + half],
    };
  });

function leverShapes(shape: HoodShape, bar: BarShape) {
  const { lever } = shape;
  const hood = hoodSolid(shape, bar);
  const bracket = polygonField(shape.bracket);
  const [x0, y0, x1, y1] = around(shape.outline, 5);
  const bounds = [x0, y0, -26, x1, y1, 26] as const;
  const rubber = sculpt(
    carve(1, hood, slab(bracket, -40, 40, 0.1)),
    [...bounds],
    1.25,
  );
  if ("pieces" in lever)
    return { rubber, ...tracedShapes(hood, lever, [...bounds]) };
  const holder = sculpt(
    (x, y, across) => Math.max(hood(x, y, across) + 0.7, 0.3 - bracket(x, y)),
    [...bounds],
    1.1,
  );
  // Shift buttons behind the blade: two plates, the lower one is ribbed
  const buttons = polygonField(lever.buttons, 1.5);
  const middle = 3.5;
  const flat = slab(buttons, middle - 4.5, middle + 4.5, 2);
  const ribbed: Solid = (x, y, across) => {
    const u = y - 0.35 * x;
    const grip =
      lever.gap && u < -87 && x < 70
        ? 0.35 * Math.cos((u * 2 * Math.PI) / 2.6)
        : 0;
    return flat(x, y, across) + grip;
  };
  const [u0, v0, u1, v1] = around(lever.buttons, 5);
  const plates = sculpt(
    lever.gap
      ? carve(0.6, ribbed, slab(polygonField(lever.gap), -20, 20, 0.1))
      : ribbed,
    [u0, v0, middle - 8, u1, v1, middle + 8],
    0.8,
  );
  return {
    rubber,
    molded: [holder],
    plates: [plates],
    blade: null,
    lines: [],
    plateLines: [],
  };
}

/** Where the middle finger pulls from the drops: along the blade, from its tip */
const PULLED = 42;
/** Longest reach of a usual hand, from the back of the tape to the blade, mm */
const HAND = 90;
/** The screw of the reach does not turn the blade more, rad */
const MOST = 0.2;

/** From the drops to the front of the blade, and how much its screw turns it */
export function leverReach(
  { pivot, pitch = 0, lever: shape }: HoodShape,
  { points, lever, angle, radius }: BarShape,
): { reach: number; closer: number } {
  const front =
    "pieces" in shape
      ? shape.blade.stations.map(({ front: [x, y] }) => v3(x, y))
      : shape.blade.map(([x, y]) => v3(x + 5, y));
  let [i, up] = [front.length - 1, 0];
  let finger = front[i];
  for (; i > 0; i--) {
    const length = front[i].distanceTo(front[i - 1]);
    if (up + length >= PULLED) {
      finger = front[i].clone().lerp(front[i - 1], (PULLED - up) / length);
      break;
    }
    up += length;
  }
  const bar = curveThrough(points.map(([x, y]) => v3(x, y))).getPoints(200);
  const axis = v3(0, 0, 1);
  const place = v3(lever[0], lever[1]);
  const hinge = v3(...pivot);
  const reachAt = (closer: number) => {
    const p = finger
      .clone()
      .sub(hinge)
      .applyAxisAngle(axis, -closer)
      .add(hinge)
      .applyAxisAngle(axis, angle + pitch)
      .add(place);
    return Math.min(...bar.map((b) => b.distanceTo(p))) + radius(0.6);
  };
  let closer = 0;
  while (closer < MOST && reachAt(closer) > HAND) closer += 0.005;
  return { reach: reachAt(closer), closer };
}

/** Clear joint between the pieces of a hood */
const JOINT = 0.35;

function tracedShapes(
  hood: Solid,
  { pieces, slot, lines, blade, paddles }: TracedLever,
  bounds: [number, number, number, number, number, number],
) {
  const room =
    slot && slab(polygonField(slot.outline), -slot.half, slot.half, 1);
  const covers = pieces.map((outline) => {
    const inside = polygonField(outline);
    const piece = common(
      1.2,
      (x, y, z) => hood(x, y, z) + 0.15,
      // Closed below the surface, where another piece starts
      (x, y, z) =>
        Math.max(JOINT - inside(x, y), -0.8) -
        (JOINT + 0.8) * THREE.MathUtils.smoothstep(-hood(x, y, z), 1, 2),
    );
    const [x0, y0, x1, y1] = around(outline, 3);
    return sculpt(
      room ? carve(0.8, piece, room) : piece,
      [
        Math.max(x0, bounds[0]),
        Math.max(y0, bounds[1]),
        bounds[2] + 6,
        Math.min(x1, bounds[3]),
        Math.min(y1, bounds[4]),
        bounds[5] - 6,
      ],
      1.15,
    );
  });
  const plates = paddles.map(
    ({ outline, outer, lines, thickness, round = 1, under }) => {
      const plate = (points: Pair[], by: number): Solid => {
        const flat = slab(polygonField(points, round), -thickness, -by, round);
        return (x, y, z) => flat(x, y, z - outer(x, y));
      };
      const all = under ? [...outline, ...under.outline] : outline;
      const [x0, y0, x1, y1] = around(all, 4);
      const heights = all.map(([x, y]) => outer(x, y));
      const face = plate(outline, 0);
      const solid = under
        ? melt(0, face, plate(under.outline, under.by))
        : face;
      const low = Math.min(...heights) - thickness - 3;
      const high = Math.max(...heights) + 3;
      return {
        solid: sculpt(solid, [x0, y0, low, x1, y1, high], 0.8),
        lines: lines && etched(face, lines, 0.6),
      };
    },
  );
  return {
    molded: covers,
    plates: plates.map(({ solid }) => solid),
    blade: hollowBlade(blade.stations, blade.ends, blade.painted),
    lines: [etched(hood, lines)],
    plateLines: plates.flatMap(({ lines }) => lines ?? []),
  };
}

/** Hydraulic brake and shift lever; the origin is on the bar */
function createLever(
  m: Materials,
  side: number,
  hood: HoodShape,
  shapes: ReturnType<typeof leverShapes>,
  closer: number,
): Part {
  const { lever } = hood;
  const part = new Part();
  const shape = (geometry: THREE.BufferGeometry) =>
    side > 0 ? geometry : mirrored(geometry);
  part.solid(shape(shapes.rubber), m.hood);
  for (const molded of shapes.molded) part.solid(shape(molded), m.molded);
  for (const line of shapes.lines)
    part.solid(shape(line), m.pit).castShadow = false;
  // The blade and its paddles turn together around the pivot
  const moving = new Part();
  const pivot = v3(...hood.pivot);
  moving.rotation.z = -closer;
  moving.position.copy(pivot).sub(pivot.clone().applyEuler(moving.rotation));
  part.add(moving);
  for (const plate of shapes.plates) moving.solid(shape(plate), m.molded);
  for (const line of shapes.plateLines)
    moving.solid(shape(line), m.pit).castShadow = false;
  if ("pieces" in lever) {
    const { blade } = shapes;
    moving.solid(shape(blade!.body), m.anodized);
    moving.solid(shape(blade!.outside), m.alloy);
    for (const { from, to, radius, material } of lever.pins) {
      const [a, b] = [from, to].map(([x, y, z]) => v3(x, y, side * z));
      moving.solid(rod(a, b, radius), m[material]);
    }
    moving.add(bladeMarking(blade!, lever.blade.text, side));
    return part;
  }
  addPivot(part, m, side, hood);
  addPlainBlade(moving, m, side, lever);
  return part;
}

/** Both ends of the pivot of the blade, on the sides of the hood */
function addPivot(
  part: Part,
  m: Materials,
  side: number,
  { pivot, width, lean }: HoodShape,
): void {
  for (const s of [1, -1]) {
    const seat = side * lean(...pivot) + s * (width(...pivot) - 0.7);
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
}

const MARKING = { color: "#a9acb0", font: "italic 800 $px sans-serif" };

/** Along a hollow blade, read from its top */
function bladeMarking(
  blade: Blade,
  { on, at, height, color = MARKING.color }: TracedLever["blade"]["text"],
  side: number,
): THREE.Object3D {
  return decal(
    "BIKE3D",
    (x, y) => {
      const t = at + x / blade.length;
      const p =
        on === "front"
          ? blade.front(t, -side * y)
          : blade.side(t, 0.5 + (side * y) / 11);
      return p.setZ(side * p.z);
    },
    { ...MARKING, height, color },
  );
}

/** Forged blade */
function addPlainBlade(
  part: Part,
  m: Materials,
  side: number,
  { blade, text }: PlainLever,
): void {
  const spine = curveThrough(blade.map(([x, y, d]) => v3(x, y, side * d)));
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
  // Both ends are rounded
  const round = (r: number) => (t: number) =>
    r * Math.sqrt(Math.max(0.0004, 1 - t * t));
  for (const [t, height] of [
    [0, -5],
    [1, 2.6],
  ]) {
    const [end, out] = [spine.getPointAt(t), spine.getTangentAt(t)];
    part.solid(
      sweep(
        curveThrough([
          end.clone().addScaledVector(out, -0.002 * height),
          end.clone().addScaledVector(out, height),
        ]),
        {
          side: LATERAL,
          section: ellipse(round(width(t)), round(depth(t)), 2.4),
          segments: 20,
          radial: 28,
        },
      ),
      m.anodized,
    );
  }
  if (!text) return;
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
      { height: 8, ...MARKING },
    ),
  );
}

/** Center of the stem clamp; base: where the spacers start on this frame */
export function handlebarCenter(
  g: BikeGeometry,
  cockpit: Cockpit,
  base = COVER,
): Point {
  const foot = along(
    headTubeTop(g),
    g.steerAxis,
    -(base + cockpit.spacers + STEM_HEIGHT / 2),
  );
  return along(foot, stemDirection(g, cockpit), cockpit.stemLength);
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
  // Steerer: nothing is seen through the joints of the spacers
  column.solid(
    turned([
      [0, -4],
      [14.3, -4],
      [14.3, COVER + spacers + 4],
      [0, COVER + spacers + 4],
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

/**
 * Stem, spacers and headset: everything depending on the head tube; base: on
 * another frame, whose headset is already covered up to there
 */
export function createStem(
  m: Materials,
  g: BikeGeometry,
  cockpit: Cockpit,
  base?: number,
): Part {
  const part = new Part();
  const column =
    base === undefined ? createHeadsetCover(m, g, cockpit) : new Part();
  if (base !== undefined) {
    const [top, up] = [at(headTubeTop(g)), at(g.steerAxis).negate()];
    addSpacers(part, m, top, up, [base, base + cockpit.spacers]);
    column.position.copy(top);
    column.quaternion.setFromUnitVectors(LATERAL, up);
  }
  const clampTop = (base ?? COVER) + cockpit.spacers + STEM_HEIGHT;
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
  const center = handlebarCenter(g, cockpit, base);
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
        barrel([x * 26, -70, z * 12], [x * 26, -30, z * 12], 10.5, 0.5),
      ),
    );
    return carve(
      1.5,
      melt(5, block([0, middle, 0], [23, height, 24], 2.5), ...ears),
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
  part.solid(sculpt(cradle, [-26, -62, -31, 26, -47, 31], 0.8), m.black);
  part.solid(sculpt(bridge, [-26, -51, -31, 26, -37, 31], 0.8), m.black);
  return part;
}

/** Its clamp alone, at the same place under it */
export const createSaddleClamp = (m: Materials): THREE.Object3D =>
  keep("saddle clamp", () => saddleClamp(m));

/**
 * Saddle, centered on the seatpost clamp; the origin is on its top. The clamp
 * comes with it, unless the seatpost has its own.
 */
export function createSaddle(m: Materials, clamp = true): Part {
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

  if (!clamp) return part;
  // Clamp: forged cradle on the post, upper bridge, and their two bolts
  part.add(createSaddleClamp(m));
  for (const x of [-17, 17]) {
    // Tight: the head and its washer touch the cradle, the nut the yoke
    part.solid(rod(v3(x, -60, 0), v3(x, -36, 0), 2.5), m.steel);
    part.solid(rod(v3(x, -59.6, 0), v3(x, -58.3, 0), 5), m.steel);
    part.solid(rod(v3(x, -62, 0), v3(x, -59.6, 0), 4.4), m.steel);
    addSocketHead(part, v3(x, -62), v3(0, -1), [4.4, 3], [m.steel, m.black]);
    part.solid(rod(v3(x, -40.2, 0), v3(x, -37, 0), 4.4), m.steel);
  }
  return part;
}

/** From the rails to the origin of the saddle */
export const RAIL_CLAMP = 49;

/**
 * Top of the saddle, above its clamp which is on the seat tube axis; rails:
 * their height along it
 */
export function saddlePosition(rails: number, g: BikeGeometry): Point {
  const { x, y } = along(g.bb, g.seatAxis, rails);
  return { x, y: y + RAIL_CLAMP };
}

/** Aero seatpost, in the shape of the seat tube, with a narrow head */
export function createSeatpost(
  m: Materials,
  rails: number,
  g: BikeGeometry,
): Part {
  const part = new Part();
  const saddle = saddlePosition(rails, g);
  const base = at(along(g.j, g.seatAxis, -40));
  const head = at({ x: saddle.x, y: saddle.y - RAIL_CLAMP - 5 });
  const length = base.distanceTo(head);
  const below = (d: number) => 1 - d / length;
  part.solid(
    sweep(curveThrough([base, head]), {
      side: LATERAL,
      section: ellipse(
        splined([0, 12.6], [below(55), 12.6], [below(12), 17], [1, 17]),
        // Between the two bolts of the clamp
        splined([0, 18], [below(60), 18], [below(15), 9.8], [1, 9.8]),
        2.3,
      ),
      segments: 24,
      radial: 28,
    }),
    m.carbon,
  );
  return part;
}
