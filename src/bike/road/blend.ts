import * as THREE from "three";

/* Carbon parts: tubes which melt into each other */

type Size = number | ((t: number) => number);

export interface TubeOptions {
  /** Direction of the width of the section */
  side: THREE.Vector3;
  /** Half sizes: along the side, above and below the axis (side × tangent) */
  width: Size;
  up: Size;
  down?: Size;
  /** Of the superellipse, 2: ellipse */
  exponent?: number;
  /** Radius of the fillets with the other tubes */
  fillet: number;
  segments?: number;
  radial?: number;
  /**
   * Same angle between the points of a section, instead of most of them in its
   * corners: for tall flat sides, whose reflections would show the mesh
   */
  even?: boolean;
  /** Of the axis, for the distances */
  samples?: number;
  /** Ends which go on, up to a cut */
  open?: [start: boolean, end: boolean];
}

const SAMPLES = 128;
const END_EDGE = 4;
const table = (size: Size): Float64Array =>
  Float64Array.from({ length: SAMPLES + 1 }, (_, i) =>
    typeof size === "number" ? size : size(i / SAMPLES),
  );

/** Intersection of two shapes */
function roundedMax(a: number, b: number, edge = END_EDGE): number {
  const h = Math.max(edge - Math.abs(a - b), 0) / edge;
  return Math.max(a, b) + (h * h * edge) / 4;
}

/** Tube around a line or a curve, with an approximate distance to its surface */
export class Tube {
  readonly fillet: number;
  readonly segments: number;
  readonly radial: number;
  readonly length: number;
  /** Largest half size of the section */
  readonly halfSize: number;
  private readonly exponent: number;
  private readonly even: boolean;
  private readonly curve: THREE.Curve<THREE.Vector3>;
  private readonly width: Float64Array;
  private readonly up: Float64Array;
  private readonly down: Float64Array;
  /** Along the axis, 9 numbers each: position, side and up vectors */
  private readonly frames: Float64Array;
  private readonly count: number;
  private readonly box = new THREE.Box3();
  readonly open: [start: boolean, end: boolean];

  constructor(curve: THREE.Curve<THREE.Vector3>, options: TubeOptions) {
    this.curve = curve;
    this.length = curve.getLength();
    // The fillets start very progressively: they look smaller than they are
    this.fillet = 1.35 * options.fillet;
    this.segments = options.segments ?? 32;
    this.radial = options.radial ?? 32;
    this.exponent = options.exponent ?? 2;
    this.even = options.even ?? false;
    this.open = options.open ?? [false, false];
    this.width = table(options.width);
    this.up = table(options.up);
    this.down = table(options.down ?? options.up);
    const count =
      curve instanceof THREE.LineCurve3 ? 1 : (options.samples ?? 20);
    this.count = count;
    this.frames = new Float64Array(9 * (count + 1));
    for (let i = 0; i <= count; i++) {
      this.frames.set(this.frameAt(i / count, options.side), 9 * i);
    }
    const sizes = [...this.width, ...this.up, ...this.down];
    for (let i = 0; i <= count; i++) {
      this.box.expandByPoint(new THREE.Vector3().fromArray(this.frames, 9 * i));
    }
    this.halfSize = Math.max(...sizes);
    this.box.expandByScalar(Math.SQRT2 * this.halfSize);
  }

  /** Quick test: false when a point is farther than a distance */
  mayReach(p: THREE.Vector3, distance: number): boolean {
    return this.box.distanceToPoint(p) < distance;
  }

  private frameAt(t: number, side: THREE.Vector3): number[] {
    const tangent = this.curve.getTangentAt(t);
    const s = side.clone().addScaledVector(tangent, -side.dot(tangent));
    s.normalize();
    const up = s.clone().cross(tangent);
    return [...this.curve.getPointAt(t), ...s, ...up];
  }

  private size(sizes: Float64Array, t: number): number {
    const k = Math.min(Math.max(t, 0), 1) * SAMPLES;
    const i = Math.min(Math.floor(k), SAMPLES - 1);
    return sizes[i] + (sizes[i + 1] - sizes[i]) * (k - i);
  }

