import * as THREE from "three";
import type { Tube } from "../road/blend.ts";
import { addMesh, loft } from "../tubes.ts";

export interface BeadShape {
  /** Half sizes: along the tube, and above it */
  size: [along: number, above: number];
  /** Between two ripples */
  pitch: number;
}

/** Points around a tube, where it leaves another one near its start or end */
function meeting(tube: Tube, other: Tube, end: 0 | 1, count: number) {
  return Array.from({ length: count }, (_, i) => {
    const angle = (2 * Math.PI * i) / count;
    const inside = (t: number) => {
      const { axis, out } = tube.point(t, angle);
      const p = axis.add(out);
      return other.distance(p.x, p.y, p.z) < 0;
    };
    // From the middle of the tube to its end
    let [a, b] = [0.5, end as number];
    for (let k = 0; k < 14; k++) {
      const t = (a + b) / 2;
      if (inside(t)) b = t;
      else a = t;
    }
    return { t: a, angle };
  });
}

/** Rippled bead around a tube, through a place for each angle */
function ripples(
  tube: Tube,
  places: { t: number; angle: number }[],
  { size: [along, above], pitch }: BeadShape,
): THREE.BufferGeometry {
  const points = places.map(({ t, angle }) => {
    const { axis, out } = tube.point(t, angle);
    return { p: axis.clone().add(out), out: out.clone().normalize() };
  });
  const around = points.reduce(
    (sum, { p }, i) => sum + p.distanceTo(points.at(i - 1)!.p),
    0,
  );
  const waves = Math.max(8, Math.round(around / pitch));
  const dir = tube.point(1, 0).axis.sub(tube.point(0, 0).axis).normalize();
  const rings = points.map(({ p, out }, i) => {
    const phase = (2 * Math.PI * waves * i) / points.length;
    return Array.from({ length: 12 }, (_, j) => {
      const a = (-2 * Math.PI * j) / 12;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      // Crescents, as each drop covers a part of the previous one
      const swell = 1 + 0.14 * Math.cos(phase + 1.5 * c * c);
      return p
        .clone()
        .addScaledVector(dir, along * c * (0.9 + 0.1 * swell))
        .addScaledVector(out, above * s * swell);
    });
  });
  return loft([...rings, rings[0]]);
}

/** Bead where a tube is welded to another one, at its start or its end */
export function addBead(
  group: THREE.Group,
  material: THREE.Material,
  tube: Tube,
  other: Tube,
  end: 0 | 1,
  shape: BeadShape,
): void {
  const count = 240;
  addMesh(
    group,
    ripples(tube, meeting(tube, other, end, count), shape),
    material,
  );
}

/** Bead around a tube, at a distance from its start */
export function addRing(
  group: THREE.Group,
  material: THREE.Material,
  tube: Tube,
  d: number,
  shape: BeadShape,
): void {
  const places = Array.from({ length: 180 }, (_, i) => ({
    t: d / tube.length,
    angle: (2 * Math.PI * i) / 180,
  }));
  addMesh(group, ripples(tube, places, shape), material);
}
