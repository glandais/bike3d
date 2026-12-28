/** What a mesh of the bike gives to a drawing. Matrices: 16 numbers each, mm */
export interface Solid {
  layer: string;
  positions: ArrayLike<number>;
  index: ArrayLike<number> | null;
  matrices: Float32Array;
}

export type ViewSide = "side" | "front" | "rear" | "top";

type Axis = readonly [x: number, y: number, z: number];

/** Right and up on the sheet, then towards the viewer, in the axes of the bike */
export const VIEW_AXES: Record<ViewSide, readonly [Axis, Axis, Axis]> = {
  side: [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ],
  front: [
    [0, 0, -1],
    [0, 1, 0],
    [1, 0, 0],
  ],
  rear: [
    [0, 0, 1],
    [0, 1, 0],
    [-1, 0, 0],
  ],
  top: [
    [1, 0, 0],
    [0, 0, -1],
    [0, 1, 0],
  ],
};

/** x, y of the points, one after the other */
export type Polyline = number[];
export type Outlines = Record<string, Polyline[]>;

/** Of the image which tells what is hidden, mm */
const PIXEL = 0.5;
/** A line this far behind a surface is still on it, mm */
const DEPTH_MARGIN = 0.2;
/** What is behind the outline of a surface is at least that far, mm */
const STEP = 0.7;
/** The same at the border of a mesh, where another surface often goes on, mm */
const BORDER_STEP = 4;
/** Cosine of the angle between two faces which makes an edge */
const CREASE = Math.cos((35 * Math.PI) / 180);
/** Precision of the ends of the segments which are joined, mm */
const GRID = 0.01;
/** How far the simplified lines may be from the mesh, mm */
const TOLERANCE = 0.08;
/** Shorter pieces are only noise at the limit of what is hidden, mm */
const MIN_LENGTH = 1;

/** Numbers the keys in the order in which they come */
class Numbering {
  private keys: Float64Array;
  private values: Int32Array;
  private mask: number;
  size = 0;

  constructor(expected: number) {
    const capacity = 2 ** Math.ceil(Math.log2(2 * expected + 2));
    this.keys = new Float64Array(capacity).fill(-1);
    this.values = new Int32Array(capacity);
    this.mask = capacity - 1;
  }

  of(key: number): number {
    const low = key % 4294967296 | 0;
    const high = (key / 4294967296) | 0;
    let h = Math.imul(low ^ Math.imul(high, 0x9e3779b1), 0x85ebca6b);
    h = (h ^ (h >>> 15)) & this.mask;
    while (this.keys[h] !== key) {
      if (this.keys[h] === -1) {
        this.keys[h] = key;
        this.values[h] = this.size++;
        break;
      }
      h = (h + 1) & this.mask;
    }
    return this.values[h];
  }
}

/** Mesh whose faces know their neighbors */
interface Welded {
  points: Float64Array;
  faces: Uint32Array;
  /** Both ends, both faces; the second face is -1 on the border */
  edges: Int32Array;
  /** Edges between two faces which are drawn wherever they are seen from */
  sharp: Uint8Array;
}