  /** Where the points of the mesh are around a section, for the next method */
  angle(j: number): number {
    const angle = (2 * Math.PI * j) / this.radial;
    if (!this.even) return angle;
    const power = (v: number) =>
      Math.sign(v) * Math.abs(v) ** (this.exponent / 2);
    return Math.atan2(power(Math.sin(angle)), power(Math.cos(angle)));
  }

  /** Axis at t, and vector from it to the surface */
  point(t: number, angle: number): { axis: THREE.Vector3; out: THREE.Vector3 } {
    const { count, frames } = this;
    const i = Math.max(0, Math.min(Math.floor(t * count), count - 1));
    const k = t * count - i;
    const mix = (n: number) => {
      const from = frames[9 * i + n];
      return from + (frames[9 * i + 9 + n] - from) * k;
    };
    const power = (v: number) =>
      Math.sign(v) * Math.abs(v) ** (2 / this.exponent);
    const [c, s] = [power(Math.cos(angle)), power(Math.sin(angle))];
    const a = c * this.size(this.width, t);
    const b = s * this.size(s > 0 ? this.up : this.down, t);
    return {
      axis: new THREE.Vector3(mix(0), mix(1), mix(2)),
      out: new THREE.Vector3(
        a * mix(3) + b * mix(6),
        a * mix(4) + b * mix(7),
        a * mix(5) + b * mix(8),
      ),
    };
  }

  /**
   * Signed distance to the surface, negative inside. Beyond the limit, any
   * larger value will do.
   */
  distance(x: number, y: number, z: number, limit = Infinity): number {
    const { frames, count } = this;
    let nearest = 0;
    let best = Infinity;
    for (let i = 0; i <= count; i++) {
      const dx = x - frames[9 * i];
      const dy = y - frames[9 * i + 1];
      const dz = z - frames[9 * i + 2];
      const d = dx * dx + dy * dy + dz * dz;
      if (d < best) {
        best = d;
        nearest = i;
      }
    }
    // The closest point is on one of the segments around the closest frame
    best = Infinity;
    let segment = 0;
    let k = 0;
    let beyond = 0;
    const end = Math.min(nearest + 1, count);
    for (let i = Math.max(nearest - 1, 0); i < end; i++) {
      const o = 9 * i;
      const dx = frames[o + 9] - frames[o];
      const dy = frames[o + 10] - frames[o + 1];
      const dz = frames[o + 11] - frames[o + 2];
      const l2 = dx * dx + dy * dy + dz * dz;
      const px = x - frames[o];
      const py = y - frames[o + 1];
      const pz = z - frames[o + 2];
      const raw = (px * dx + py * dy + pz * dz) / l2;
      const part = raw < 0 ? 0 : raw > 1 ? 1 : raw;
      const ex = px - part * dx;
      const ey = py - part * dy;
      const ez = pz - part * dz;
      const d = ex * ex + ey * ey + ez * ez;
      if (d < best) {
        best = d;
        segment = i;
        k = part;
        const length = Math.sqrt(l2);
        beyond = Math.max(
          this.open[0] ? -Infinity : -(i + raw) * length,
          this.open[1] ? -Infinity : (i + raw - count) * length,
        );
      }
    }
    const least = Math.sqrt(best) - Math.SQRT2 * this.halfSize;
    if (least > limit) return least;
    let a = 0;
    let b = 0;
    for (let n = 0; n < 3; n++) {
      const o = 9 * segment + n;
      const from = frames[o];
      const d =
        (n === 0 ? x : n === 1 ? y : z) - (from + (frames[o + 9] - from) * k);
      const side = frames[o + 3];
      const up = frames[o + 6];
      a += d * (side + (frames[o + 12] - side) * k);
      b += d * (up + (frames[o + 15] - up) * k);
    }
    const t = (segment + k) / count;
    const w = this.size(this.width, t);
    const height = this.size(b > 0 ? this.up : this.down, t);
    const n = this.exponent;
    const r = Math.sqrt(a * a + b * b);
    const [u, v] = [Math.abs(a / w), Math.abs(b / height)];
    const ratio =
      n === 2 ? Math.sqrt(u * u + v * v) : (u ** n + v ** n) ** (1 / n);
    const d = ratio < 1e-6 ? -Math.min(w, height) : r * (1 - 1 / ratio);
    // Flat end, with a rounded edge
    return roundedMax(d, beyond);
  }
}

