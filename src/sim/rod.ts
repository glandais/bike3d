/*
 * Shape of a housing or a hose: an elastic rod of a given length, held at both
 * ends, which bends as little as it can under its weight and lies on what it
 * touches. Lengths in mm; forces are relative to its bending stiffness.
 */

export type Vec3 = [x: number, y: number, z: number];

/** Distance to the surface of a solid, negative inside */
export type Solid3 = (x: number, y: number, z: number) => number;

export interface RodEnd {
  point: Vec3;
  /** Unit vector along the rod, from its start to its end */
  direction: Vec3;
}

export interface Rod {
  from: RodEnd;
  to: RodEnd;
  /** Where it roughly goes: the side by which it passes the solids */
  route: Vec3[];
  length: number;
  /** Of its section */
  radius: number;
  solids?: Solid3[];
}

/** Largest distance between two points of the rod */
const STEP = 7;
/** Weight of a mm: a rod of 380 mm bends as much from it as from its ends */
const WEIGHT = 1 / 380 ** 3;
/** Much stiffer than the bends, so that the length does not change */
const STRETCH = 1;
const CONTACT = 2e-3;
const ITERATIONS = 250;
/** Largest move of a point in an iteration, and when to stop */
const MAX_MOVE = 15;
const STILL = 0.01;

/** Half width of the matrix: a point depends on two others on each side */
const BAND = 8;

/** Points along a broken line, evenly spaced */
export function respace(points: Vec3[], count: number): Vec3[] {
  const lengths = [0];
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1], points[i]];
    lengths.push(
      lengths[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]),
    );
  }
  const total = lengths[lengths.length - 1];
  let i = 1;
  return Array.from({ length: count + 1 }, (_, n) => {
    const d = (total * n) / count;
    while (i < points.length - 1 && lengths[i] < d) i++;
    const [a, b] = [points[i - 1], points[i]];
    const k = (d - lengths[i - 1]) / (lengths[i] - lengths[i - 1] || 1);
    return a.map((v, c) => v + (b[c] - v) * k) as Vec3;
  });
}

/** Solves a symmetric positive system stored by bands, in place */
function solve(matrix: Float64Array, x: Float64Array): boolean {
  const n = x.length;
  const w = BAND + 1;
  // Cholesky; matrix[i * w + k]: line i, column i - k
  for (let i = 0; i < n; i++) {
    for (let k = Math.min(BAND, i); k >= 0; k--) {
      const j = i - k;
      let sum = matrix[i * w + k];
      for (let c = Math.max(0, i - BAND); c < j; c++) {
        sum -= matrix[i * w + i - c] * matrix[j * w + j - c];
      }
      if (k) matrix[i * w + k] = sum / matrix[j * w];
      else if (sum <= 0) return false;
      else matrix[i * w] = Math.sqrt(sum);
    }
  }
  for (let i = 0; i < n; i++) {
    let sum = x[i];
    for (let k = Math.min(BAND, i); k > 0; k--) {
      sum -= matrix[i * w + k] * x[i - k];
    }
    x[i] = sum / matrix[i * w];
  }
  for (let i = n - 1; i >= 0; i--) {
    let sum = x[i];
    for (let k = Math.min(BAND, n - 1 - i); k > 0; k--) {
      sum -= matrix[(i + k) * w + k] * x[i + k];
    }
    x[i] = sum / matrix[i * w];
  }
  return true;
}