/** Finds the shared edges: the vertices are often repeated for the normals */
function weld({ positions, index }: Solid): Welded {
  const low = [Infinity, Infinity, Infinity];
  const high = [-Infinity, -Infinity, -Infinity];
  const total = positions.length / 3;
  for (let i = 0; i < 3 * total; i++) {
    low[i % 3] = Math.min(low[i % 3], positions[i]);
    high[i % 3] = Math.max(high[i % 3], positions[i]);
  }
  const quantum =
    Math.max(high[0] - low[0], high[1] - low[1], high[2] - low[2]) / 1e5 || 1;
  const seen = new Numbering(total);
  const ids = new Uint32Array(total);
  const points: number[] = [];
  for (let i = 0; i < total; i++) {
    let key = 0;
    for (let k = 0; k < 3; k++) {
      key =
        key * 131072 + Math.round((positions[3 * i + k] - low[k]) / quantum);
    }
    const known = seen.size;
    ids[i] = seen.of(key);
    if (ids[i] === known) {
      points.push(positions[3 * i], positions[3 * i + 1], positions[3 * i + 2]);
    }
  }

  const corners = index ? index.length : total;
  const faces: number[] = [];
  for (let i = 0; i + 2 < corners; i += 3) {
    const [a, b, c] = index
      ? [ids[index[i]], ids[index[i + 1]], ids[index[i + 2]]]
      : [ids[i], ids[i + 1], ids[i + 2]];
    if (a !== b && b !== c && c !== a) faces.push(a, b, c);
  }

  const count = faces.length / 3;
  const normals = new Float64Array(faces.length);
  for (let f = 0; f < count; f++) {
    const [a, b, c] = [
      3 * faces[3 * f],
      3 * faces[3 * f + 1],
      3 * faces[3 * f + 2],
    ];
    const [ux, uy, uz] = [0, 1, 2].map((k) => points[b + k] - points[a + k]);
    const [vx, vy, vz] = [0, 1, 2].map((k) => points[c + k] - points[a + k]);
    const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    const length = Math.hypot(n[0], n[1], n[2]);
    // A sliver has no direction: it makes no sharp edge
    const thin = length < 1e-4 * (ux * ux + uy * uy + uz * uz);
    for (let k = 0; k < 3; k++) normals[3 * f + k] = thin ? 0 : n[k] / length;
  }

  const numbers = new Numbering(faces.length);
  const edges: number[] = [];
  const vertices = seen.size;
  for (let f = 0; f < count; f++) {
    for (let k = 0; k < 3; k++) {
      const a = faces[3 * f + k];
      const b = faces[3 * f + ((k + 1) % 3)];
      const known = numbers.size;
      const e = numbers.of(Math.min(a, b) * vertices + Math.max(a, b));
      if (e === known) edges.push(a, b, f, -1);
      else if (edges[4 * e + 3] < 0) edges[4 * e + 3] = f;
    }
  }
  const sharp = new Uint8Array(numbers.size);
  for (let e = 0; e < sharp.length; e++) {
    const [f, g] = [3 * edges[4 * e + 2], 3 * edges[4 * e + 3]];
    if (g < 0) continue;
    const dot =
      normals[f] * normals[g] +
      normals[f + 1] * normals[g + 1] +
      normals[f + 2] * normals[g + 2];
    const flat = (n: number) =>
      normals[n] === 0 && normals[n + 1] === 0 && normals[n + 2] === 0;
    sharp[e] = !flat(f) && !flat(g) && dot < CREASE ? 1 : 0;
  }
  return {
    points: Float64Array.from(points),
    faces: Uint32Array.from(faces),
    edges: Int32Array.from(edges),
    sharp,
  };
}

/** Points of an instance on the sheet, and their height above it */
function project(
  { points }: Welded,
  matrices: Float32Array,
  instance: number,
  axes: readonly [Axis, Axis, Axis],
): Float32Array {
  const m = matrices.subarray(16 * instance, 16 * instance + 16);
  // Rows of the view applied to the columns of the matrix
  const rows = axes.map(([x, y, z]) =>
    [0, 4, 8, 12].map((c) => x * m[c] + y * m[c + 1] + z * m[c + 2]),
  );
  const result = new Float32Array(points.length);
  for (let i = 0; i < points.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      const [a, b, c, d] = rows[k];
      result[i + k] = a * points[i] + b * points[i + 1] + c * points[i + 2] + d;
    }
  }
  return result;
}

/** Heights of what is seen, on a grid of pixels */
class DepthImage {
  private readonly x0: number;
  private readonly y0: number;
  private readonly width: number;
  private readonly height: number;
  private readonly depth: Float32Array;

