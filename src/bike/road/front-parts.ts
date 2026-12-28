import * as THREE from "three";
import type { Point } from "../../geometry.ts";
import { turn as rotated } from "../../sim/road/mechanism.ts";
import { decal } from "../decals.ts";
import type { Materials } from "../materials.ts";
import { type Solid, barrel, polygonField } from "../sculpt.ts";
import { type Part, addSocketHead, rod, v3 } from "../shapes.ts";
import type { Outline } from "./derailleur-shapes.ts";
import { under } from "./forging.ts";

/* Shared by the front derailleurs traced on photos of the real ones */

const { smoothstep } = THREE.MathUtils;

/** Radius of the chain on the big ring of the photos, with the gap above it */
export const RADIUS = 107;
/** Pivots of the links, on each side of the middle of the parallelogram */
export const SPREAD = 6;
/** The parallelogram is inside of the cage */
export const INWARDS = -9;

export type Span = [number, number];

export interface FrontLook {
  /** The derailleur leans back with the seat tube */
  lean: number;
  /** Direction of the derailleur from the bottom bracket, before it leans */
  toward: number;
  /** Height of the pivots of the links: on the body, and on the cage */
  high: number;
  low: number;
  /** The pivots of the inner link are lower by that */
  drop?: number;
  /** Where the body is held, before it leans */
  mount: Point;
  /** z: from the middle of the parallelogram */
  body(m: Materials): Part;
  /** Links from their high pivot: the outer one, and the inner one */
  links: [Solid, Solid];
  /** 0: outer link, 1: inner one */
  link(m: Materials, i: number): Part;
  /** z: from the middle of the chain; side: half distance between the plates */
  cage(m: Materials, side: number): Part;
  /** Where the cable is held, on the outer link from its high pivot */
  clamp?: [number, number, number];
}

export const outline = (points: Outline, r = 1.5) => polygonField(points, r);

export function bounds(points: Outline, z0: number, z1: number) {
  const xs = points.map(([x]) => x);
  const ys = points.map(([, y]) => y);
  return [
    Math.min(...xs) - 3,
    Math.min(...ys) - 3,
    z0 - 3,
    Math.max(...xs) + 3,
    Math.max(...ys) + 3,
    z1 + 3,
  ] as [number, number, number, number, number, number];
}

/** Below a facet which starts at a line and goes down on one side of it */
export function facet(
  p: Point,
  angle: number,
  slope: number,
  z: number,
): Solid {
  const [a, b] = [-slope * Math.cos(angle), -slope * Math.sin(angle)];
  return under(a, b, z - a * p.x - b * p.y);
}

/** Pressed plate, whose outer face has the given height */
export function sheet(
  points: Outline,
  face: (x: number, y: number) => number,
  thickness: number,
): Solid {
  const edge = polygonField(points, 1.2);
  const half = thickness / 2;
  const r = 0.6;
  return (x, y, z) => {
    const d = r - edge(x, y);
    const h = (Math.abs(z - face(x, y) + half) - half) * 0.85 + r;
    return (
      Math.min(Math.max(d, h), 0) +
      Math.hypot(Math.max(d, 0), Math.max(h, 0)) -
      r
    );
  };
}

/** Largest swing of the links, with some margin */
export const SWING = 0.3;

/** Room of the links, from the solid of each one, seen from one of its ends */
export function rooms(look: FrontLook, end: "high" | "low"): Solid[] {
  const pivot = end === "high" ? 0 : look.low - look.high;
  const z0 = end === "high" ? 0 : INWARDS;
  return look.links.map((link, i) => {
    const middle = z0 + (i ? -SPREAD : SPREAD);
    return (x, y, z) => {
      const [dy, dz] = [y - look[end] + (i ? (look.drop ?? 0) : 0), z - middle];
      // The nearest position of the link: right below or above its pivot
      const turn = pivot ? Math.atan2(dz, dy) : Math.atan2(-dz, -dy);
      const a = Math.abs(turn) > Math.PI / 2 ? 0 : turn;
      const swing = Math.max(-SWING, Math.min(SWING, a));
      let d = Infinity;
      for (const s of [0, swing]) {
        const [c, n] = [Math.cos(s), Math.sin(s)];
        d = Math.min(d, link(x, dy * c + dz * n + pivot, dz * c - dy * n));
      }
      return d - 0.7;
    };
  });
}

/** Bar along x, at a height, on one of the pivots */
export const along = (
  [a, b]: Span,
  y: number,
  z: number,
  r: number,
  edge = 0.8,
) => barrel([a, y, z], [b, y, z], r, edge);

/** Pin through the parts, with a head at each end */
export function addPin(
  part: Part,
  [a, b]: Span,
  y: number,
  z: number,
  metal: THREE.Material,
  pit: THREE.Material,
) {
  part.solid(rod(v3(a, y, z), v3(b, y, z), 1.7), metal);
  addSocketHead(part, v3(b, y, z), v3(1, 0, 0), [2.8, 1.8], [metal, pit]);
  part.solid(rod(v3(a - 1.4, y, z), v3(a, y, z), 2.8), metal);
}

export const text = (
  [x0, y0]: [number, number],
  angle: number,
  height: number,
  color: string,
  face: (x: number, y: number) => number,
) =>
  decal(
    "BIKE3D",
    (x, y) => {
      const p = rotated({ x, y }, angle);
      return v3(x0 + p.x, y0 + p.y, face(x0 + p.x, y0 + p.y) + 0.2);
    },
    { height, color, font: "italic 700 $px sans-serif" },
  );

/** Inner plate: flared below the teeth, and behind for the crossed chain */
export const flared = (side: number, depth: number) => (x: number, y: number) =>
  -side -
  Math.max(
    depth * smoothstep(RADIUS - 5 - Math.hypot(x, y), 0, 9),
    3.6 * smoothstep(-x, 12, 50),
  );

export const lowered = (points: Outline, by: number): Outline =>
  points.map(([x, y]) => [x, y - by]);