/** Distance to the union of the tubes, with fillets between them */
export function blendedDistance(
  tubes: readonly Tube[],
  x: number,
  y: number,
  z: number,
): number {
  let result = Infinity;
  let fillet = Infinity;
  for (const tube of tubes) {
    const k = Math.min(fillet, tube.fillet);
    const d = tube.distance(x, y, z, result + k);
    // Too far to change anything
    if (d >= result + k) continue;
    const h = Math.max(k - Math.abs(result - d), 0) / k;
    // Changes smoothly from a tube to the other, as the normals depend on it
    const share = Math.min(Math.max((result - d) / k, -1), 1);
    fillet =
      result === Infinity
        ? tube.fillet
        : fillet + ((tube.fillet - fillet) * (1 + share)) / 2;
    // Cubic: the curvature is continuous too, as the reflections show it
    result = Math.min(result, d) - (h * h * h * k) / 6;
  }
  return result;
}

/** Flat end of a part: what is beyond is removed, inside of the radius */
export interface Cut {
  center: THREE.Vector3;
  normal: THREE.Vector3;
  radius: number;
}

/** What is carved in a part */
export interface Hole {
  /** Quick test: false when a point is farther than a distance */
  mayReach(p: THREE.Vector3, distance: number): boolean;
  distance(x: number, y: number, z: number): number;
  /** Radius of its edge, instead of the one of the ends of the tubes */
  edge?: number;
}

/** Of the mesh of the junctions, mm: larger, it shows in the reflections */
const CELL = 2;
/** Cells of this mesh around a junction, over the plain tubes */
const MARGIN = 3;

/** Of space, with the same tubes nearby, mm */
const BLOCK = 16;

/** Smooth surface over tubes and between them */
class Skin {
  private readonly tubes: readonly Tube[];
  private readonly cuts: readonly Cut[];
  private readonly holes: readonly Hole[];
  /** Visible ends of the tubes */
  private readonly ends: { center: THREE.Vector3; radius: number }[];
  /** Tubes to look at in each block of space */
  private readonly blocks = new Map<number, Tube[]>();
  readonly normal = new THREE.Vector3();
  private readonly point = new THREE.Vector3();

  constructor(
    tubes: readonly Tube[],
    cuts: readonly Cut[],
    holes: readonly Hole[],
  ) {
    this.holes = holes;
    this.tubes = tubes;
    this.cuts = cuts;
    this.ends = tubes.flatMap((tube) =>
      [0, 1]
        .filter((end) => !tube.open[end])
        .filter((t) => {
          // Even a part of its edge
          const { axis } = tube.point(t, 0);
          const edge = Array.from({ length: 12 }, (_, i) =>
            axis.clone().add(tube.point(t, (i * Math.PI) / 6).out),
          );
          return [axis, ...edge].some(({ x, y, z }) =>
            tubes.every((o) => o === tube || o.distance(x, y, z) > -2),
          );
        })
        .map((t) => ({
          center: tube.point(t, 0).axis,
          radius: 1.42 * tube.halfSize + 6,
        })),
    );
  }

  private near(x: number, y: number, z: number): Tube[] {
    const i = Math.floor(x / BLOCK);
    const j = Math.floor(y / BLOCK);
    const k = Math.floor(z / BLOCK);
    const key = ((i + 512) * 1024 + j + 512) * 1024 + k + 512;
    let near = this.blocks.get(key);
    if (!near) {
      const [cx, cy, cz] = [i, j, k].map((v) => (v + 0.5) * BLOCK);
      const center = new THREE.Vector3(cx, cy, cz);
      near = this.tubes.filter(
        (tube) => tube.mayReach(center, 52) && tube.distance(cx, cy, cz) < 52,
      );
      this.blocks.set(key, near);
    }
    return near;
  }

  /** Height above a flat end, for the points which are in front of it */
  above(cut: Cut, x: number, y: number, z: number): number {
    const { center, normal, radius } = cut;
    const [dx, dy, dz] = [x - center.x, y - center.y, z - center.z];
    const height = dx * normal.x + dy * normal.y + dz * normal.z;
    const side = dx * dx + dy * dy + dz * dz - height * height;
    return height < 30 && side < radius * radius ? height : -Infinity;
  }

