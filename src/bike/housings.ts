import * as THREE from "three";
import { type Solid3, type Vec3, bendRod, tightest } from "../sim/rod.ts";
import type { Materials } from "./materials.ts";
import type { BarShape } from "./road/cockpit.ts";
import type { Tube } from "./road/blend.ts";
import { curveThrough, v3 } from "./shapes.ts";
import { addMesh, curve, line, loft, sweep } from "./tubes.ts";

/* Housings and hoses between the bar, the frame and the brakes */

/** Outer radii of the housings */
export const BRAKE = 2.5;
export const SHIFT = 2.1;
/** Radius of the bends below which a housing should be longer */
const TIGHT = 28;

/** Place of a housing, with its direction from its start to its end */
export interface Held {
  point: THREE.Vector3;
  direction: THREE.Vector3;
  /** Where it starts before this place, out of sight */
  hidden?: THREE.Vector3;
}

const held = ({ point, direction }: Held) => ({
  point: point.toArray() as Vec3,
  direction: direction.clone().normalize().toArray() as Vec3,
});

/** The other way along a housing */
export const reversed = ({ point, direction }: Held): Held => ({
  point,
  direction: direction.clone().negate(),
});

/** Broken line with round sides, which the housings do not cross */
export function rounded(points: THREE.Vector3[], radius: number): Solid3 {
  const list = points.map((p) => p.toArray());
  const box = new THREE.Box3().setFromPoints(points);
  const [low, high] = [box.min.toArray(), box.max.toArray()];
  return (x, y, z) => {
    const dx = Math.max(low[0] - x, 0, x - high[0]);
    const dy = Math.max(low[1] - y, 0, y - high[1]);
    const dz = Math.max(low[2] - z, 0, z - high[2]);
    const far = Math.hypot(dx, dy, dz) - radius;
    if (far > 8) return far;
    let best = Infinity;
    for (let i = 1; i < list.length; i++) {
      const [a, b] = [list[i - 1], list[i]];
      const [ex, ey, ez] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const [px, py, pz] = [x - a[0], y - a[1], z - a[2]];
      const l2 = ex * ex + ey * ey + ez * ez || 1;
      const k = Math.min(1, Math.max(0, (px * ex + py * ey + pz * ez) / l2));
      const d = Math.hypot(px - k * ex, py - k * ey, pz - k * ez);
      if (d < best) best = d;
    }
    return best - radius;
  };
}

/** Cylinder with flat ends */
export function column(
  a: THREE.Vector3,
  b: THREE.Vector3,
  radius: number,
): Solid3 {
  const dir = b.clone().sub(a);
  const length = dir.length();
  dir.normalize();
  return (x, y, z) => {
    const [px, py, pz] = [x - a.x, y - a.y, z - a.z];
    const d = px * dir.x + py * dir.y + pz * dir.z;
    const side =
      Math.hypot(px - d * dir.x, py - d * dir.y, pz - d * dir.z) - radius;
    const end = Math.max(-d, d - length);
    return side > 0 && end > 0 ? Math.hypot(side, end) : Math.max(side, end);
  };
}

export const tubeSolid =
  (tube: Tube): Solid3 =>
  (x, y, z) =>
    tube.distance(x, y, z, 8);

interface Bend {
  from: Held;
  to: Held;
  /** Where it roughly goes, which also gives its length */
  route: THREE.Vector3[];
  /** Length, compared to the one of a smooth curve through the route */
  slack?: number;
  radius?: number;
  avoid?: Solid3[];
}

interface Drawn {
  radius?: number;
  material?: keyof Materials;
  /** Metal ends at its start and at its end */
  ferrules?: [start: boolean, end: boolean];
}

/** All the housings of a bike: they pass beside each other */
export class Loom {
  private readonly group: THREE.Object3D;
  private readonly m: Materials;
  private readonly solids: Solid3[];

  constructor(group: THREE.Object3D, m: Materials, solids: Solid3[]) {
    this.group = group;
    this.m = m;
    this.solids = [...solids];
  }

  /** Free loop between two places */
  bend(options: Bend): THREE.Vector3[] {
    const { from, to, route, slack = 1, radius = BRAKE, avoid = [] } = options;
    const length = curveThrough([from.point, ...route, to.point]).getLength();
    const rod = {
      from: held(from),
      to: held(to),
      route: route.map((p) => p.toArray() as Vec3),
      radius,
      solids: [...this.solids, ...avoid],
    };
    let best: Vec3[] = [];
    let widest = 0;
    // Longer when it is bent too much
    for (
      let more = slack;
      widest < TIGHT && more < slack + 0.35;
      more += 0.08
    ) {
      const points = bendRod({ ...rod, length: more * length });
      const bend = tightest(points);
      if (bend > widest) [best, widest] = [points, bend];
    }
    return best.map((p) => v3(...p));
  }

  /** Draws a housing, which the next ones avoid */
  draw(points: THREE.Vector3[], options: Drawn = {}): void {
    const { radius = BRAKE, material = "housing", ferrules = [] } = options;
    const path = curve(points, 2 * points.length);
    addMesh(this.group, sweep(path, radius, { sides: 14 }), this.m[material]);
    for (const [i, list] of [path, [...path].reverse()].entries()) {
      if (!ferrules[i]) continue;
      const dir = list[2].clone().sub(list[0]).normalize();
      const at = (d: number) => list[0].clone().addScaledVector(dir, d);
      for (const [a, b, r] of [
        [-0.6, 10, radius + 0.6],
        [-0.6, 1.4, radius + 1],
      ]) {
        const body = sweep(line(at(a), at(b)), r, { sides: 18 });
        addMesh(this.group, body, this.m.black);
      }
    }
    this.solids.push(rounded(points, radius));
  }