/** Points of the rod, evenly spaced */
export function bendRod(rod: Rod): Vec3[] {
  const { from, to, length, radius, solids = [] } = rod;
  const last = Math.max(8, Math.ceil(length / STEP));
  const h = length / last;
  const beside = ({ point, direction }: RodEnd, d: number) =>
    point.map((v, c) => v + d * direction[c]) as Vec3;
  // The segments at both ends do not move
  const [second, before] = [beside(from, h), beside(to, -h)];
  const start = respace(
    [from.point, second, ...rod.route, before, to.point],
    last,
  );
  start[1] = second;
  start[last - 1] = before;
  let p = Float64Array.from(start.flat());

  const free = last - 3;
  const n = 3 * free;
  const w = BAND + 1;
  const gradient = new Float64Array(n);
  const matrix = new Float64Array(n * w);
  /** Adds to the matrix, for coordinates c and d of the points i and j */
  const add = (i: number, c: number, j: number, d: number, v: number) => {
    const row = 3 * (i - 2) + c;
    const column = 3 * (j - 2) + d;
    if (column > row || column < 0 || row >= n) return;
    matrix[row * w + row - column] += v;
  };
  const pull = (i: number, c: number, v: number) => {
    if (i >= 2 && i <= last - 2) gradient[3 * (i - 2) + c] += v;
  };

  /** Energy of the rod, with its derivatives when asked */
  const energy = (x: Float64Array, derive: boolean): number => {
    if (derive) {
      gradient.fill(0);
      matrix.fill(0);
    }
    let sum = 0;
    const bend = 1 / h ** 3;
    const stiff = STRETCH / h;
    const k = [1, -2, 1];
    for (let i = 1; i < last; i++) {
      for (let c = 0; c < 3; c++) {
        const o = 3 * i + c;
        const d = x[o - 3] - 2 * x[o] + x[o + 3];
        sum += (bend * d * d) / 2;
        if (!derive) continue;
        for (let a = 0; a < 3; a++) {
          pull(i + a - 1, c, bend * k[a] * d);
          for (let b = 0; b <= a; b++) {
            add(i + a - 1, c, i + b - 1, c, bend * k[a] * k[b]);
          }
        }
      }
    }
    for (let i = 1; i < last - 1; i++) {
      const o = 3 * i;
      const e = [x[o + 3] - x[o], x[o + 4] - x[o + 1], x[o + 5] - x[o + 2]];
      const l = Math.hypot(e[0], e[1], e[2]);
      sum += (stiff * (l - h) ** 2) / 2;
      if (!derive) continue;
      const across = Math.max(0, 1 - h / l);
      for (let c = 0; c < 3; c++) {
        const g = (stiff * (l - h) * e[c]) / l;
        pull(i, c, -g);
        pull(i + 1, c, g);
        for (let d = 0; d < 3; d++) {
          const v =
            stiff *
            (((1 - across) * e[c] * e[d]) / (l * l) + (c === d ? across : 0));
          add(i, c, i, d, v);
          add(i + 1, c, i + 1, d, v);
          add(i + 1, c, i, d, -v);
        }
      }
    }
    const touch = CONTACT * h;
    for (let i = 2; i <= last - 2; i++) {
      const o = 3 * i;
      const [px, py, pz] = [x[o], x[o + 1], x[o + 2]];
      sum += WEIGHT * h * py;
      if (derive) pull(i, 1, WEIGHT * h);
      for (const solid of solids) {
        const depth = solid(px, py, pz) - radius;
        if (depth >= 0) continue;
        sum += (touch * depth * depth) / 2;
        if (!derive) continue;
        const s = 0.05;
        const slope = [
          solid(px + s, py, pz) - radius - depth,
          solid(px, py + s, pz) - radius - depth,
          solid(px, py, pz + s) - radius - depth,
        ].map((v) => v / s);
        for (let c = 0; c < 3; c++) {
          pull(i, c, touch * depth * slope[c]);
          for (let d = 0; d <= c; d++) {
            add(i, c, i, d, touch * slope[c] * slope[d]);
          }
        }
      }
    }
    return sum;
  };

  // Newton, damped when a step goes too far
  let damping = 1e-3;
  for (let count = 0; count < ITERATIONS; count++) {
    const now = energy(p, true);
    for (let i = 0; i < n; i++) matrix[i * w] += damping;
    const move = gradient.map((v) => -v);
    if (!solve(matrix, move)) {
      damping *= 8;
      continue;
    }
    const biggest = move.reduce((max, v) => Math.max(max, Math.abs(v)), 0);
    const k = Math.min(1, MAX_MOVE / biggest);
    const next = p.slice();
    move.forEach((v, i) => (next[i + 6] += k * v));
    if (energy(next, false) > now) {
      damping *= 6;
      if (damping > 1e4) break;
      continue;
    }
    p = next;
    damping = Math.max(1e-9, damping / 4);
    if (biggest < STILL && damping < 1e-4) break;
  }
  return Array.from({ length: last + 1 }, (_, i) => [
    p[3 * i],
    p[3 * i + 1],
    p[3 * i + 2],
  ]);
}

/** Smallest radius of the bends of a line of points */
export function tightest(points: Vec3[]): number {
  let least = Infinity;
  for (let i = 1; i < points.length - 1; i++) {
    const [a, b, c] = [points[i - 1], points[i], points[i + 1]];
    const u = b.map((v, k) => v - a[k]);
    const v = c.map((v, k) => v - b[k]);
    const [lu, lv] = [Math.hypot(...u), Math.hypot(...v)];
    const cos = u.reduce((sum, x, k) => sum + x * v[k], 0) / (lu * lv);
    const turned = Math.acos(Math.min(1, Math.max(-1, cos)));
    if (turned > 1e-9) least = Math.min(least, (lu + lv) / 2 / turned);
  }
  return least;
}
