import * as THREE from "three";
import type { Solid } from "../sculpt.ts";
import { splined } from "../shapes.ts";

/* Hollow blades of the brake levers, and fine lines moulded in their hoods */

/**
 * A section of a blade, which is open at the back: its front and its back seen
 * from the side, then its inner and outer sides across the bike. lips: how much
 * these two sides are shorter than the back, or longer when negative.
 */
export interface Station {
  front: [x: number, y: number];
  back: [x: number, y: number];
  across: [inner: number, outer: number];
  /** Radius of its front corners */
  round: number;
  lips?: [inner: number, outer: number];
}

const WALL = 2;
/** Points of a section: along the sides, in the corners and on the front */
const [SIDE, CORNER, FRONT] = [4, 8, 5];
const RING = 2 * (SIDE + CORNER) + FRONT;
/** Rounded lips, then the inside, which is seen less */
const LIP = 3;
const INSIDE = [0, 0.5, 1];
const RINGS = 72;

export interface Blade {
  /** All of it, or without its outer side when this one has its own paint */
  body: THREE.BufferGeometry;
  outside: THREE.BufferGeometry;
  /** Place on its front; t: from its top to its tip, z: from its middle */
  front: (t: number, z: number) => THREE.Vector3;
  /** Place on its outer side; k: from the back to the front */
  side: (t: number, k: number) => THREE.Vector3;
  length: number;
}

/** Between the stations of a blade, as if it was full */
export function bladeSolid(
  stations: Pick<Station, "front" | "back" | "across">[],
): Solid {
  const all = stations.map(({ front, back, across }) => {
    const deep = Math.hypot(front[0] - back[0], front[1] - back[1]);
    return {
      x: (front[0] + back[0]) / 2,
      y: (front[1] + back[1]) / 2,
      z: (across[0] + across[1]) / 2,
      deep: deep / 2,
      half: (across[1] - across[0]) / 2,
    };
  });
  return (x, y, z) => {
    let least = Infinity;
    for (let i = 1; i < all.length; i++) {
      const [a, b] = [all[i - 1], all[i]];
      const [ex, ey] = [b.x - a.x, b.y - a.y];
      const long = Math.hypot(ex, ey);
      const [dx, dy] = [x - a.x, y - a.y];
      const s = (dx * ex + dy * ey) / long;
      const t = Math.min(Math.max(s / long, 0), 1);
      const mix = (key: keyof typeof a) => a[key] + t * (b[key] - a[key]);
      const along = Math.max(-s, s - long, 0);
      const across = Math.abs(dx * ey - dy * ex) / long - mix("deep");
      const wide = Math.abs(z - mix("z")) - mix("half");
      const outside = Math.hypot(along, Math.max(across, 0), Math.max(wide, 0));
      least = Math.min(least, outside || Math.max(across, wide));
    }
    return least;
  };
}

