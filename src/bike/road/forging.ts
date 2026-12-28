import * as THREE from "three";
import { toCreasedNormals } from "three/addons/utils/BufferGeometryUtils.js";
import type { Point } from "../../geometry.ts";
import { type Mechanism, strokeAt } from "../../sim/road/mechanism.ts";
import type { Materials } from "../materials.ts";
import {
  type Field,
  type Part,
  addSocketHead,
  disc,
  rod,
  v3,
} from "../shapes.ts";
import {
  type Solid,
  barrel,
  box,
  carve,
  corner,
  melt,
  pill,
  placed,
  polygonField,
  sculpt,
  slab,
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

/** Inside of a traced outline */
export const outlined = (points: number[][], scale: number, r = 1.5): Field =>
  polygonField(scaled(points as Outline, scale), r);

/** The same, through the points without corners */
export const curved = (points: number[][], scale: number): Field =>
  polygonField(smooth(scaled(points as Outline, scale)), 0.5);

/** Closed curve through the points of an outline */
export function smooth(outline: Outline): Outline {
  const curve = new THREE.CatmullRomCurve3(
    outline.map(([x, y]) => v3(x, y)),
    true,
    "centripetal",
  );
  return curve
    .getPoints(3 * outline.length)
    .slice(0, -1)
    .map(({ x, y }) => [x, y]);
}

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
  /** The same on the knuckle, when it is wider */
  far?: [number, number];
  /** Radius of the room in which the end of the link turns around its pivot */
  sweep?: number;
  rooms: Room[];
}

/** Holds the end of a link, between its eyes */
export interface Tenon {
  /** From the direction of the link, inwards, rad */
  angle: number;
  reach: number;
  /** Half thickness */
  half?: number;
}

/** Thickness of an eye of a link, along the hinge */
export const EYE = 3;

export interface Channel {
  length: number;
  /** Outer faces of the eyes, along the hinge */
  pivot: [number, number];
  far?: [number, number];
  /** Thickness of the walls below the face */
  wall?: number;
  /** Bottom of these walls, and both sides of the face: away from the pins */
  z?: [number, number, number];
  /** Radius of the eyes */
  eye?: number;
}

/**
 * Forged link: a face, with walls around it whose ends hold the pins. x: from
 * its fixed pivot, z: towards the face
 */
export function channel(
  field: Field,
  face: Solid,
  {
    length,
    pivot,
    far = pivot,
    wall = 2.4,
    z: [bottom, inner, outer] = [0, 5.4, 8.2],
    eye = 5,
  }: Channel,
): Solid {
  const shell = common(
    1.6,
    slab(field, bottom, outer, 1.4),
    // The face may be curved
    face,
  );
  const hollow = slab((x, y) => field(x, y) - wall, bottom - 20, inner, 0.5);
  const ends = [
    { x: 0, away: -20, pins: pivot },
    { x: length, away: length + 20, pins: far },
  ];
  const eyes = ends.flatMap(({ x, pins: [low, high] }) =>
    [low, high - EYE].flatMap((y): Solid[] => [
      barrel([x, y, 0], [x, y + EYE, 0], eye, 0.5),
      box(
        [x, y + EYE / 2, inner / 2 + 0.4],
        [eye - 1.6, EYE / 2, inner / 2 + 0.4],
        0.5,
      ),
    ]),
  );
  const gaps = ends.map(({ away, pins: [low, high] }) =>
    box(
      [away, (low + high) / 2, inner - 20],
      [26.5, (high - low) / 2 - EYE, 20],
      0.4,
    ),
  );
  return carve(0.5, melt(1.2, carve(0.6, shell, hollow), ...eyes), ...gaps);
}

/** Forks at both ends of a flat link, which hold the pins */
export function clevis(
  solid: Solid,
  length: number,
  pivot: [number, number],
  { eye = 5, arm = 12, half = 3.4, far = pivot } = {},
): Solid {
  const ends = [
    { x: 0, away: -20, pins: pivot },
    { x: length, away: length + 20, pins: far },
  ];
  const jaws = ends.flatMap(({ x, pins: [low, high] }) =>
    [low, high - EYE].flatMap((y): Solid[] => [
      barrel([x, y, 0], [x, y + EYE, 0], eye, 0.5),
      box(
        [x ? length - arm / 2 : arm / 2, y + EYE / 2, 0],
        [arm / 2, EYE / 2, half],
        0.8,
      ),
    ]),
  );
  const gaps = ends.map(({ away, pins: [low, high] }) =>
    box([away, (low + high) / 2, 0], [26.5, (high - low) / 2 - EYE, 20], 0.4),
  );
  return carve(0.5, melt(1.5, solid, ...jaws), ...gaps);
}