  constructor(x0: number, y0: number, x1: number, y1: number) {
    // One more pixel all around for the neighbors
    this.x0 = x0 - 2 * PIXEL;
    this.y0 = y0 - 2 * PIXEL;
    this.width = Math.ceil((x1 - x0) / PIXEL) + 5;
    this.height = Math.ceil((y1 - y0) / PIXEL) + 5;
    this.depth = new Float32Array(this.width * this.height).fill(-Infinity);
  }

  /** p: points, see project; a, b, c: where the corners start */
  fill(p: Float32Array, a: number, b: number, c: number): void {
    const { width, depth } = this;
    const ax = (p[a] - this.x0) / PIXEL - 0.5;
    const ay = (p[a + 1] - this.y0) / PIXEL - 0.5;
    const bx = (p[b] - this.x0) / PIXEL - 0.5;
    const by = (p[b + 1] - this.y0) / PIXEL - 0.5;
    const cx = (p[c] - this.x0) / PIXEL - 0.5;
    const cy = (p[c + 1] - this.y0) / PIXEL - 0.5;
    const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    if (Math.abs(area) < 1e-9) return;
    const left = Math.ceil(Math.min(ax, bx, cx));
    const right = Math.floor(Math.max(ax, bx, cx));
    const bottom = Math.ceil(Math.min(ay, by, cy));
    const top = Math.floor(Math.max(ay, by, cy));
    for (let y = bottom; y <= top; y++) {
      for (let x = left; x <= right; x++) {
        const u = ((bx - x) * (cy - y) - (by - y) * (cx - x)) / area;
        const v = ((cx - x) * (ay - y) - (cy - y) * (ax - x)) / area;
        const w = 1 - u - v;
        if (u < -1e-6 || v < -1e-6 || w < -1e-6) continue;
        const z = u * p[a + 2] + v * p[b + 2] + w * p[c + 2];
        const i = y * width + x;
        if (z > depth[i]) depth[i] = z;
      }
    }
  }

  /**
   * An edge is seen when nothing is above it on one of its sides: a round tube
   * is above its own outline, on the inside. An outline also needs a void there,
   * unlike a surface which is only a bit uneven.
   */
  sees(x: number, y: number, z: number, margin: number): boolean {
    const limit = z + margin;
    const i = Math.floor((x - this.x0) / PIXEL);
    const j = Math.floor((y - this.y0) / PIXEL);
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const seen = this.depth[(j + dy) * this.width + i + dx];
        if (seen <= limit) return true;
      }
    }
    return false;
  }
}

/** Keeps the points which are needed to stay close to a line */
export function simplify(line: Polyline, tolerance = TOLERANCE): Polyline {
  const last = line.length / 2 - 1;
  const kept = new Uint8Array(last + 1);
  kept[0] = kept[last] = 1;
  const stack = [[0, last]];
  while (stack.length) {
    const [from, to] = stack.pop()!;
    const [x, y] = [line[2 * from], line[2 * from + 1]];
    const [dx, dy] = [line[2 * to] - x, line[2 * to + 1] - y];
    const square = dx * dx + dy * dy;
    let farthest = -1;
    let most = tolerance;
    for (let i = from + 1; i < to; i++) {
      const [px, py] = [line[2 * i] - x, line[2 * i + 1] - y];
      const t = square
        ? Math.max(0, Math.min(1, (px * dx + py * dy) / square))
        : 0;
      const d = Math.hypot(px - t * dx, py - t * dy);
      if (d > most) [farthest, most] = [i, d];
    }
    if (farthest < 0) continue;
    kept[farthest] = 1;
    stack.push([from, farthest], [farthest, to]);
  }
  return line.filter((_, i) => kept[i >> 1]);
}

const lengthOf = (line: Polyline): number => {
  let length = 0;
  for (let i = 2; i < line.length; i += 2) {
    length += Math.hypot(line[i] - line[i - 2], line[i + 1] - line[i - 1]);
  }
  return length;
};

