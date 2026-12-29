import * as THREE from "three";
import type { Cockpit } from "../../cockpit.ts";
import { deg2rad, headTubeTop, type BikeGeometry } from "../../geometry.ts";
import type { Materials } from "../materials.ts";
import { Printer } from "../metal/printer.ts";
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
} from "../sculpt.ts";
import { Part, addSocketHead, at, rod, splined, v3 } from "../shapes.ts";
import { BAR_RADIUS, boltSeat, spotFaces } from "../stem-bolts.ts";

type Pair = [number, number];

/** Part of a moulded stem, seen from its side: see MouldedStem */
export interface StemPiece {
  outline: Pair[];
  /** Radius of the corners of the outline, then of its edges */
  round: [corners: number, edges: number];
  /** Half width along the stem */
  width: Pair[];
  material: keyof Materials;
  /** Holes, or solids melted with it */
  holes?: Solid[];
  more?: Solid[];
  /** On the frame, under the spacers */
  cover?: boolean;
}

/**
 * Stem whose places are given from the middle of the top of the head tube:
 * forwards across the steerer, and upwards along it
 */
export interface MouldedStem {
  bar: Pair;
  /** The one which holds the bar comes first */
  pieces: StemPiece[];
  /** Shape of its spacers, from the height of the first one */
  spacer: { base: number; x: Pair; width: Pair[] };
  /** Around the bar; tilt: slope of its front, in degrees */
  clamp: {
    radius: number;
    half: number;
    tilt: number;
    bolts: [y: number, z: number];
    /** Hole in the middle of the cover, half sizes */
    slot?: Pair;
    material: keyof Materials;
  };
  marks?: (stem: Printer) => void;
}

/** Of the heads of the bolts on the bar */
const HEAD = 3.4;

/** Flat piece whose width changes, with round edges */
function moulded({
  outline,
  round: [corners, edges],
  width,
}: StemPiece): Solid {
  const shape = polygonField(
    outline.map(([x, y]) => inwards(outline, [x, y], corners)),
    corners,
  );
  const half = splined(...width);
  return (x, y, z) =>
    corner(edges - shape(x, y), Math.abs(z) - half(x) + edges) - edges;
}

/** Corner of a polygon once its sides have moved inside it */
function inwards(outline: Pair[], point: Pair, d: number): Pair {
  if (!d) return point;
  const n = outline.length;
  const i = outline.findIndex((p) => p[0] === point[0] && p[1] === point[1]);
  const [a, b, c] = [outline[(i + n - 1) % n], point, outline[(i + 1) % n]];
  const area = outline.reduce((sum, p, k) => {
    const q = outline[(k + 1) % n];
    return sum + p[0] * q[1] - q[0] * p[1];
  }, 0);
  const side = Math.sign(area);
  const normal = (p: Pair, q: Pair): Pair => {
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    return [(-side * (q[1] - p[1])) / l, (side * (q[0] - p[0])) / l];
  };
  const [n0, n1] = [normal(a, b), normal(b, c)];
  const k = d / Math.max(0.35, 1 + n0[0] * n1[0] + n0[1] * n1[1]);
  return [b[0] + k * (n0[0] + n1[0]), b[1] + k * (n0[1] + n1[1])];
}

/** Bounds of a piece, for the sculptor */
function boundsOf({ outline, width }: StemPiece): number[] {
  const [xs, ys] = [0, 1].map((k) => outline.map((p) => p[k]));
  const half = Math.max(...width.map(([, w]) => w)) + 3;
  return [
    Math.floor(Math.min(...xs)) - 4,
    Math.floor(Math.min(...ys)) - 4,
    -Math.ceil(half),
    Math.ceil(Math.max(...xs)) + 4,
    Math.ceil(Math.max(...ys)) + 4,
    Math.ceil(half),
  ];
}

/** The stem ends its foot there, ahead of the steerer; and its clamp starts */
const FOOT = 20;
const CLAMP = 22;
/** Highest spacer, and how much the stem covers the last one */
const SPACER = 10;
const COVERED = 3;

/** How the places on a stem move with the sizes of a cockpit */
export function stemFit(
  { bar }: MouldedStem,
  usual: Cockpit,
  { spacers, stemLength, stemAngle }: Cockpit,
): (place: Pair) => Pair {
  const end = (length: number, angle: number): Pair => [
    length * Math.cos(deg2rad(angle)),
    length * Math.sin(deg2rad(angle)),
  ];
  const [x0, y0] = end(usual.stemLength, usual.stemAngle);
  const [x1, y1] = end(stemLength, stemAngle);
  return ([x, y]) => {
    const t = (x - FOOT) / (bar[0] - CLAMP - FOOT);
    const k = Math.min(1, Math.max(0, t));
    return [x + k * (x1 - x0), y + spacers + k * (y1 - y0)];
  };
}

