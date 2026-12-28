import type { Vector } from "./mechanism.ts";

/** End of a cable housing, where it is held along an axis */
export interface HousingEnd {
  point: Vector;
  /** Unit vector, along the housing from the frame to the derailleur */
  direction: Vector;
}

export interface Housing {
  length: number;
  /** From the frame to the derailleur, evenly spaced */
  points: Vector[];
  /** Smallest radius of its bends */
  radius: number;
  /** Bend where it reaches the derailleur, 1/mm; negative: backwards */
  entry: number;
}

/** What a housing or a wire stands, mm */
export interface Limits {
  /** Smallest radius of its bends */
  radius: number;
  /** The same where it enters the derailleur, which has to be straighter */
  entry: number;
}

/** Below, the cable rubs and the housing kinks. Assumed. */
export const HOUSING: Limits = { radius: 35, entry: 100 };
/** Electric wire: thin, and nothing slides in it. Assumed. */
export const WIRE: Limits = { radius: 18, entry: 60 };
/** Lengths it can be cut to, mm */
const STEP = 5;
const LONGEST = 300;

const SEGMENTS = 48;
const ITERATIONS = 200;
/** Largest rotation of a segment in an iteration, rad */
const MAX_TURN = 0.25;

const dot = (a: number[], b: number[]) =>
  a.reduce((sum, v, i) => sum + v * b[i], 0);

/**
 * Differences between neighbours, the ends being held half a segment away:
 * solves that tridiagonal system, whose other terms are all -1.
 */
function relax(target: number[]): number[] {
  const last = target.length - 1;
  const x = [...target];
  const upper: number[] = [];
  let pivot = 3;
  x[0] /= pivot;
  for (let i = 1; i <= last; i++) {
    upper.push(1 / pivot);
    pivot = (i === last ? 3 : 2) - upper[i - 1];
    x[i] = (x[i] + x[i - 1]) / pivot;
  }
  for (let i = last - 1; i >= 0; i--) x[i] += upper[i] * x[i + 1];
  return x;
}

/** Solves a symmetric system of 3 equations */
function solve3(a: number[][], b: number[]): number[] {
  const rows = a.map((row, i) => [...row, b[i]]);
  for (let i = 0; i < 3; i++) {
    for (let j = i + 1; j < 3; j++) {
      const k = rows[j][i] / rows[i][i];
      for (let c = i; c < 4; c++) rows[j][c] -= k * rows[i][c];
    }
  }
  const x = [0, 0, 0];
  for (let i = 2; i >= 0; i--) {
    x[i] = (rows[i][3] - dot(rows[i].slice(0, 3), x)) / rows[i][i];
  }
  return x;
}

/**
 * Shape of a housing of that length: an elastic rod held at both ends, which
 * bends as little as it can. It leaves the frame upwards and turns behind the
 * wheel. The unknowns are the directions of its segments: angle in the side
 * view, then towards the outside. Null when it is too short to reach.
 */
export function bendHousing(
  from: HousingEnd,
  to: HousingEnd,
  length: number,
): Housing | null {
  const ds = length / SEGMENTS;
  const gap = to.point.map((v, i) => v - from.point[i]);
  const heading = ([x, y]: Vector) => Math.atan2(y, x);
  const start = heading(from.direction);
  let end = heading(to.direction);
  while (end < start) end += 2 * Math.PI;
  const bounds = [
    [start, end],
    [Math.asin(from.direction[2]), Math.asin(to.direction[2])],
  ];
  const [side, out] = bounds.map(([a, b]) =>
    Array.from(
      { length: SEGMENTS },
      (_, i) => a + ((b - a) * (i + 0.5)) / SEGMENTS,
    ),
  );
  // Shape without any force, from the ends only
  const free = bounds.map(([a, b]) =>
    relax(side.map((_, i) => (i ? 0 : 2 * a) + (i < SEGMENTS - 1 ? 0 : 2 * b))),
  );
  const direction = (i: number): Vector => [
    Math.cos(out[i]) * Math.cos(side[i]),
    Math.cos(out[i]) * Math.sin(side[i]),
    Math.sin(out[i]),
  ];

  let reached = false;
  for (let n = 0; n < ITERATIONS && !reached; n++) {
    const directions = side.map((_, i) => direction(i));
    const error = gap.map(
      (v, k) => v - ds * directions.reduce((sum, d) => sum + d[k], 0),
    );
    // Moves of the end when a segment turns, along x, y and z
    const slopes = [0, 1, 2].map((k) => [
      directions.map((d) => ds * (k === 0 ? -d[1] : k === 1 ? d[0] : 0)),
      directions.map((_, i) => {
        const [c, s] = [Math.cos(side[i]), Math.sin(side[i])];
        const up = Math.sin(out[i]);
        return ds * (k === 0 ? -up * c : k === 1 ? -up * s : Math.cos(out[i]));
      }),
    ]);
    const effects = slopes.map((slope) => slope.map(relax));
    const pull = [side, out].map((angles, j) =>
      angles.map((v, i) => free[j][i] - v),
    );
    // Force at the end which closes the gap
    const force = solve3(
      slopes.map((a) => effects.map((b) => dot(a[0], b[0]) + dot(a[1], b[1]))),
      error.map(
        (v, k) => v - dot(slopes[k][0], pull[0]) - dot(slopes[k][1], pull[1]),
      ),
    );
    const moves = pull.map((angles, j) =>
      angles.map(
        (v, i) =>
          v +
          dot(
            force,
            effects.map((e) => e[j][i]),
          ),
      ),
    );
    const biggest = Math.max(...moves.flat().map(Math.abs));
    const step = Math.min(0.7, MAX_TURN / biggest);
    [side, out].forEach((angles, j) =>
      angles.forEach((_, i) => (angles[i] += step * moves[j][i])),
    );
    reached = biggest < 1e-5 && Math.hypot(...error) < 1e-3;
  }
  if (!reached) return null;

  const points: Vector[] = [from.point];
  const directions = side.map((_, i) => direction(i));
  directions.forEach((d, i) =>
    points.push(points[i].map((v, k) => v + ds * d[k]) as Vector),
  );
  // The ends are half a segment away from the middle of the first and last ones
  const all = [from.direction, ...directions, to.direction];
  const radii = all.slice(1).map((d, i) => {
    const turned = Math.acos(Math.min(1, dot(d, all[i])));
    return (i === 0 || i === SEGMENTS ? ds / 2 : ds) / turned;
  });
  return {
    length,
    points,
    radius: Math.min(...radii),
    entry: (end - side[SEGMENTS - 1]) / (ds / 2),
  };
}

/**
 * Cut as a mechanic does: the shortest housing which has no tight bend and
 * enters the barrel adjuster straight.
 */
export function cutHousing(
  from: HousingEnd,
  to: HousingEnd,
  limits: Limits = HOUSING,
): Housing {
  const good = (h: Housing | null) =>
    h !== null && h.radius >= limits.radius && h.entry <= 1 / limits.entry;
  const chord = Math.hypot(...to.point.map((v, i) => v - from.point[i]));
  let short = Math.floor(chord / STEP);
  let long = LONGEST / STEP;
  let best = bendHousing(from, to, long * STEP);
  while (long - short > 1) {
    const middle = Math.floor((short + long) / 2);
    const housing = bendHousing(from, to, middle * STEP);
    if (good(housing)) [long, best] = [middle, housing];
    else short = middle;
  }
  if (!best) throw new Error("The housing does not reach the derailleur");
  return best;
}