  distance(x: number, y: number, z: number): number {
    let d = blendedDistance(this.near(x, y, z), x, y, z);
    // No tube nearby: finite, as positions and normals are computed from it
    if (d === Infinity) d = 2 * CELL;
    for (const hole of this.holes) {
      if (hole.mayReach(this.point.set(x, y, z), END_EDGE)) {
        d = roundedMax(d, -hole.distance(x, y, z), hole.edge);
      }
    }
    return d;
  }

  /** Is the surface here something else than the one of a single tube? */
  isJunction(p: THREE.Vector3, d: number): boolean {
    const { x, y, z } = p;
    let nearest = Infinity;
    for (const tube of this.near(x, y, z)) {
      nearest = Math.min(nearest, tube.distance(x, y, z));
    }
    return (
      Math.abs(nearest - d) > 0.02 ||
      this.cuts.some((cut) => this.above(cut, x, y, z) > -6) ||
      this.ends.some(({ center, radius }) => center.distanceTo(p) < radius)
    );
  }

  /** Gradient of the distance, from the corners of a tetrahedron */
  setNormal({ x, y, z }: THREE.Vector3): THREE.Vector3 {
    // Wide enough to smooth what is left of the segments of the axes
    const e = 2;
    const a = this.distance(x + e, y - e, z - e);
    const b = this.distance(x - e, y - e, z + e);
    const c = this.distance(x - e, y + e, z - e);
    const d = this.distance(x + e, y + e, z + e);
    this.normal.set(a - b - c + d, d + c - a - b, b + d - a - c);
    return this.normal.normalize();
  }
}

/** Mesh, as arrays which go from a worker to the page */
export interface Surface {
  positions: Float32Array<ArrayBuffer>;
  normals: Float32Array<ArrayBuffer>;
  index: Uint32Array<ArrayBuffer>;
}

export function toGeometry(surface: Surface): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  const { positions, normals, index } = surface;
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  geometry.setIndex(new THREE.BufferAttribute(index, 1));
  return geometry;
}

/** Positions along a tube: close to each other near the other tubes */
function getRings(tube: Tube, tubes: readonly Tube[]): number[] {
  const free = 1 / tube.segments;
  const fine = Math.min(free, (1.2 * CELL) / tube.length);
  const stepAt = (t: number) => {
    const { x, y, z } = tube.point(Math.min(t, 1), 0).axis;
    const isNear = tubes.some(
      (o) => o !== tube && o.distance(x, y, z) < 1.2 * tube.halfSize + o.fillet,
    );
    return isNear ? fine : free;
  };
  const rings = [0];
  for (let t = 0; t < 1; ) {
    const step = stepAt(t);
    // Slows down before a junction
    t += stepAt(t + step) < step ? fine : step;
    rings.push(t > 1 - fine / 4 ? 1 : t);
    t = rings[rings.length - 1];
  }
  return rings;
}

/** Removes what is above a flat end, and closes it. Returns the triangles. */
function cutMesh(
  skin: Skin,
  cut: Cut,
  positions: number[],
  normals: number[],
  index: number[],
): number[] {
  const heights: number[] = [];
  for (let i = 0; i < positions.length; i += 3) {
    const [x, y, z] = positions.slice(i, i + 3);
    heights.push(skin.above(cut, x, y, z));
  }
  const add = (position: number[], normal: number[]) => {
    normals.push(...normal);
    return positions.push(...position) / 3 - 1;
  };
  const flat = cut.normal.toArray();
  const center = add(cut.center.toArray(), flat);
  const result: number[] = [];
  for (let i = 0; i < index.length; i += 3) {
    const corners = index.slice(i, i + 3);
    const kept = corners.filter((v) => heights[v] <= 0).length;
    if (kept === 3) result.push(...corners);
    if (kept === 3 || kept === 0) continue;
    const polygon: number[] = [];
    const edge: number[] = [];
    corners.forEach((v, k) => {
      const w = corners[(k + 1) % 3];
      if (heights[v] <= 0) polygon.push(v);
      if (heights[v] <= 0 === heights[w] <= 0) return;
      // The points out of the reach of the cut have no height
      const [a, b] = [heights[v], heights[w]].map((h) => Math.max(h, -99));
      const t = a / (a - b);
      const mix = (values: number[]) =>
        [0, 1, 2].map(
          (n) =>
            values[3 * v + n] + (values[3 * w + n] - values[3 * v + n]) * t,
        );
      const p = mix(positions);
      polygon.push(add(p, mix(normals)));
      const onEnd = add(p, flat);
      // In the order of the closing triangle
      if (heights[v] <= 0) edge.push(onEnd);
      else edge.unshift(onEnd);
    });
    for (let k = 2; k < polygon.length; k++) {
      result.push(polygon[0], polygon[k - 1], polygon[k]);
    }
    result.push(center, edge[0], edge[1]);
  }
  return result;
}