/** Joins segments (x, y, x, y) into long lines; the same one twice is kept once */
export function join(segments: number[]): Polyline[] {
  const total = segments.length / 4;
  const numbers = new Numbering(2 * total);
  const points: [number, number][] = [];
  const at = (x: number, y: number) => {
    const [i, j] = [Math.round(x / GRID), Math.round(y / GRID)];
    const known = numbers.size;
    const id = numbers.of((i + 2 ** 25) * 2 ** 26 + j + 2 ** 25);
    if (id === known) points.push([i * GRID, j * GRID]);
    return id;
  };
  const ends: number[] = [];
  const known = new Set<number>();
  for (let s = 0; s < segments.length; s += 4) {
    const a = at(segments[s], segments[s + 1]);
    const b = at(segments[s + 2], segments[s + 3]);
    const key = Math.min(a, b) * 2 ** 26 + Math.max(a, b);
    if (a === b || known.has(key)) continue;
    known.add(key);
    ends.push(a, b);
  }
  const around: number[][] = points.map(() => []);
  ends.forEach((id, i) => around[id].push(i >> 1));
  const used = new Uint8Array(ends.length / 2);
  const follow = (start: number, first: number): Polyline => {
    const line = [...points[start]];
    let [id, segment]: [number, number | undefined] = [start, first];
    while (segment !== undefined) {
      used[segment] = 1;
      id = ends[2 * segment] === id ? ends[2 * segment + 1] : ends[2 * segment];
      line.push(...points[id]);
      segment =
        around[id].length === 2 ? around[id].find((s) => !used[s]) : undefined;
    }
    return line;
  };
  const lines: Polyline[] = [];
  // From the ends and the crossings, then the loops which have none
  for (const loops of [false, true]) {
    around.forEach((list, id) => {
      if (!loops && list.length === 2) return;
      for (const s of list) if (!used[s]) lines.push(follow(id, s));
    });
  }
  return lines;
}

/** The visible lines of the parts from one side, by layer */
function traceView(
  solids: Solid[],
  welded: Welded[],
  axes: readonly [Axis, Axis, Axis],
): Outlines {
  const placed = solids.flatMap(({ layer, matrices }, s) =>
    Array.from({ length: matrices.length / 16 }, (_, i) => ({
      layer,
      mesh: welded[s],
      p: project(welded[s], matrices, i, axes),
    })),
  );
  const box = [Infinity, Infinity, -Infinity, -Infinity];
  for (const { p } of placed) {
    for (let i = 0; i < p.length; i += 3) {
      box[0] = Math.min(box[0], p[i]);
      box[1] = Math.min(box[1], p[i + 1]);
      box[2] = Math.max(box[2], p[i]);
      box[3] = Math.max(box[3], p[i + 1]);
    }
  }
  if (!placed.length) return {};
  const image = new DepthImage(box[0], box[1], box[2], box[3]);
  for (const { mesh, p } of placed) {
    const { faces } = mesh;
    for (let f = 0; f < faces.length; f += 3) {
      image.fill(p, 3 * faces[f], 3 * faces[f + 1], 3 * faces[f + 2]);
    }
  }

  const segments: Record<string, number[]> = {};
  for (const { layer, mesh, p } of placed) {
    const { faces, edges, sharp } = mesh;
    const list = (segments[layer] ??= []);
    const facing = new Uint8Array(faces.length / 3);
    for (let f = 0; f < facing.length; f++) {
      const [a, b, c] = [
        3 * faces[3 * f],
        3 * faces[3 * f + 1],
        3 * faces[3 * f + 2],
      ];
      const area =
        (p[b] - p[a]) * (p[c + 1] - p[a + 1]) -
        (p[b + 1] - p[a + 1]) * (p[c] - p[a]);
      facing[f] = area > 0 ? 1 : 0;
    }
    for (let e = 0; e < sharp.length; e++) {
      const second = edges[4 * e + 3];
      const border = second < 0;
      const turns = !border && facing[edges[4 * e + 2]] !== facing[second];
      if (!sharp[e] && !turns && !border) continue;
      const margin = sharp[e] ? DEPTH_MARGIN : border ? -BORDER_STEP : -STEP;
      const [a, b] = [3 * edges[4 * e], 3 * edges[4 * e + 1]];
      const [x, y, z] = [p[a], p[a + 1], p[a + 2]];
      const [dx, dy, dz] = [p[b] - x, p[b + 1] - y, p[b + 2] - z];
      const length = Math.hypot(dx, dy);
      if (length < GRID) continue;
      const n = Math.ceil(length / PIXEL);
      let from = -1;
      for (let i = 0; i <= n; i++) {
        const t = (i + 0.5) / n;
        const seen =
          i < n && image.sees(x + t * dx, y + t * dy, z + t * dz, margin);
        if (seen && from < 0) from = i;
        if (seen || from < 0) continue;
        const [t0, t1] = [from / n, i / n];
        list.push(x + t0 * dx, y + t0 * dy, x + t1 * dx, y + t1 * dy);
        from = -1;
      }
    }
  }
  return Object.fromEntries(
    Object.entries(segments).map(([layer, list]) => [
      layer,
      join(list)
        .filter((line) => lengthOf(line) > MIN_LENGTH)
        .map((line) => simplify(line)),
    ]),
  );
}

