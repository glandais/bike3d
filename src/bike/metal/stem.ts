import * as THREE from "three";
import type { Cockpit } from "../../cockpit.ts";
import { along, type BikeGeometry } from "../../geometry.ts";
import type { Materials } from "../materials.ts";
import { type Solid, barrel, box, carve, melt, sculpt } from "../sculpt.ts";
import { addSocketHead, at, v3 } from "../shapes.ts";
import { BAR_RADIUS, boltSeat, spotFaces } from "../stem-bolts.ts";
import { addMesh, aligned, lathe, mergeMeshes } from "../tubes.ts";

export interface StemShape {
  /** From the steerer to the bar */
  length: number;
  /** From the square to the steerer, downwards, in degrees */
  lean: number;
  /**
   * Height of its clamp above the head tube, without the spacers, and half
   * height of the clamp
   */
  base: number;
  /** Height of the spacers under it: see fitStem */
  spacers?: number;
  half: number;
  /** Radius of the clamp on the steerer */
  radius: number;
  /** Extension from x0 to x1, with the bar at 0 */
  extension: (x0: number, x1: number) => Solid;
  /** Half width of the clamp on the bar, and place of its bolts */
  face: number;
  bolts: [y: number, z: number];
  material?: keyof Materials;
  bolt?: keyof Materials;
}

/** Thickness of the clamp on the bar around it */
const BAR_CLAMP = 20.2;
/** Of the heads of its bolts */
const HEAD = 3.6;
/** From the axis of the steerer to its bolts */
const BACK = 23.5;

/** Extension of a stem between two sections of half sizes [height, width] */
export const tapered =
  (
    [h0, w0]: [number, number],
    [h1, w1]: [number, number],
    r: number,
  ): StemShape["extension"] =>
  (x0, x1) =>
  (x, y, z) => {
    const t = Math.min(1, Math.max(0, (x - x0) / (x1 - x0)));
    const [h, w] = [h0 + t * (h1 - h0), w0 + t * (w1 - w0)];
    const dx = Math.abs(x - (x0 + x1) / 2) - (x1 - x0) / 2;
    const [dy, dz] = [Math.abs(y) - h + r, Math.abs(z) - w + r];
    const side =
      Math.hypot(Math.max(dy, 0), Math.max(dz, 0)) +
      Math.min(Math.max(dy, dz), 0) -
      r;
    return Math.max(side, dx);
  };

/** The same stem, with the sizes of a cockpit */
export const fitStem = (
  shape: StemShape,
  { spacers, stemLength, stemAngle }: Cockpit,
): StemShape => ({
  ...shape,
  spacers,
  length: stemLength,
  lean: -stemAngle,
});

/** Bottom of the stem, above the head tube */
const seatOf = ({ base, spacers = 0 }: StemShape) => base + spacers;

/** Of 10 mm, or about, around the steerer */
export function addSpacers(
  group: THREE.Object3D,
  { black }: Materials,
  top: THREE.Vector3,
  up: THREE.Vector3,
  /** Above the top of the head tube */
  [from, to]: [number, number],
): void {
  if (to <= from) return;
  const count = Math.max(1, Math.round((to - from) / 10));
  const h = (to - from) / count;
  const edge = Math.min(0.5, h / 4);
  for (let i = 0; i < count; i++) {
    const [y0, y1] = [from + i * h, from + (i + 1) * h];
    const profile: [number, number][] = [
      [0, y0],
      [16.8, y0],
      [17.3, y0 + edge],
      [17.3, y1 - edge],
      [16.8, y1],
      [0, y1],
    ];
    addMesh(group, aligned(lathe(profile, 48), top, up), black);
  }
}

/** Top cap, with the bolt of the headset; radius: of the stem */
export function addTopCap(
  group: THREE.Object3D,
  m: Materials,
  top: THREE.Vector3,
  up: THREE.Vector3,
  radius: number,
): void {
  const cap: [number, number][] = [
    [0, -0.4],
    [radius - 1.4, -0.4],
    [radius - 1.4, 1.6],
    [radius - 2.8, 3.4],
    [5.6, 3.8],
    [5.2, 2.4],
    [0, 2.4],
  ];
  addMesh(group, aligned(lathe(cap, 48), top, up), m.anodized);
  addSocketHead(
    group,
    top.clone().addScaledVector(up, 2.2),
    up,
    [4.6, 1.8],
    [m.polished, m.black],
  );
}

/** Slope of the extension, from the steerer to the bar */
const slopeOf = (g: BikeGeometry, { lean }: StemShape) =>
  Math.atan2(g.steerNormal.y, g.steerNormal.x) - THREE.MathUtils.degToRad(lean);

