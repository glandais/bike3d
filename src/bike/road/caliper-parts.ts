import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import type { Materials } from "../materials.ts";
import { type Solid, box, corner, melt, sculpt } from "../sculpt.ts";
import { Part, addSocketHead, rod, v3 } from "../shapes.ts";
import { ROTOR_RADIUS } from "./rotors.ts";
import { FRONT_BOLT_Z, MOUNT, PISTON, REAR_BOLT_Z } from "./skins.ts";

/*
 * What the disc brake calipers share. Their origin is on the mount, under the
 * pistons; x: away from the axle, y: away from the stay, z: towards the wheel,
 * from the rotor.
 */

export type Triple = [number, number, number];

/** Shape of a caliper, on the fork or on the stay */
export interface CaliperShape {
  build: (m: Materials, front: boolean) => Part;
  /** Start of the hose, which then goes to the stay or to the blade */
  hose: [Triple, Triple];
}

/** Range on one side of the rotor: 1: the wheel, -1: outside */
export const beside = (
  side: number,
  near: number,
  far: number,
): [number, number] => (side > 0 ? [near, far] : [-far, -near]);

/** Of the pistons, above the mount */
export const PISTON_HEIGHT = PISTON.y - MOUNT;
/** Axle of the wheel */
export const AXLE = { x: -PISTON.x, y: -MOUNT };
/** Bolts of the caliper itself: through the stay, or in the plate */
export const BOLTS = [-15, 19] as const;
/** Bolts of the plate of the fork */
const PLATE_BOLTS = [-32, 42];
/** Thickness of the plate between the fork and its caliper */
export const PLATE = 5;

export const boltZ = (front: boolean) => (front ? FRONT_BOLT_Z : REAR_BOLT_Z);

/** What is on the side of a plane where its normal goes, to cut a facet */
export function beyond([px, py, pz]: Triple, normal: Triple): Solid {
  const length = Math.hypot(...normal);
  const [nx, ny, nz] = normal.map((n) => n / length);
  return (x, y, z) => (px - x) * nx + (py - y) * ny + (pz - z) * nz;
}

/** The same solid, only computed near a box around it: from further, a guess */
export function near(
  [x0, y0, z0]: Triple,
  [x1, y1, z1]: Triple,
  solid: Solid,
): Solid {
  return (x, y, z) => {
    const dx = x < x0 ? x0 - x : x > x1 ? x - x1 : 0;
    const dy = y < y0 ? y0 - y : y > y1 ? y - y1 : 0;
    const dz = z < z0 ? z0 - z : z > z1 ? z - z1 : 0;
    const square = dx * dx + dy * dy + dz * dz;
    return square > 25 ? Math.sqrt(square) : solid(x, y, z);
  };
}

/** Upright foot, long across the bike: x, from z0 to z1, and its two ends */
export function foot(
  x: number,
  [z0, z1]: [number, number],
  radius: number,
  [y0, y1]: [number, number],
  r = 0.8,
): Solid {
  const [middle, half] = [(y0 + y1) / 2, (y1 - y0) / 2];
  return (px, py, pz) => {
    const dz = pz < z0 ? z0 - pz : pz > z1 ? pz - z1 : 0;
    const side = Math.sqrt((px - x) ** 2 + dz * dz) - radius + r;
    return corner(side, Math.abs(py - middle) - half + r) - r;
  };
}

/** Room of the rotor: gap: on each side of its middle */
export const rotorSlot = (gap: number): Solid => {
  const radius = ROTOR_RADIUS + 2.2;
  return (x, y, z) => {
    const r = Math.sqrt((x - AXLE.x) ** 2 + (y - AXLE.y) ** 2);
    const side = Math.abs(z);
    // Wider around the rivets, which are thicker than the ring
    return Math.min(
      Math.max(r - radius, side - gap),
      Math.max(r - 56.5, side - 4.2),
    );
  };
};

/** Friction material on both sides of the rotor */
export function addLinings(caliper: Part, m: Materials): void {
  for (const side of [1, -1]) {
    const lining = new RoundedBoxGeometry(24, 18, 1.9, 1, 0.4);
    lining.translate(1, PISTON_HEIGHT + 1, side * 2);
    caliper.solid(lining, m.pad);
  }
}

/** Plate of the fork and its screws; those of the stay: see throughBolts */
export function addFixing(caliper: Part, m: Materials, front: boolean): void {
  const z = boltZ(front);
  if (front) {
    // Plate screwed on the fork, for a 160 mm rotor
    const plate = melt(
      2,
      box([5, 2, z], [44, 2.8, 7], 1.2),
      ...PLATE_BOLTS.map((x) => box([x, 2.4, z], [6.5, 3.2, 7], 1.2)),
    );
    caliper.solid(sculpt(plate, [-42, -2, z - 10, 52, 8, z + 10]), m.black);
    for (const x of PLATE_BOLTS) {
      caliper.solid(rod(v3(x, 5, z), v3(x, 6.2, z), 5.2), m.black);
      addSocketHead(
        caliper,
        v3(x, 6.2, z),
        v3(0, 1, 0),
        [4.2, 3.2],
        [m.steel, m.pit],
      );
    }
  }
}

/**
 * Screws of the rear caliper: they go through the stay from below, so their
 * heads are at the depth of the stay there. stay: distance to it, from the
 * mount of the caliper.
 */
export function throughBolts(m: Materials, stay: Solid): Part {
  const part = new Part();
  const z = REAR_BOLT_Z;
  for (const x of BOLTS) {
    /** Underside of the stay, from below */
    let y = -46;
    while (y < -8 && stay(x, y, z) > 0) y += 0.05;
    part.solid(rod(v3(x, y + 3, z), v3(x, y - 1, z), 5), m.black);
    addSocketHead(
      part,
      v3(x, y - 1, z),
      v3(0, -1, 0),
      [4.2, 3.2],
      [m.steel, m.pit],
    );
  }
  return part;
}
