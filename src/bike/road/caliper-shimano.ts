import * as THREE from "three";
import { decal } from "../decals.ts";
import type { Materials } from "../materials.ts";
import {
  type Solid,
  barrel,
  carve,
  melt,
  pill,
  polygonField,
  sculpt,
  slab,
} from "../sculpt.ts";
import {
  Part,
  addSocketHead,
  capsule,
  disc,
  plate,
  rod,
  turned,
  v3,
} from "../shapes.ts";
import {
  BOLTS,
  type CaliperShape,
  PISTON_HEIGHT,
  PLATE,
  type Triple,
  addFixing,
  addLinings,
  beside,
  beyond,
  boltZ,
  foot,
  near,
  rotorSlot,
} from "./caliper-parts.ts";

/*
 * Caliper of Shimano: two halves bolted together, and pads with finned
 * radiators which sit in the body. Traced on photos of the one of the 105.
 */

type Outline = [number, number][];

/** Pin of the pads: a bolt between both walls of the body */
const PIN: [number, number] = [15.6, 32];
/** Bleed screw, over the piston */
const BLEED: [number, number] = [-2.6, 43];

/** Both halves, seen from the side; the radiators are cut in it */
const BODY: Outline = [
  [-13, 10],
  [-13.8, 18],
  [-13.2, 28],
  [-10.4, 42],
  [-9.8, 48.6],
  [-7.8, 52.8],
  [-4.4, 54.2],
  [2.6, 53.2],
  [8.2, 50.2],
  [10.6, 46],
  [12, 42],
  [18.5, 32],
  [24, 21.5],
  [32, 18],
  [34.4, 14.5],
  [33.6, 7.6],
  [29, 6.2],
  [14, 6.2],
  [3, 7.4],
  [-8, 9.6],
];

/** Raised part of the outer half, up to a sharp ridge along the radiator */
const CHEEK: Outline = [
  [-12, 11],
  [-13, 26],
  [-9.4, 41],
  [-2, 47],
  [4.4, 39],
  [18.6, 16.6],
  [19.6, 12],
  [18, 6.6],
  [3, 7.6],
];

/** Fins on the pads, on both sides of the pin */
const RADIATOR: Outline = [
  [33.4, 20.8],
  [27, 36],
  [18.2, 49.2],
  [13.4, 50.4],
  [9.4, 45],
  [13.2, 37],
  [17.4, 36.6],
  [20.2, 34],
  [20.4, 30.4],
  [18.4, 27.8],
  [21.6, 21.2],
];

/** Between the walls of the body, around the pads */
const POCKET: Outline = [
  [-10.5, 14],
  [-10.5, 33],
  [-2, 42],
  [3.4, 45.6],
  [14, 52],
  [36, 22],
  [22, 20],
  [12, 14],
];

const HOSE: { end: Triple; dir: Triple } = {
  end: [42.6, 4, 6],
  dir: [0.89, -0.45, -0.05],
};
/** Along the axis of the hose, from its end */
const onHose = (d: number): Triple =>
  HOSE.end.map((c, i) => c + d * HOSE.dir[i]) as Triple;

const shape = (points: Outline) =>
  new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));