  lay(options: Bend & Drawn): THREE.Vector3[] {
    const points = this.bend(options);
    const { hidden } = options.from;
    this.draw(hidden ? [hidden, ...points] : points, options);
    return points;
  }
}

/** Middle part of a road bar, for the housings which pass beside it */
export const barSolid = (
  center: THREE.Vector3,
  { points }: Pick<BarShape, "points">,
): Solid3 => {
  const half = points.slice(0, 5);
  return rounded(
    [
      ...half
        .slice(1)
        .reverse()
        .map(([x, y, z]) => v3(x, y, -z)),
      ...half.map(([x, y, z]) => v3(x, y, z)),
    ].map((p) => p.add(center)),
    16.4,
  );
};

/** Clamp of a stem around the bar, with the heads of its bolts */
export const clampSolid = (center: THREE.Vector3): Solid3 =>
  column(center.clone().setZ(-24), center.clone().setZ(24), 26.5);

/** Ring of the mount of the computer, on the right */
export const mountSolid = (center: THREE.Vector3): Solid3 =>
  column(center.clone().setZ(26), center.clone().setZ(38), 18.4);

/**
 * Where a housing comes out of the tape of a road bar; angle: around the bar,
 * from the front to the bottom
 */
export function tapeEnd(
  center: THREE.Vector3,
  { points, taped }: Pick<BarShape, "points" | "taped">,
  side: number,
  angle: number,
): Held {
  const bar = curveThrough(points.map(([x, y, z]) => v3(x, y, side * z)));
  const direction = bar.getTangentAt(taped).negate();
  const out = v3(Math.cos(angle), -Math.sin(angle));
  out.addScaledVector(direction, -out.dot(direction)).normalize();
  const from = (radius: number, d: number) =>
    bar
      .getPointAt(taped)
      .addScaledVector(out, radius)
      .addScaledVector(direction, d)
      .add(center);
  // It comes from under the tape, and leaves it on its surface
  return {
    point: from(15.6, 2),
    hidden: from(11.5, -7),
    direction: direction.addScaledVector(out, 0.24).normalize(),
  };
}

/** Rubber collar of a housing which goes into a frame or a stem */
export function addGrommet(
  group: THREE.Object3D,
  { rubber }: Materials,
  { point, direction }: Held,
  radius = BRAKE,
): void {
  const at = (d: number) => point.clone().addScaledVector(direction, d);
  const body = sweep(
    line(at(-4), at(5), 5),
    (t) => {
      const r = radius + 0.7 + 1.5 * Math.min(1, 2 * t);
      return [r, r];
    },
    { sides: 20 },
  );
  addMesh(group, body, rubber);
}

/** Cable tie around a tube and a housing along it, with its tail */
export function addZipTie(
  group: THREE.Object3D,
  { black }: Materials,
  tube: Tube,
  d: number,
  angle: number,
  /** Side where the head is, across the tube */
  side = 1,
): void {
  const { axis, out } = tube.point(d / tube.length, angle);
  const dir = tube.point(1, 0).axis.sub(tube.point(0, 0).axis).normalize();
  const up = out.clone().normalize();
  const across = dir.clone().cross(up).normalize();
  // Outline around both of them
  const far = out.length() + BRAKE;
  const outline = Array.from({ length: 48 }, (_, i) => {
    const a = (i / 48) * 2 * Math.PI;
    const n = up
      .clone()
      .multiplyScalar(Math.cos(a))
      .addScaledVector(across, Math.sin(a));
    // The angles of the tube go the other way
    const around = tube.point(d / tube.length, angle - a).out;
    const small = up
      .clone()
      .multiplyScalar(far)
      .addScaledVector(n, BRAKE + 1);
    const large = around.clone().multiplyScalar(1 + 1 / around.length());
    return small.dot(n) > large.dot(n) ? small : large;
  });
  const ring = (s: number) =>
    outline.map((p) => p.clone().add(axis).addScaledVector(dir, s));
  addMesh(group, loft([ring(-1.3), ring(1.3)]), black);
  const head = axis
    .clone()
    .addScaledVector(up, far + 1)
    .addScaledVector(across, side * (BRAKE + 1.6));
  const block = sweep(
    line(
      head.clone().addScaledVector(dir, -2.4),
      head.clone().addScaledVector(dir, 2.4),
    ),
    2.3,
    { sides: 16, roundness: 0.4 },
  );
  addMesh(group, block, black);
  const tail = line(
    head,
    head
      .clone()
      .addScaledVector(up, 7)
      .addScaledVector(across, side * 1.5),
  );
  addMesh(
    group,
    sweep(tail, () => [0.5, 1.2], { sides: 10, ref: across, roundness: 0.4 }),
    black,
  );
}

/** Small clip which holds two housings together, at a part of the first one */
export function addClasp(
  group: THREE.Object3D,
  { black }: Materials,
  first: THREE.Vector3[],
  second: THREE.Vector3[],
  part: number,
): void {
  const i = Math.round(part * (first.length - 1));
  const place = first[i];
  const other = second.reduce((best, p) =>
    p.distanceTo(place) < best.distanceTo(place) ? p : best,
  );
  const dir = first[i + 1]
    .clone()
    .sub(first[i - 1])
    .normalize();
  for (const p of [place, other]) {
    const ends = line(
      p.clone().addScaledVector(dir, -3),
      p.clone().addScaledVector(dir, 3),
    );
    addMesh(group, sweep(ends, BRAKE + 1.1, { sides: 18 }), black);
  }
  addMesh(group, sweep(line(place, other), 2, { sides: 12 }), black);
}
