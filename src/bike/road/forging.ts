import * as THREE from "three";
import { toCreasedNormals } from "three/addons/utils/BufferGeometryUtils.js";
import type { Point } from "../../geometry.ts";
import { type Mechanism, strokeAt } from "../../sim/road/mechanism.ts";
import type { Materials } from "../materials.ts";
import { type Field, type Part, addSocketHead, disc, v3 } from "../shapes.ts";
import {
  type Solid,
  barrel,
  box,
  carve,
  corner,
  melt,
  pill,
  polygonField,
  sculpt,
} from "../sculpt.ts";
import type { Outline } from "./derailleur-shapes.ts";

/* Shapes shared by the derailleurs */

/** Closed path with rounded corners */
export function rounded<T extends THREE.Path>(
  path: T,
  points: Outline,
  radius: number,
) {
  const corners = points.map(([x, y]) => new THREE.Vector2(x, y));
  corners.forEach((corner, i) => {
    const toward = (other: THREE.Vector2) => {
      const d = other.clone().sub(corner);
      return corner
        .clone()
        .addScaledVector(d, Math.min(radius / d.length(), 0.5));
    };
    const n = corners.length;
    const a = toward(corners[(i + n - 1) % n]);
    const b = toward(corners[(i + 1) % n]);
    if (i) path.lineTo(a.x, a.y);
    else path.moveTo(a.x, a.y);
    path.quadraticCurveTo(corner.x, corner.y, b.x, b.y);
  });
  path.closePath();
  return path;
}

export interface Forging {
  radius?: number;
  bevel?: number;
  holes?: Outline[];
}

/** Forged or molded part: an outline with wide, smooth edges */
export function forged(
  outline: Outline,
  z0: number,
  z1: number,
  { radius = 6, bevel = 3, holes = [] }: Forging = {},
): THREE.BufferGeometry {
  const shape = rounded(new THREE.Shape(), outline, radius);
  shape.holes.push(...holes.map((h) => rounded(new THREE.Path(), h, 3)));
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: z1 - z0 - 2 * bevel,
    bevelSize: bevel,
    bevelOffset: -bevel,
    bevelThickness: bevel,
    bevelSegments: 5,
    curveSegments: 6,
  });
  geometry.translate(0, 0, z0 + bevel);
  const creased = toCreasedNormals(geometry, 0.6);
  // The faces stay flat up to the rounded edge
  const { position, normal } = creased.attributes;
  for (let i = 0; i < position.count; i += 3) {
    const z = position.getZ(i);
    if (z !== position.getZ(i + 1) || z !== position.getZ(i + 2)) continue;
    const up = z > (z0 + z1) / 2 ? 1 : -1;
    for (let k = i; k < i + 3; k++) normal.setXYZ(k, 0, 0, up);
  }
  return creased;
}

export const scaled = (outline: Outline, k: number): Outline =>
  outline.map(([x, y]) => [x * k, y * k]);

/** Head of a screw with its hexagonal socket */
export function addBolt(
  part: Part,
  m: Materials,
  p: Point,
  z: number,
  radius: number,
  metal = m.steel,
): void {
  const body = part.solid(disc(radius, z - 3, z - 0.3), metal);
  body.position.set(p.x, p.y, 0);
  const seat = v3(p.x, p.y, z - 0.4);
  addSocketHead(part, seat, v3(0, 0, 1), [radius, 2], [metal, m.rubber]);
}

/** Below z = a x + b y + c */
export const under =
  (a: number, b: number, c: number): Solid =>
  (x, y, z) =>
    (z - a * x - b * y - c) / Math.hypot(1, a, b);

/** Common part of several solids; k: size of the edges */
export const common = (k: number, first: Solid, ...others: Solid[]): Solid =>
  carve(
    k,
    first,
    ...others.map(
      (s): Solid =>
        (x, y, z) =>
          -s(x, y, z),
    ),
  );

/** Only what is above a height, for the parts in front of the cage */
export const above = (z0: number, solid: Solid): Solid =>
  common(0.6, solid, (_x, _y, z) => z0 - z);

/** Height of the outer face of a solid, coming from high z */
export function outerFace(solid: Solid, x: number, y: number, from = 110) {
  let z = from;
  for (let i = 0; i < 400 && z > -40; i++) {
    const d = solid(x, y, z);
    if (d < 0.02) break;
    z -= Math.max(0.1, d * 0.7);
  }
  return z;
}

/** Inside an outline but not in its holes; positive inside */
export function pierced(outline: Outline, holes: Outline[], r = 1): Field {
  const edge = polygonField(outline, r);
  const inner = holes.map((hole) => polygonField(hole, r));
  return (x, y) => {
    let d = edge(x, y);
    for (const hole of inner) d = Math.min(d, -hole(x, y));
    return d;
  };
}