/** Corners of a cell, then its edges between them */
const CORNERS = Array.from({ length: 8 }, (_, i) => [
  i & 1,
  (i >> 1) & 1,
  i >> 2,
]);
const EDGES = CORNERS.flatMap((_, i) =>
  [1, 2, 4].filter((bit) => !(i & bit)).map((bit) => [i, i | bit]),
);

/**
 * One smooth skin over tubes, as moulded carbon: a regular mesh along the
 * tubes, and one which follows the skin through the junctions and the flat ends.
 * They overlap a little, on the same surface and with the same normals.
 * holes: carved in the skin.
 */
export function blend(
  tubes: readonly Tube[],
  cuts: readonly Cut[],
  holes: readonly Hole[] = [],
): Surface {
  const skin = new Skin(tubes, cuts, holes);
  const positions: number[] = [];
  const normals: number[] = [];
  const index: number[] = [];
  const add = (p: THREE.Vector3) => {
    normals.push(...skin.setNormal(p));
    return positions.push(p.x, p.y, p.z) / 3 - 1;
  };

  type Cell = [number, number, number];
  const queue: { cell: Cell; margin: number }[] = [];
  const cellOf = (p: THREE.Vector3): Cell => [
    Math.floor(p.x / CELL),
    Math.floor(p.y / CELL),
    Math.floor(p.z / CELL),
  ];

  /** The cell of a point, or one beside it, is on the skin */
  const reach = (p: THREE.Vector3, margin: number) => {
    const [x, y, z] = cellOf(p);
    for (const side of [-1, 0, 1]) {
      queue.push({ cell: [x + side, y, z], margin });
      queue.push({ cell: [x, y + side, z], margin });
      queue.push({ cell: [x, y, z + side], margin });
    }
  };

  const p = new THREE.Vector3();
  for (const tube of tubes) {
    const { radial } = tube;
    const rings = getRings(tube, tubes);
    const points: THREE.Vector3[] = [];
    // -1: not on the skin, or in a junction
    const vertices = rings.flatMap((t) =>
      Array.from({ length: radial }, (_, j) => {
        const { axis, out } = tube.point(t, tube.angle(j));
        const p = axis.add(out);
        points.push(p);
        const d = skin.distance(p.x, p.y, p.z);
        if (!skin.isJunction(p, d) && Math.abs(d) < 0.05) return add(p);
        if (Math.abs(d) < CELL) reach(p, 0);
        return -1;
      }),
    );
    const triangle = (...corners: number[]) => {
      const v = corners.map((c) => vertices[c]);
      if (Math.min(...v) >= 0) {
        index.push(...v);
        return;
      }
      if (Math.max(...v) < 0) return;
      // The other mesh has to cover it, its middle too when it is large
      const [a, b, c] = corners.map((i) => points[i]);
      const size = Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a));
      const steps = Math.ceil(size / CELL);
      for (let i = 0; i <= steps; i++) {
        for (let j = 0; j <= steps - i; j++) {
          p.set(0, 0, 0)
            .addScaledVector(a, i / steps)
            .addScaledVector(b, j / steps)
            .addScaledVector(c, 1 - (i + j) / steps);
          reach(p, MARGIN - 1);
        }
      }
    };
    for (let i = 0; i < (rings.length - 1) * radial; i += radial) {
      for (let j = 0; j < radial; j++) {
        const a = i + j;
        const d = i + ((j + 1) % radial);
        triangle(a, a + radial, d);
        triangle(a + radial, d + radial, d);
      }
    }
  }

  // Follows the skin from cell to cell: one vertex in each one
  const id = (x: number, y: number, z: number) =>
    ((x + 1024) * 2048 + y + 1024) * 2048 + z + 1024;
  const corners = new Map<number, number>();
  const valueAt = (x: number, y: number, z: number) => {
    const key = id(x, y, z);
    let value = corners.get(key);
    if (value === undefined) {
      value = skin.distance(x * CELL, y * CELL, z * CELL);
      corners.set(key, value);
    }
    return value;
  };
  const cells = new Map<
    number,
    { cell: Cell; vertex: number; margin: number }
  >();
  const empty = new Set<number>();
  for (let n = 0; n < queue.length; n++) {
    const { cell, margin } = queue[n];
    const [x, y, z] = cell;
    const key = id(x, y, z);
    const known = cells.get(key);
    if (empty.has(key) || (known && known.margin <= margin)) continue;
    const values = CORNERS.map(([i, j, k]) => valueAt(x + i, y + j, z + k));
    let own = known?.margin ?? margin;
    if (known) {
      known.margin = own = margin;
    } else {
      let crossings = 0;
      p.set(0, 0, 0);
      for (const [a, b] of EDGES) {
        if (values[a] < 0 === values[b] < 0) continue;
        const k = values[a] / (values[a] - values[b]);
        const [from, to] = [CORNERS[a], CORNERS[b]];
        p.x += from[0] + (to[0] - from[0]) * k;
        p.y += from[1] + (to[1] - from[1]) * k;
        p.z += from[2] + (to[2] - from[2]) * k;
        crossings++;
      }
      if (!crossings) {
        empty.add(key);
        continue;
      }
      p.divideScalar(crossings);
      p.set(x + p.x, y + p.y, z + p.z).multiplyScalar(CELL);
      // The same direction for both steps: the second one is very short
      const out = skin.setNormal(p);
      for (let i = 0; i < 2; i++) {
        p.addScaledVector(out, -skin.distance(p.x, p.y, p.z));
      }
      if (skin.isJunction(p, 0)) own = 0;
      // Removed below
      if (cuts.some((cut) => skin.above(cut, p.x, p.y, p.z) > 2 * CELL)) {
        own = MARGIN;
      }
      cells.set(key, { cell, vertex: add(p), margin: own });
    }
    if (own >= MARGIN) continue;
    // Through the sides which the skin crosses
    for (let axis = 0; axis < 3; axis++) {
      for (const side of [0, 1]) {
        const inside = CORNERS.map((c, i) => c[axis] === side && values[i] < 0);
        const count = inside.filter(Boolean).length;
        if (count === 0 || count === 4) continue;
        const next: Cell = [x, y, z];
        next[axis] += side ? 1 : -1;
        queue.push({ cell: next, margin: own + 1 });
      }
    }
  }
  /** How close the normals of two vertices are, 1: same */
  const alike = (a: number, b: number) =>
    normals[3 * a] * normals[3 * b] +
    normals[3 * a + 1] * normals[3 * b + 1] +
    normals[3 * a + 2] * normals[3 * b + 2];
  // Four cells around each edge which goes through the skin
  for (const { cell } of cells.values()) {
    const [x, y, z] = cell;
    const start = valueAt(x, y, z) < 0;
    for (let axis = 0; axis < 3; axis++) {
      const end = [x, y, z];
      end[axis]++;
      if (start === valueAt(end[0], end[1], end[2]) < 0) continue;
      const [u, v] = [(axis + 1) % 3, (axis + 2) % 3];
      const around = [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ].map(([i, j]) => {
        const c = [x, y, z];
        c[u] -= i;
        c[v] -= j;
        return cells.get(id(c[0], c[1], c[2]))?.vertex ?? -1;
      });
      if (Math.min(...around) < 0) continue;
      const [a, b, c, d] = start ? around : around.reverse();
      // Cut where the skin turns the least: the reflections show the other way
      if (alike(a, c) >= alike(b, d)) index.push(a, b, c, a, c, d);
      else index.push(b, c, d, b, d, a);
    }
  }
  const skinned = cuts.reduce(
    (triangles, cut) => cutMesh(skin, cut, positions, normals, triangles),
    index,
  );
  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    index: new Uint32Array(skinned),
  };
}