/** Blade through its stations; ends: length of its rounded top and tip */
export function hollowBlade(
  stations: Station[],
  [top, tip]: [number, number],
  /** Part of its length where its outer side has its own paint */
  painted: [number, number],
): Blade {
  const middles = stations.map(({ front, back }) => [
    (front[0] + back[0]) / 2,
    (front[1] + back[1]) / 2,
  ]);
  let length = 0;
  const at = middles.map(([x, y], i) => {
    if (i) length += Math.hypot(x - middles[i - 1][0], y - middles[i - 1][1]);
    return length;
  });
  const along = (value: (s: Station) => number) => {
    const f = splined(
      ...stations.map((s, i): [number, number] => [at[i], value(s)]),
    );
    return f;
  };
  const values = {
    fx: along(({ front }) => front[0]),
    fy: along(({ front }) => front[1]),
    bx: along(({ back }) => back[0]),
    by: along(({ back }) => back[1]),
    inner: along(({ across }) => across[0]),
    outer: along(({ across }) => across[1]),
    round: along(({ round }) => round),
    innerLip: along(({ lips }) => lips?.[0] ?? 0),
    outerLip: along(({ lips }) => lips?.[1] ?? 0),
  };
  /** Sizes of a section, and from its own axes to the lever */
  const section = (d: number) => {
    const [fx, fy, bx, by] = [
      values.fx(d),
      values.fy(d),
      values.bx(d),
      values.by(d),
    ];
    const depth = Math.hypot(fx - bx, fy - by);
    const [ux, uy] = [(fx - bx) / depth, (fy - by) / depth];
    const [z0, z1] = [values.inner(d), values.outer(d)];
    const half = (z1 - z0) / 2;
    const middle = (z0 + z1) / 2;
    // Smaller and smaller at both ends, as a quarter of a circle
    const end = Math.max(1 - d / top, 1 - (length - d) / tip, 0);
    const size = Math.sqrt(Math.max(1 - end * end, 1e-3));
    const cut = Math.min(top, tip) * (1 - size);
    const sized = (u: number) =>
      d < top
        ? Math.min(Math.max(u, cut), depth - cut)
        : depth / 2 + (u - depth / 2) * size;
    // Its tip is round from the front too
    const last = Math.max(1 - (length - d) / Math.max(tip, 0.9 * half), 0);
    const slim =
      d < top
        ? (half - cut) / half
        : Math.sqrt(Math.max(1 - last * last, 1e-3));
    const place = (u: number, v: number) => {
      const k = sized(u);
      return new THREE.Vector3(bx + ux * k, by + uy * k, middle + v * slim);
    };
    return { depth, half, place, d };
  };
  /** The front is slightly convex */
  const crown = (v: number, half: number) => 0.9 * (v / half) ** 2;

  const ring = (d: number): THREE.Vector3[] => {
    const { depth, half, place } = section(d);
    const r = Math.min(values.round(d), depth - 0.5, half - 0.5);
    const lips = [values.outerLip(d), values.innerLip(d)];
    // Closed near its tip
    const hollow = THREE.MathUtils.smoothstep(length - d, tip + 3, tip + 14);
    const points: THREE.Vector3[] = [];
    const put = (u: number, v: number) => points.push(place(u, v));
    const outline = (k: number): [number, number] => {
      // From the outer lip to the middle of the front
      if (k < SIDE) {
        const t = k / SIDE;
        const from = lips[0] + 1;
        return [from + (depth - r - from) * t, half];
      }
      if (k <= SIDE + CORNER) {
        const a = ((k - SIDE) / CORNER) * (Math.PI / 2);
        return [depth - r + r * Math.sin(a), half - r + r * Math.cos(a)];
      }
      return [depth, 0];
    };
    for (let k = 0; k < SIDE + CORNER; k++) {
      const [u, v] = outline(k);
      put(u - (crown(v, half) * u) / depth, v);
    }
    for (let k = 0; k < FRONT; k++) {
      const v = (half - r) * (1 - (2 * k) / (FRONT - 1));
      put(depth - crown(v, half), v);
    }
    for (let k = SIDE + CORNER - 1; k >= 0; k--) {
      const t = k / SIDE;
      const from = lips[1] + 1;
      const [u, v] =
        k < SIDE ? [from + (depth - r - from) * t, half] : outline(k);
      put(u - (crown(v, half) * u) / depth, -v);
    }
    const wall = Math.min(WALL, 0.45 * half);
    const lip = (side: number, from: number) => {
      for (let k = 1; k <= LIP; k++) {
        const a = (k / (LIP + 1)) * Math.PI;
        put(
          from + 1 - Math.sin(a),
          side * (half - wall / 2 + (wall / 2) * Math.cos(a)),
        );
      }
    };
    const inside = (side: number, from: number) =>
      INSIDE.map((t): [number, number] => {
        const deep =
          from + 1 + (depth - wall - crown(half, half) - from - 1) * t;
        return [
          // Flush with the lips where it is full
          from - 0.1 + (deep - from + 0.1) * hollow,
          side * (half - wall),
        ];
      });
    lip(-1, lips[1]);
    const corner = Math.max(0, r - wall);
    /** Its corners are cut */
    const eased = (list: [number, number][]) => {
      const [u, v] = list[INSIDE.length - 1];
      const k = 0.5 * corner * hollow;
      return [...list.slice(0, -1), [u - k, v], [u, v - Math.sign(v) * k]] as [
        number,
        number,
      ][];
    };
    for (const [u, v] of eased(inside(-1, lips[1]))) put(u, v);
    for (const [u, v] of eased(inside(1, lips[0])).reverse()) put(u, v);
    // The other way round, from the inside to the outside
    const back = points.length;
    lip(1, lips[0]);
    points.splice(back, LIP, ...points.slice(back).reverse());
    return points;
  };

  // Closer to each other at the rounded ends
  const eased = [0, 0.03, 0.12, 0.3, 0.6];
  const middle = Array.from(
    { length: RINGS },
    (_, i) => top + ((length - top - tip) * i) / (RINGS - 1),
  );
  const steps = [
    ...eased.map((k) => k * top),
    ...middle,
    ...eased.map((k) => length - k * tip).reverse(),
  ];
  const rings = steps.map(ring);
  const sides = rings[0].length;
  const positions = rings.flat().flatMap(({ x, y, z }) => [x, y, z]);
  const body: number[] = [];
  const outside: number[] = [];
  steps.slice(1).forEach((d, i) => {
    const t = d / length;
    for (let j = 0; j < sides; j++) {
      const k = (j + 1) % sides;
      const [a, b] = [i * sides + j, i * sides + k];
      const [c, e] = [a + sides, b + sides];
      const paint = t > painted[0] && t <= painted[1] && j < SIDE + CORNER / 2;
      (paint ? outside : body).push(a, c, b, b, c, e);
    }
  });
  // Both ends are almost closed by their last ring
  for (const [start, flip] of [
    [0, true],
    [(steps.length - 1) * sides, false],
  ] as const) {
    const centre = positions.length / 3;
    const sum = new THREE.Vector3();
    for (let j = 0; j < RING; j++) {
      sum.add(new THREE.Vector3().fromArray(positions, 3 * (start + j)));
    }
    positions.push(...sum.divideScalar(RING).toArray());
    for (let j = 0; j < sides; j++) {
      const [a, b] = [start + j, start + ((j + 1) % sides)];
      body.push(centre, ...(flip ? [a, b] : [b, a]));
    }
  }
  const whole = new THREE.BufferGeometry();
  whole.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(positions, 3),
  );
  whole.setIndex([...body, ...outside]);
  whole.computeVertexNormals();
  const part = (index: number[]) => {
    const geometry = whole.clone();
    geometry.setIndex(index);
    return geometry;
  };
  return {
    body: part(body),
    outside: part(outside),
    front: (t, z) => {
      const { depth, half, place } = section(t * length);
      return place(depth - crown(z, half) + 0.15, z);
    },
    side: (t, k) => {
      const { depth, half, place } = section(t * length);
      return place(k * depth, half + 0.15);
    },
    length,
  };
}