/** Plate whose outer face goes down towards its edges, on a given width */
export function crowned(
  inside: Field,
  z0: number,
  z1: number,
  { drop = 1.4, width = 3.5, r = 0.6 } = {},
): Solid {
  const [middle, half] = [(z0 + z1) / 2, (z1 - z0) / 2];
  const slope = drop / width;
  const k = 1 / Math.hypot(1, slope);
  return (x, y, z) => {
    const d = inside(x, y);
    const facet = (z - (z1 - drop) - slope * Math.max(d, 0)) * k;
    const flat = corner(r - d, Math.abs(z - middle) - half + r) - r;
    return Math.max(flat, facet);
  };
}

/** Room taken by a link in its own axes: across it, and in height */
export interface Room {
  x?: [number, number];
  y: [number, number];
  z: [number, number];
}

export interface LinkSize {
  /** Position of the link along the stroke, from the middle of both */
  gap: number;
  /** Pivots, along the hinge */
  pivot: [number, number];
  rooms: Room[];
}

/** Links of a rear derailleur seen from its body, before the B screw */
export class Linkage {
  readonly scale: number;
  readonly length: number;
  readonly hinge: THREE.Vector3;
  private readonly along: THREE.Vector3;
  private readonly stroke: THREE.Vector3;
  private readonly sizes: LinkSize[];
  /** Middle of the pivots on the body, and on the knuckle */
  private readonly ends: [THREE.Vector3, THREE.Vector3];

  /** Angles of the links on the smallest and on the biggest cog */
  readonly travel: [number, number];
  /** Depth of the heads of the pins, from the end of the pivots */
  private readonly heads = [
    [3.4, 3.4],
    [3.4, 3.4],
  ];

  constructor(m: Mechanism, sizes: LinkSize[], from: number, to: number) {
    this.travel = [from, to].map((z) =>
      Math.asin(strokeAt(m, z) / m.length),
    ) as [number, number];
    this.scale = m.scale;
    this.length = m.length;
    this.sizes = sizes;
    const flat = (x: number, y: number, z: number) =>
      v3(x, y, z).applyAxisAngle(v3(0, 0, 1), -m.tilt);
    this.along = flat(...m.along);
    this.stroke = flat(...m.stroke);
    this.hinge = this.along.clone().cross(this.stroke).normalize();
    this.ends = [
      flat(m.fixed[0] - m.bolt.x, m.fixed[1] - m.bolt.y, m.fixed[2]),
      flat(-m.knuckle[0], -m.knuckle[1], -m.knuckle[2]),
    ];
  }

  /** On the axis of a pivot; end: 0: body, 1: knuckle */
  pivot(link: number, end: 0 | 1, y: number): THREE.Vector3 {
    return this.ends[end]
      .clone()
      .addScaledVector(this.stroke, this.sizes[link].gap)
      .addScaledVector(this.hinge, y);
  }

  /** Room for the links, all along their travel */
  private room(end: 0 | 1): Solid[] {
    const { along, stroke, hinge, length } = this;
    const [low, high] = this.travel;
    return this.sizes.flatMap(({ rooms }, link) => {
      const origin = this.pivot(link, end, 0);
      return rooms.map(({ x = [-6.2, length + 6.2], y, z }): Solid => {
        const middle = (z[0] + z[1]) / 2;
        const reach = end ? length + 8 : x[1] + 8;
        const room = box(
          [(x[0] + x[1]) / 2 - (end ? length : 0), (y[0] + y[1]) / 2, middle],
          [
            (x[1] - x[0]) / 2 + 0.6,
            (y[1] - y[0]) / 2 + 1.3,
            (z[1] - z[0]) / 2 + 0.6,
          ],
          0.8,
        );
        return (px, py, pz) => {
          const [dx, dy, dz] = [px - origin.x, py - origin.y, pz - origin.z];
          const a = dx * along.x + dy * along.y + dz * along.z;
          const n = -(dx * stroke.x + dy * stroke.y + dz * stroke.z);
          const h = dx * hinge.x + dy * hinge.y + dz * hinge.z;
          // Far from it, a lower bound of the distance is enough
          const far = Math.max(y[0] - h, h - y[1], Math.abs(dz) - reach);
          if (far > 5) return far - 1.5;
          // Angle of the link which is the nearest to this point
          const r = Math.hypot(a, n) + 1e-6;
          const lift = Math.asin(Math.max(-1, Math.min(1, middle / r)));
          let turn = (a < 0 ? Math.PI - lift : lift) - Math.atan2(n, a);
          if (turn > Math.PI) turn -= 2 * Math.PI;
          turn = Math.max(low, Math.min(high, turn));
          const [c, s] = [Math.cos(turn), Math.sin(turn)];
          return room(a * c - n * s, h, n * c + a * s);
        };
      });
    });
  }