/** The same stem above its spacers, longer, shorter or with another slope */
export function fitMoulded(
  stem: MouldedStem,
  usual: Cockpit,
  cockpit: Cockpit,
): MouldedStem {
  const fit = stemFit(stem, usual, cockpit);
  const { spacers } = cockpit;
  const lift = new THREE.Matrix4().makeTranslation(0, spacers, 0);
  const { base, x, width } = stem.spacer;
  const count = Math.ceil(spacers / SPACER);
  const stack = Array.from({ length: count }, (_, i): StemPiece => {
    const y0 = base + (i * spacers) / count + (i ? 0.2 : 0);
    const last = i === count - 1;
    const y1 = base + ((i + 1) * spacers) / count + (last ? COVERED : -0.2);
    return {
      outline: [
        [x[0], y0],
        [x[1], y0],
        [x[1], y1],
        [x[0], y1],
      ],
      round: [0.4, Math.min(0.8, (y1 - y0) / 4)],
      width,
      material: "molded",
      cover: true,
    };
  });
  return {
    ...stem,
    bar: fit(stem.bar),
    pieces: [
      ...stem.pieces.map((piece) =>
        piece.cover
          ? piece
          : {
              ...piece,
              outline: piece.outline.map(fit),
              width: piece.width.map(([x, w]): Pair => [fit([x, 0])[0], w]),
              holes: piece.holes?.map((hole) => placed(lift, hole)),
            },
      ),
      ...stack,
    ],
  };
}

/** At the top of the head tube, with the axes of the steerer */
function onHeadTube(g: BikeGeometry): Part {
  const part = new Part();
  part.position.copy(at(headTubeTop(g)));
  part.rotation.z = Math.atan2(g.steerNormal.y, g.steerNormal.x);
  return part;
}

/** Steerer: nothing is seen through the joints of the pieces under the stem */
function addSteerer(part: Part, m: Materials, pieces: StemPiece[]): void {
  const heights = pieces.flatMap(({ cover, outline }) =>
    cover ? outline.map(([, y]) => y) : [],
  );
  if (!heights.length) return;
  const top = Math.max(...heights) + 4;
  part.solid(rod(v3(0, -4), v3(0, top), 13), m.black);
}

/** Only what is under the stem: the cover of the headset and the spacers */
export function createStemBase(
  m: Materials,
  g: BikeGeometry,
  { pieces }: MouldedStem,
): Part {
  const part = onHeadTube(g);
  for (const piece of pieces) {
    if (!piece.cover) continue;
    const bounds = boundsOf(piece) as Parameters<typeof sculpt>[1];
    part.solid(sculpt(moulded(piece), bounds, 1), m[piece.material]);
  }
  addSteerer(part, m, pieces);
  return part;
}

/** Where the bar is, on a bike */
export function barCenter(g: BikeGeometry, [x, y]: Pair): THREE.Vector3 {
  return at(headTubeTop(g))
    .addScaledVector(at(g.steerNormal), x)
    .addScaledVector(at(g.steerAxis), -y);
}

export function createMouldedStem(
  m: Materials,
  g: BikeGeometry,
  { bar, pieces, clamp, marks }: MouldedStem,
): Part {
  const part = onHeadTube(g);
  addSteerer(part, m, pieces);
  const { radius, half, tilt, bolts, slot } = clamp;
  const [by, bz] = bolts;
  const seat = boltSeat(by, HEAD);
  // On the bar, x: out of the cover
  const front = new THREE.Matrix4()
    .makeRotationZ(THREE.MathUtils.degToRad(tilt))
    .setPosition(...bar, 0);
  const corners = [1, -1].flatMap((y) => [1, -1].map((z) => [y, z]));
  const ears = (x: number, depth: number) =>
    corners.map(([y, z]) => box([x, by * y, bz * z], [depth, 5, 5.4], 2.2));
  const bore = barrel([0, 0, -60], [0, 0, 60], BAR_RADIUS, 0.1);

  pieces.forEach((piece, i) => {
    const { holes = [], more = [] } = piece;
    const bounds = boundsOf(piece);
    let solid = moulded(piece);
    if (more.length) solid = melt(5, solid, ...more);
    if (!i) {
      const around = melt(
        4,
        barrel([0, 0, -half], [0, 0, half], radius, 1.8),
        ...ears(-6, 6),
      );
      const cut = [bore, box([40, 0, 0], [40.5, by + 6, 70], 0.1)].map((tool) =>
        placed(front, tool),
      );
      solid = carve(0.8, melt(8, solid, placed(front, around)), ...cut);
      const wide = Math.max(bounds[5], half + 3);
      Object.assign(bounds, {
        1: Math.min(bounds[1], bar[1] - by - 10),
        2: -wide,
        3: Math.max(bounds[3], bar[0] + 14),
        4: Math.max(bounds[4], bar[1] + by + 10),
        5: wide,
      });
    }
    if (holes.length) solid = carve(0.6, solid, ...holes);
    const geometry = sculpt(solid, bounds as Parameters<typeof sculpt>[1], 1);
    part.solid(geometry, m[piece.material]);
    if (!i) marks?.(new Printer(part, geometry));
  });

  const cover = carve(
    0.7,
    melt(
      4,
      barrel([0, 0, -half], [0, 0, half], radius - 0.8, 1.8),
      ...ears(0.4 + seat / 2, seat / 2),
    ),
    bore,
    box([-40, 0, 0], [40.7, 70, 70], 0.1),
    ...spotFaces(seat, bolts, HEAD),
    ...(slot ? [box([20, 0, 0], [12, ...slot], Math.min(...slot) - 0.1)] : []),
  );
  const holder = new Part();
  holder.applyMatrix4(front);
  const [tall, wide] = [Math.ceil(by) + 9, Math.ceil(half) + 3];
  holder.solid(
    sculpt(cover, [-2, -tall, -wide, 26, tall, wide], 0.9),
    m[clamp.material],
  );
  for (const [y, z] of corners) {
    addSocketHead(
      holder,
      v3(seat, by * y, bz * z),
      v3(1),
      [HEAD, 2.2],
      [m.black, m.pit],
    );
  }
  part.add(holder);
  return part;
}