/** Middle of the bar, in the stem */
export function stemBar(g: BikeGeometry, shape: StemShape): THREE.Vector3 {
  const slope = slopeOf(g, shape);
  return stemFoot(g, shape).addScaledVector(
    v3(Math.cos(slope), Math.sin(slope)),
    shape.length,
  );
}

/** Middle of its clamp on the steerer */
export const stemFoot = (g: BikeGeometry, shape: StemShape): THREE.Vector3 =>
  at(along(g.s, g.steerAxis, -seatOf(shape) - shape.half));

/**
 * Stem with four bolts on the bar and two on the steerer, its top cap, and the
 * spacers under it
 */
export function createStem(
  m: Materials,
  g: BikeGeometry,
  shape: StemShape,
): { stem: THREE.Group; bar: THREE.Vector3; dir: THREE.Vector3 } {
  const { length, half, radius, face } = shape;
  const material = m[shape.material ?? "crank"];
  const bolt = m[shape.bolt ?? "anodized"];
  const lean = THREE.MathUtils.degToRad(shape.lean);
  const [sin, cos] = [Math.sin(lean), Math.cos(lean)];
  const onSteerer = (d: number, back = 0): [number, number] => [
    -length - d * sin - back * cos,
    d * cos - back * sin,
  ];
  const up = (d: number): [number, number, number] => [...onSteerer(d), 0];
  const bore = barrel([0, 0, -40], [0, 0, 40], BAR_RADIUS, 0.1);
  const [by, bz] = shape.bolts;
  const seat = boltSeat(by, HEAD);
  const corners = [1, -1].flatMap((y) => [1, -1].map((z) => [y, z]));
  const ears = (x: number, depth: number) =>
    corners.map(([y, z]) => box([x, by * y, bz * z], [depth, 5.4, 5.8], 2.2));
  const backs = [1, -1].map((y) => onSteerer(0.58 * half * y, BACK));
  const slot = onSteerer(0, BACK);
  const body = carve(
    0.8,
    melt(
      6,
      melt(
        9,
        barrel(up(-half), up(half), radius, 1.8),
        shape.extension(-length, -8),
      ),
      barrel([0, 0, -face], [0, 0, face], BAR_CLAMP, 1.6),
      ...backs.map(([x, y]) => barrel([x, y, -10], [x, y, 10], 5.4, 1.2)),
      ...ears(-6.4, 6),
    ),
    bore,
    box([40, 0, 0], [40.6, 60, 60], 0.1),
    // Slot closed by the bolts
    box([slot[0], slot[1], 0], [12, 40, 0.8], 0.1),
  );
  const cover = carve(
    0.7,
    melt(
      4,
      barrel([0, 0, -face], [0, 0, face], BAR_CLAMP - 0.6, 1.6),
      ...ears(0.4 + seat / 2, seat / 2),
    ),
    bore,
    box([-40, 0, 0], [40.8, 60, 60], 0.1),
    ...spotFaces(seat, shape.bolts, HEAD),
  );

  const group = new THREE.Group();
  const steerUp = v3(-g.steerAxis.x, -g.steerAxis.y);
  const slope = slopeOf(g, shape);
  const dir = v3(Math.cos(slope), Math.sin(slope));
  const above = (s: number) => at(along(g.s, g.steerAxis, -s));
  const bar = stemBar(g, shape);
  const stem = new THREE.Group();
  stem.position.copy(bar);
  stem.rotation.z = slope;
  const reach = Math.ceil(length + BACK + 12 + half * Math.abs(sin));
  const tall = Math.ceil(half * cos + BACK * Math.abs(sin) + 8);
  const wide = Math.ceil(Math.max(face, bz + 6, radius) + 3);
  addMesh(
    stem,
    sculpt(body, [-reach, -tall, -wide, 8, tall, wide], 1),
    material,
  );
  addMesh(stem, sculpt(cover, [-2, -29, -wide, 24, 29, wide], 0.9), material);
  for (const [y, z] of corners) {
    addSocketHead(
      stem,
      v3(seat, by * y, bz * z),
      v3(1),
      [HEAD, 2.8],
      [bolt, m.black],
    );
  }
  // The bolts of the steerer come from both sides
  for (const [x, y] of backs) {
    for (const side of [1, -1]) {
      addSocketHead(
        stem,
        v3(x, y, side * 9.8),
        v3(0, 0, side),
        [3.7, 1.4],
        [bolt, m.black],
      );
    }
  }
  group.add(mergeMeshes(stem));

  const sits = seatOf(shape);
  addSpacers(group, m, above(0), steerUp, [shape.base, sits]);
  addTopCap(group, m, above(sits + 2 * half), steerUp, radius);
  return { stem: group, bar, dir };
}