/** Parts of the outer half: piston, bleed screw, pin and feet */
function outerHalf(walls: Solid, front: boolean): Solid {
  const z = boltZ(front);
  const floor = front ? PLATE : 0;
  // The seat stay is beside the rear one
  const top = front ? -16 : -12.2;
  return carve(
    0.6,
    melt(
      3,
      melt(
        1.2,
        // The end is narrower outside
        carve(0.5, walls, beyond([25.5, 0, -11.4], [0.6, 0, -0.8])),
        near(
          [-13, 6, -16.6],
          [20, 41, -8],
          carve(
            0.4,
            slab(polygonField(CHEEK, 0.4), -16.6, -8, 0.5),
            // Slanted beside the seat stay
            beyond([2, 23, -16.6], front ? [0, 0, -1] : [-0.16, 0.08, -1]),
            // Room of the bleed screw
            barrel([...BLEED, -20], [...BLEED, top], 6.2, 0.4),
          ),
        ),
        barrel([0, PISTON_HEIGHT, -17], [0, PISTON_HEIGHT, -7], 13.7, 0.8),
        barrel([...BLEED, top], [...BLEED, -7], 6.2, 0.8),
        barrel([...PIN, -11.6], [...PIN, -5], 4.4, 0.6),
      ),
      foot(BOLTS[0], [z, -8], 4.7, [floor, front ? 15.5 : 14], 1.4),
      foot(BOLTS[1], [z, -8], 5.2, [floor, front ? 12 : 9], 1.4),
    ),
    pill([-20.4, floor + 6, z - 0.5], [-20.4, floor + 9, z - 0.5], 1.4),
  );
}

/** Parts of the half beside the wheel: piston, pin, bolt and hose */
const innerHalf = (walls: Solid): Solid =>
  melt(
    1.8,
    walls,
    barrel([0, PISTON_HEIGHT, 7], [0, PISTON_HEIGHT, 15.4], 13.4, 1),
    barrel([...PIN, 5], [...PIN, 11.4], 3.6, 0.6),
    barrel([19.5, 12.6, 7], [19.5, 12.6, 14.6], 5.4, 1),
    barrel([26, 12.4, 6.9], onHose(-5), 5, 0.6),
  );

/** Both halves meet in the plane of the rotor: their edges make a groove */
function addBody(caliper: Part, m: Materials, front: boolean) {
  const [bottom, height] = [front ? 3 : -2, 57];
  for (const side of [-1, 1]) {
    const walls = carve(
      0.5,
      slab(polygonField(BODY, 0.6), -11.4, 11.4, 1.2),
      // Lower beyond a sharp ridge, along the radiator
      beyond([9.4, 33.6, side * 11.4], [0.21, 0.1, side]),
    );
    const half = carve(
      0.6,
      side < 0 ? outerHalf(walls, front) : innerHalf(walls),
      rotorSlot(2.2),
      near(
        [-11, 14, -5],
        [36, 52, 5],
        slab(polygonField(POCKET, 0.5), -4.8, 4.8, 0.5),
      ),
      // The radiators sit in the walls
      near(
        [8, 20, -10],
        [35, 52, 10],
        slab(polygonField(RADIATOR, 0.2), -9.9, 9.9, 0.4),
      ),
    );
    const [z0, z1] = side < 0 ? [-25, 2] : [-2, 18];
    caliper.solid(
      sculpt(
        carve(0.9, half, beyond([0, 0, side * 0.06], [0, 0, -side])),
        [-24, bottom, z0, 44, height, z1],
        0.85,
      ),
      m.anodized,
    );
  }
}

/** Pads with their radiators: cast ribs, each with a round stud at one end */
function addRadiators(caliper: Part, m: Materials) {
  const inside = polygonField(RADIATOR);
  const [c, s] = [0.27, 0.963];
  for (const side of [1, -1]) {
    const fins = new Part();
    fins.solid(
      plate(shape(RADIATOR), ...beside(side, 2.5, 4.4), 0.3, 4),
      m.black,
    );
    for (let i = 0; i < 7; i++) {
      // Along the rib, where it is on the plate
      const x0 = 12.2 + 3.35 * i;
      const at = (t: number): [number, number] => [x0 + c * t, 35 + s * t];
      const runs: [number, number][] = [];
      let start = NaN;
      for (let t = -22; t <= 22; t += 0.25) {
        const on = inside(...at(t)) > 1;
        if (on && Number.isNaN(start)) start = t;
        if (!on && !Number.isNaN(start)) {
          runs.push([start, t]);
          start = NaN;
        }
      }
      for (const [t0, t1] of runs) {
        // The stud is alone, before the rib or after it
        const up = i % 2 === 0;
        const stud = at(up ? t1 : t0);
        fins.solid(
          disc(1.75, ...beside(side, 4, 9.6), {
            segments: 16,
            chamfer: 0.4,
          }).translate(stud[0], stud[1], 0),
          m.black,
        );
        const [from, to] = up ? [t0, t1 - 4] : [t0 + 4, t1];
        if (to - from < 1) continue;
        const [a, b] = [at(from), at(to)];
        fins.solid(
          plate(
            capsule({ x: a[0], y: a[1] }, { x: b[0], y: b[1] }, 1.25),
            ...beside(side, 4, 9.2),
            0.45,
            6,
          ),
          m.black,
        );
      }
    }
    caliper.add(fins);
    // Steel back of the pad, up to the radiator
    const back = plate(
      shape([
        [-10, 15.5],
        [-10, 32],
        [2, 41],
        [8.6, 41],
        [19, 23],
        [12, 15.5],
      ]),
      ...beside(side, 2.95, 4.4),
      0.2,
    );
    caliper.solid(back, m.steel);
  }
}