/** Where a line passes: the first point of the surface along a ray */
export interface Ray {
  from: THREE.Vector3;
  to: THREE.Vector3;
}

/** Fine lines on a solid, narrower than what its mesh can show */
export function etched(
  solid: Solid,
  lines: Ray[][],
  width = 0.5,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const index: number[] = [];
  const hit = ({ from, to }: Ray) => {
    const dir = to.clone().sub(from);
    const far = dir.length();
    dir.divideScalar(far);
    const p = from.clone();
    for (let d = 0, i = 0; d < far && i < 60; i++) {
      p.copy(from).addScaledVector(dir, d);
      const gap = solid(p.x, p.y, p.z);
      if (gap < 0.02) return p;
      d += Math.max(0.05, 0.8 * gap);
    }
    return null;
  };
  const e = 0.4;
  const slope = ({ x, y, z }: THREE.Vector3) =>
    new THREE.Vector3(
      solid(x + e, y, z) - solid(x - e, y, z),
      solid(x, y + e, z) - solid(x, y - e, z),
      solid(x, y, z + e) - solid(x, y, z - e),
    ).normalize();
  for (const line of lines) {
    const points = line.flatMap((ray) => hit(ray) ?? []);
    if (points.length < 2) continue;
    points.forEach((p, i) => {
      const n = slope(p);
      const last = points.length - 1;
      const side = points[Math.min(i + 1, last)]
        .clone()
        .sub(points[Math.max(i - 1, 0)])
        .cross(n)
        // Thinner at both ends
        .setLength((i % last ? 1 : 0.3) * (width / 2));
      const base = positions.length / 3;
      for (const s of [1, -1]) {
        const q = p.clone().addScaledVector(n, 0.16).addScaledVector(side, s);
        positions.push(q.x, q.y, q.z);
        normals.push(n.x, n.y, n.z);
      }
      if (i) index.push(base - 2, base, base - 1, base - 1, base, base + 1);
    });
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(positions, 3),
  );
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geometry.setIndex(index);
  return geometry;
}