  /** Adds the forks which hold the links, then makes room for them */
  fork(solid: Solid, end: 0 | 1, fillet = 3, links = [0, 1]): Solid {
    const lugs = links.map((link) => {
      const [a, b] = this.sizes[link].pivot;
      const [low, high] = [a - 3.4, b + 3.4];
      // Web which joins both ends of the fork, behind the link
      const web = (y: number, back: number) =>
        this.pivot(link, end, y)
          .addScaledVector(this.along, end ? back : -back)
          .toArray();
      const center = this.pivot(link, end, (a + b) / 2);
      const radius = Math.hypot((high - low) / 2, 14);
      const all = melt(
        0,
        barrel(web(low, 0), web(high, 0), 5.4, 1),
        pill(web(low + 1.6, 10.8), web(high - 1.6, 10.8), 3.2),
        ...[low + 1.6, high - 1.6].map((y) =>
          pill(web(y, 0), web(y, 10.8), 1.7),
        ),
      );
      return (x: number, y: number, z: number) => {
        const far =
          Math.hypot(x - center.x, y - center.y, z - center.z) - radius;
        return far > 6 ? far : all(x, y, z);
      };
    });
    // Seats of the heads of the pins, near the surface
    const body = melt(fillet, solid, ...lugs);
    const seats = links.map((link) => {
      const [a] = this.sizes[link].pivot;
      let depth = 3.4;
      while (depth < 14) {
        const { x, y, z } = this.pivot(link, end, a - depth);
        if (body(x, y, z) > 0) break;
        depth += 0.2;
      }
      depth = Math.max(3.4, depth - 1.8);
      this.heads[end][link] = depth;
      return barrel(
        this.pivot(link, end, a - depth).toArray(),
        this.pivot(link, end, a - 16).toArray(),
        4.4,
        0.3,
      );
    });
    return this.clear(body, end, ...seats);
  }

  /** Makes room for the links */
  clear(solid: Solid, end: 0 | 1, ...others: Solid[]): Solid {
    return carve(1.4, solid, ...this.room(end), ...others);
  }

  /** Heads of the pins, on the lower side of the forks */
  addPins(
    part: Part,
    m: Materials,
    end: 0 | 1,
    metal = m.black,
    links = [0, 1],
  ): void {
    links.forEach((link) =>
      addSocketHead(
        part,
        this.pivot(
          link,
          end,
          this.sizes[link].pivot[0] - this.heads[end][link],
        ),
        this.hinge.clone().negate(),
        [3.8, 0.9],
        [metal, m.pit],
      ),
    );
  }
}

/** Thin inlay with clean edges, on a face whose height is given */
export function inlay(
  outline: Outline,
  height: (x: number, y: number) => number,
  thickness = 0.35,
): THREE.BufferGeometry {
  const geometry = forged(outline, -0.6, thickness, {
    bevel: 0.15,
    radius: 1,
  });
  const { position } = geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    const [x, y] = [position.getX(i), position.getY(i)];
    position.setZ(i, position.getZ(i) + height(x, y));
  }
  return geometry;
}

type Bounds = [number, number, number, number, number, number];

/** Solid only known near its bounds: a lower bound of the distance elsewhere */
export const within =
  (b: Bounds, solid: Solid): Solid =>
  (x, y, z) => {
    const far = Math.max(
      b[0] - x,
      x - b[3],
      b[1] - y,
      y - b[4],
      b[2] - z,
      z - b[5],
    );
    return far > 3 ? far : solid(x, y, z);
  };

/** Mesh of a solid without the crumbs left by the room of the links */
export function mould(
  solid: Solid,
  bounds: Bounds,
  cell = 1,
): THREE.BufferGeometry {
  const geometry = sculpt(solid, bounds, cell);
  const index = geometry.index!;
  const count = geometry.attributes.position.count;
  const parent = Uint32Array.from({ length: count }, (_, i) => i);
  const root = (i: number): number => {
    while (parent[i] !== i) i = parent[i] = parent[parent[i]];
    return i;
  };
  for (let i = 0; i < index.count; i += 3) {
    const a = root(index.getX(i));
    parent[root(index.getX(i + 1))] = a;
    parent[root(index.getX(i + 2))] = a;
  }
  const sizes = new Uint32Array(count);
  for (let i = 0; i < count; i++) sizes[root(i)]++;
  const least = 0.06 * sizes.reduce((a, b) => Math.max(a, b), 0);
  const kept: number[] = [];
  for (let i = 0; i < index.count; i += 3) {
    if (sizes[root(index.getX(i))] < least) continue;
    kept.push(index.getX(i), index.getX(i + 1), index.getX(i + 2));
  }
  if (kept.length < index.count) geometry.setIndex(kept);
  return geometry;
}