/** Pins through the eyes of a link, with a socket at both ends */
export function addLinkPins(
  link: Part,
  m: Materials,
  length: number,
  pivot: [number, number],
  { metal = m.steel, radius = 2.9, far = pivot } = {},
): void {
  for (const x of [0, length]) {
    const [low, high] = x ? far : pivot;
    link.solid(rod(v3(x, low, 0), v3(x, high, 0), 2), metal);
    for (const [y, up] of [
      [low, -1],
      [high, 1],
    ]) {
      addSocketHead(
        link,
        v3(x, y, 0),
        v3(0, up, 0),
        [radius, 0.6],
        [metal, m.pit],
      );
    }
  }
}

/** Where the surface of a solid is, going from a point in a direction */
export function touch(
  solid: Solid,
  from: THREE.Vector3,
  toward: THREE.Vector3,
): THREE.Vector3 {
  const p = from.clone();
  const step = toward.clone().normalize();
  for (let i = 0; i < 400; i++) {
    const d = solid(p.x, p.y, p.z);
    if (d < 0.02) break;
    p.addScaledVector(step, Math.max(0.05, d * 0.7));
  }
  return p;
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

  /** Below the plane of a link in the middle of its travel, moved outwards */
  beyond(link: number, end: 0 | 1, distance: number): Solid {
    const { x, y, z } = this.pivot(link, end, 0);
    const n = this.stroke.clone().negate();
    const d = n.x * x + n.y * y + n.z * z + distance;
    return (px, py, pz) => n.x * px + n.y * py + n.z * pz - d;
  }

  /** Block behind the pivots of both links, for a part which is too short */
  yoke(
    end: 0 | 1,
    [low, high]: [number, number],
    back = 10.5,
    half = 5,
  ): Solid {
    const toward = this.along.clone().multiplyScalar(end ? 1 : -1);
    const matrix = new THREE.Matrix4()
      .makeBasis(toward, this.hinge, toward.clone().cross(this.hinge))
      .setPosition(
        this.pivot(0, end, (low + high) / 2)
          .add(this.pivot(1, end, (low + high) / 2))
          .multiplyScalar(0.5),
      );
    const apart = Math.abs(this.sizes[1].gap - this.sizes[0].gap) / 2;
    return placed(
      matrix,
      box([back, 0, 0], [half, (high - low) / 2, apart + half], 3),
    );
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

  /**
   * Gives way to the links, whose ends are forks, then holds each of them by a
   * tenon between its eyes. The tenon leaves the pivot towards the solid.
   */
  hold(solid: Solid, end: 0 | 1, tenons: Tenon[], k = 1): Solid {
    const sweeps = this.sizes.flatMap(({ pivot, far, sweep }, link) => {
      const [low, high] = (end && far) || pivot;
      return sweep
        ? [
            barrel(
              this.pivot(link, end, low - 0.8).toArray(),
              this.pivot(link, end, high + 0.8).toArray(),
              sweep,
              0.8,
            ),
          ]
        : [];
    });
    const cleared = carve(k, solid, ...this.room(end), ...sweeps);
    const held = tenons.map(({ angle, reach, half = 3 }, link) => {
      const { pivot, far } = this.sizes[link];
      const [low, high] = (end && far) || pivot;
      const inside = (high - low) / 2 - EYE - 0.35;
      const origin = this.pivot(link, end, (low + high) / 2);
      const toward = this.along
        .clone()
        .multiplyScalar(end ? Math.cos(angle) : -Math.cos(angle))
        .addScaledVector(this.stroke, Math.sin(angle));
      const matrix = new THREE.Matrix4()
        .makeBasis(toward, this.hinge, toward.clone().cross(this.hinge))
        .setPosition(origin);
      const both = placed(
        matrix,
        melt(
          1.5,
          barrel([0, -inside, 0], [0, inside, 0], 4.6, 0.5),
          box([reach / 2, 0, 0], [reach / 2, inside, half], 0.8),
        ),
      );
      const size = Math.hypot(reach, inside, 5);
      return (x: number, y: number, z: number) => {
        const far = Math.hypot(x - origin.x, y - origin.y, z - origin.z) - size;
        return far > 6 ? far : both(x, y, z);
      };
    });
    return melt(0.8, cleared, ...held);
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