/** Of the parts of a layer: x, y, z, in the axes of the bike */
export interface Box {
  min: [number, number, number];
  max: [number, number, number];
}

export interface Tracing {
  outlines: Partial<Record<ViewSide, Outlines>>;
  boxes: Record<string, Box>;
  /** Where an axis leaves the bike, from its origin; see TraceJob */
  reach: number;
}

export interface TraceJob {
  solids: Solid[];
  views: ViewSide[];
  /** Line of the side view: the seat tube, to find the top of the saddle */
  axis: { x: number; y: number; dx: number; dy: number };
}

/** onView: called before the lines of each view, which take time */
export function trace(
  { solids, views, axis }: TraceJob,
  onView: (view: ViewSide) => void = () => {},
): Tracing {
  const welded = solids.map(weld);
  const boxes: Record<string, Box> = {};
  let reach = 0;
  solids.forEach(({ layer, matrices }, s) => {
    const box = (boxes[layer] ??= {
      min: [Infinity, Infinity, Infinity],
      max: [-Infinity, -Infinity, -Infinity],
    });
    for (let i = 0; i < matrices.length / 16; i++) {
      // Right, up and towards the viewer are x, y and z from the side
      const p = project(welded[s], matrices, i, VIEW_AXES.side);
      for (let j = 0; j < p.length; j++) {
        const k = j % 3;
        box.min[k] = Math.min(box.min[k], p[j]);
        box.max[k] = Math.max(box.max[k], p[j]);
      }
      const { edges } = welded[s];
      for (let e = 0; e < edges.length; e += 4) {
        const [a, b] = [3 * edges[e], 3 * edges[e + 1]];
        const [ax, ay] = [p[a] - axis.x, p[a + 1] - axis.y];
        const [bx, by] = [p[b] - axis.x, p[b + 1] - axis.y];
        // Distances to the axis, on one side or the other
        const da = ax * axis.dy - ay * axis.dx;
        const db = bx * axis.dy - by * axis.dx;
        if (da * db > 0 || da === db) continue;
        const k = da / (da - db);
        const [x, y] = [ax + k * (bx - ax), ay + k * (by - ay)];
        reach = Math.max(reach, x * axis.dx + y * axis.dy);
      }
    }
  });
  const outlines: Tracing["outlines"] = {};
  for (const view of views) {
    onView(view);
    outlines[view] = traceView(solids, welded, VIEW_AXES[view]);
  }
  return { outlines, boxes, reach };
}