function build(m: Materials, front: boolean): Part {
  const caliper = new Part();
  addBody(caliper, m, front);

  // Covers of the pistons
  caliper.solid(
    disc(12.2, -17.5, -16.6, { chamfer: 0.4 }).translate(0, PISTON_HEIGHT, 0),
    m.black,
  );
  caliper.solid(
    disc(11, 15, 15.8, { chamfer: 0.4 }).translate(0, PISTON_HEIGHT, 0),
    m.black,
  );
  // Upright on the fork as on the stay, seen from the left
  caliper.add(
    decal(
      "BIKE3D",
      (x, y) =>
        front
          ? v3(y - 1.8, PISTON_HEIGHT + x, -17.65)
          : v3(-x, PISTON_HEIGHT + y - 1.8, -17.65),
      { height: 4.6, color: "#a9acb0", font: "italic 800 $px sans-serif" },
    ),
  );

  // Rubber plug of the bleed screw, with its rings
  const z = front ? -16 : -12.2;
  caliper.solid(
    turned([
      [0, z - 0.7],
      [2.4, z - 0.7],
      [2.6, z - 0.4],
      [3.3, z - 0.4],
      [3.5, z - 0.8],
      [4.5, z - 0.8],
      [4.9, z - 0.4],
      [4.9, z + 0.6],
      [0, z + 0.6],
    ]).translate(BLEED[0], BLEED[1], 0),
    m.rubber,
  );

  // Pin of the pads, and its clip on the side of the wheel
  caliper.solid(rod(v3(...PIN, -11.5), v3(...PIN, 12.2), 1.7), m.steel);
  addSocketHead(
    caliper,
    v3(...PIN, -11.4),
    v3(0, 0, -1),
    [3, 2.2],
    [m.black, m.pit],
  );
  // Bolt of both halves
  addSocketHead(
    caliper,
    v3(19.5, 12.6, 14.6),
    v3(0, 0, 1),
    [3.6, 0.9],
    [m.black, m.pit],
  );

  addLinings(caliper, m);
  addRadiators(caliper, m);
  addFixing(caliper, m, front);

  // Nut of the hose
  const nut = new THREE.CylinderGeometry(4.5, 4.5, 4.4, 6).toNonIndexed();
  nut.computeVertexNormals();
  nut.applyQuaternion(
    new THREE.Quaternion().setFromUnitVectors(
      v3(0, 1, 0),
      v3(...HOSE.dir).normalize(),
    ),
  );
  caliper.solid(nut.translate(...onHose(-2.4)), m.black);
  caliper.solid(rod(v3(...onHose(-1)), v3(...onHose(1.4)), 3.2), m.rubber);
  return caliper;
}

export const SHIMANO: CaliperShape = {
  build,
  hose: {
    rear: [onHose(-1), onHose(6), [64, -3, 4.4], [84, -7.4, 1], [98, -11, -1]],
    front: [onHose(-1), onHose(6), [62, -2.4, 2], [84, -5, -6]],
  },
};
