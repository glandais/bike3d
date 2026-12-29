import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { decal } from "../decals.ts";
import type { Materials } from "../materials.ts";
import {
  barrel,
  box,
  carve,
  melt,
  pill,
  polygonField,
  sculpt,
  slab,
} from "../sculpt.ts";
import { Part, addSocketHead, disc, rod, turned, v3 } from "../shapes.ts";
import {
  AXLE,
  type CaliperShape,
  PLATE,
  addFixing,
  boltZ as boltsAt,
} from "./caliper-parts.ts";
import { ROTOR_RADIUS } from "./rotors.ts";

/** Two piston caliper, for the groupsets without one of their own */
function build(m: Materials, front: boolean): Part {
  const caliper = new Part();
  const boltZ = boltsAt(front);
  const foot = front ? PLATE : 0;

  const half = (points: [number, number][], z0: number, z1: number) =>
    slab(polygonField(points, 1.5), z0, z1, 2.5);
  const top: [number, number][] = [
    [-13, 28],
    [-10, 43],
    [-4, 50],
    [6, 50],
    [11, 42],
    [19, 31],
    [27, 22],
    [30, 14],
  ];
  const outer = half(
    [...top, [28, foot + 4], [20, foot + 4], [4, 8], [-9, 9], [-14, 14]],
    -14.5,
    -5,
  );
  const inner = half([...top, [27, 9], [4, 9], [-9, 10]], 5, 13);
  const feet = [
    box([-15, foot + 5.5, boltZ + 1], [6, 5.5, 5.6], 1.8),
    box([19, foot + 4.5, boltZ + 2], [6, 4.5, 6], 1.8),
  ];
  const body = carve(
    1,
    melt(
      5,
      outer,
      inner,
      barrel([0, 23, -17], [0, 23, -6], 14.5, 2),
      barrel([0, 23, 6], [0, 23, 14.5], 14, 2),
      // Both halves are joined outside of the rotor
      pill([3, 51, -9], [3, 51, 9], 8.4),
      pill([27, 15, -9], [27, 15, 9], 6.6),
      ...feet,
      // Bore of the bleed screw, unless the seat stay is there, then end of
      // the hose
      ...(front ? [barrel([-5, 42, -18], [-5, 42, -8], 6.4, 1)] : []),
      barrel([16, 4.6, -3], [38, 4.6, -3], 5.2, 0.8),
    ),
    barrel(
      [AXLE.x, AXLE.y, -4.4],
      [AXLE.x, AXLE.y, 4.4],
      ROTOR_RADIUS + 3,
      0.5,
    ),
    // Slot of the pads, and lightening of the outer half
    box([23, 38, 0], [16, 16, 4.4], 0.5),
    barrel([12, 39, -30], [12, 39, -11.5], 5.5, 0.5),
    pill([-19.8, foot + 5, boltZ - 2], [-19.8, foot + 8, boltZ - 2], 1.5),
  );
  caliper.solid(sculpt(body, [-27, -3, -26, 42, 64, 18], 0.9), m.anodized);

  // Covers of the pistons
  caliper.solid(
    disc(12.4, -17.5, -16.6, { chamfer: 0.4 }).translate(0, 23, 0),
    m.black,
  );
  // Upright on the fork as on the stay, seen from the left
  caliper.add(
    decal(
      "BIKE3D",
      (x, y) =>
        front ? v3(y - 1.8, 23 + x, -17.65) : v3(-x, 23 + y - 1.8, -17.65),
      { height: 4.6, color: "#a9acb0", font: "italic 800 $px sans-serif" },
    ),
  );
  caliper.solid(
    disc(10, 14, 15, { chamfer: 0.4 }).translate(0, 23, 0),
    m.black,
  );
  if (front) {
    caliper.solid(
      turned([
        [0, -19.5],
        [2.8, -19.5],
        [3.2, -18.9],
        [4.6, -18.9],
        [5.2, -18.2],
        [5.2, -17],
        [0, -17],
      ]).translate(-5, 42, 0),
      m.black,
    );
  }
  // Pin of the pads
  addSocketHead(
    caliper,
    v3(12, 39, -11.4),
    v3(0, 0, -1),
    [3.4, 2],
    [m.black, m.black],
  );

  // Pads against the rotor, with their finned radiators outside of the caliper
  const outwards = Math.atan2(28, 18) - Math.PI / 2;
  for (const side of [1, -1]) {
    const lining = new RoundedBoxGeometry(24, 18, 1.9, 1, 0.4);
    lining.translate(1, 24, side * 2);
    caliper.solid(lining, m.pad);
    const plate = new RoundedBoxGeometry(27, 30, 1.6, 1, 0.4);
    plate.rotateZ(outwards / 2);
    plate.translate(8, 28, side * 3.7);
    caliper.solid(plate, m.steel);
    const fins = new Part();
    fins.solid(new RoundedBoxGeometry(14, 33, 2.2, 1, 0.5), m.black);
    // Cast: thick oblique ribs, with a round stud at one end then at the other
    const slant = 0.6;
    for (let i = 0; i < 6; i++) {
      const y = -14 + 5.6 * i;
      const rib = new RoundedBoxGeometry(16, 3.3, 5.6, 3, 1.2);
      rib.rotateZ(slant);
      rib.translate(0.4, y, side * 3.4);
      fins.solid(rib, m.black);
      const d = i % 2 ? 5.6 : -5.2;
      const [px, py] = [0.4 + d * Math.cos(slant), y + d * Math.sin(slant)];
      const stud = disc(1.75, 0.6, 7, { segments: 20, chamfer: 0.6 });
      if (side < 0) stud.rotateY(Math.PI);
      fins.solid(stud.translate(px, py, 0), m.black);
    }
    fins.position.set(27, 37.5, side * 4.4);
    fins.rotation.z = Math.atan2(18, 28);
    caliper.add(fins);
  }

  addFixing(caliper, m, front);
  // Collar of the hose
  caliper.solid(rod(v3(38, 4.6, -3), v3(43, 4.6, -3), 4), m.black);
  caliper.solid(rod(v3(43, 4.6, -3), v3(48, 4.6, -3), 3.2), m.rubber);
  return caliper;
}

export const USUAL: CaliperShape = {
  build,
  hose: {
    rear: [
      [46, 4.6, -3],
      [62, 5.4, -4],
      [82, 0, -4.5],
      [98, -11, -1],
    ],
    front: [
      [46, 4.6, -3],
      [66, 4.4, -5],
      [86, -2, -9],
    ],
  },
};
