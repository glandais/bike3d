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
  curveThrough,
  ellipse,
  plate,
  rod,
  sweep,
  turned,
  v3,
} from "../shapes.ts";
import {
  BOLTS,
  type CaliperShape,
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
 * Caliper of SRAM: a single faceted block, open above the pads, which are held
 * by a pin, without radiators. Traced on photos of the one of the Force AXS.
 */

type Outline = [number, number][];

/** Pin of the pads: in two ears, beside the opening */
const PIN: [number, number] = [16.6, 32];

/** Full width, in front of the ridge which goes down from the top */
const SHELL: Outline = [
  [-12.6, 12.5],
  [-14, 18.5],
  [-13.4, 27],
  [-9.8, 45],
  [-8.6, 53.4],
  [-3.2, 54.6],
  [-0.6, 41],
  [3.8, 35],
  [14.5, 27.6],
  [24.6, 20.6],
  [30.4, 15.6],
  [31.6, 6.2],
  [13, 6.2],
  [3, 7.6],
  [-7, 10],
];

/** Narrower, behind the ridge: the top, then the ears */
const NECK: Outline = [
  [-6, 54.8],
  [7.4, 54.8],
  [8.8, 53.6],
  [10.8, 45.6],
  [11.4, 38.6],
  [13.2, 36.6],
  [18.4, 34.8],
  [20.4, 31.8],
  [25.6, 20],
  [12, 16],
  [-6, 30],
];

/** Opening above the pads, down to the pistons */
const POCKET: Outline = [
  [-10, 15],
  [-10.5, 33],
  [-1, 42],
  [7, 45.4],
  [14, 47],
  [32, 21.5],
  [23.4, 19.4],
  [12, 14],
];

const HOSE: { end: Triple; dir: Triple } = {
  end: [48.4, -1.4, 6.6],
  dir: [0.925, -0.38, -0.03],
};
const onHose = (d: number): Triple =>
  HOSE.end.map((c, i) => c + d * HOSE.dir[i]) as Triple;

function bodyOf(front: boolean): Solid {
  const z = boltZ(front);
  const floor = front ? PLATE : 0;
  const shell = carve(
    0.7,
    slab(polygonField(SHELL, 0.5), -17.4, 16, 1),
    // Facets: narrower to the top, and beside the seat stay
    beyond([0, 25, -17.4], [0, 0.27, -1]),
    beyond([-12, 30, -13], [-0.62, 0.16, -1]),
    beyond([0, 33, 16], [0, 0.2, 1]),
    beyond([-12, 30, 14], [-0.5, 0, 1]),
    // Then to the bottom
    beyond([0, 12, -17.4], [0.12, -0.55, -1]),
    beyond([0, 11, 16], [0, -0.55, 1]),
    // Rounded at the end of the hose
    (x, _, pz) => 24 - Math.hypot(Math.max(x - 8, 0), pz + 0.4),
  );
  return carve(
    0.7,
    melt(
      4,
      melt(
        2,
        shell,
        near(
          [-6, 16, -10.8],
          [26, 55, 10.4],
          carve(
            0.4,
            slab(polygonField(NECK, 0.5), -10.8, 10.4, 1),
            // Fold down from the top
            beyond([4.6, 45, -10.8], [0.12, 0, -1]),
          ),
        ),
        // Threads of the screws
        barrel([-5, 55, -4.6], [-5, 55, 15], 4.7, 1),
        barrel([1, 42, 9], [1, 42, 15.4], 5, 0.8),
        barrel([22, 12.4, 9], [22, 12.4, 16], 5, 0.8),
        barrel([16, 11.9, 7.7], onHose(-15.5), 5.6, 0.6),
      ),
      foot(BOLTS[0], [z, -10], 4.4, [floor, floor + 9], 1),
      // From the block to this foot
      pill([-14.6, floor + 8.4, z + 1], [-7, 17, -12], 3.8, 4.6),
      foot(BOLTS[1], [z, -9], 4.4, [floor, front ? 15 : 10.5], 3),
    ),
    rotorSlot(2.2),
    near(
      [-11, 14, -7],
      [32, 47, 7],
      slab(polygonField(POCKET, 1), -6.8, 6.8, 1),
    ),
  );
}

/** Backs of the pads, with an ear around the pin, and the spring between */
function addPads(caliper: Part, m: Materials) {
  const back = new THREE.Shape(
    [
      [-9.5, 15],
      [-9.5, 32],
      [2, 40.5],
      [9.5, 40.5],
      [13.4, 35.4],
      [17.8, 35],
      [20, 31.6],
      [19, 28.6],
      [23, 21],
      [12, 15],
    ].map(([x, y]) => new THREE.Vector2(x, y)),
  );
  for (const side of [1, -1]) {
    caliper.solid(plate(back, ...beside(side, 2.95, 4.7), 0.25), m.steel);
  }
  // Leaf spring, folded over the pin
  const leaf = (side: number) =>
    sweep(
      curveThrough([
        v3(20.4, 25, side * 2.5),
        v3(18.6, 30, side * 2.3),
        v3(16.4, 34, side * 1.6),
        v3(12, 37, side * 2.4),
      ]),
      {
        side: v3(0, 0, 1),
        section: ellipse(0.3, 1.5),
        segments: 14,
        radial: 12,
      },
    );
  for (const side of [1, -1]) caliper.solid(leaf(side), m.steel);
}

/** Rubber sleeve of the hose: rings, then a cone */
function addSleeve(caliper: Part, m: Materials) {
  const rings = [0, 1, 2, 3].flatMap((i): [number, number][] => [
    [5.2, 2.4 * i],
    [5.9, 2.4 * i + 0.6],
    [5.9, 2.4 * i + 1.3],
    [5.2, 2.4 * i + 1.9],
  ]);
  const sleeve = turned(
    [[0, 0], ...rings, [5, 9.8], [3.4, 15.4], [2.6, 15.8], [0, 15.8]],
    { segments: 36 },
  );
  sleeve.applyQuaternion(
    new THREE.Quaternion().setFromUnitVectors(
      v3(0, 0, 1),
      v3(...HOSE.dir).normalize(),
    ),
  );
  caliper.solid(sleeve.translate(...onHose(-15.2)), m.rubber);
}

function build(m: Materials, front: boolean): Part {
  const caliper = new Part();
  caliper.solid(
    sculpt(bodyOf(front), [-24, front ? 3 : -4, -25, 40, 62, 18], 0.8),
    m.anodized,
  );
  // Upright on the fork as on the stay, seen from the left
  caliper.add(
    decal(
      "BIKE3D",
      (x, y) =>
        front ? v3(y - 1.5, 22 + x, -17.6) : v3(2 - x, 19.5 + y, -17.6),
      { height: 4.2, color: "#c6cacd", font: "italic 800 $px sans-serif" },
    ),
  );

  // Screws of the body, on the side of the wheel
  for (const [x, y, z, radius] of [
    [1, 42, 15.4, 4.2],
    [22, 12.4, 16.5, 4.2],
    [-5, 55, 15, 3.6],
  ]) {
    addSocketHead(
      caliper,
      v3(x, y, z),
      v3(0, 0, 1),
      [radius, 1.3],
      [m.black, m.pit],
    );
  }
  // Pin of the pads
  caliper.solid(rod(v3(...PIN, -11), v3(...PIN, 12), 1.5), m.steel);
  addSocketHead(
    caliper,
    v3(...PIN, -10.6),
    v3(0, 0, -1),
    [2.7, 2.6],
    [m.black, m.pit],
  );

  addLinings(caliper, m);
  addPads(caliper, m);
  addFixing(caliper, m, front);
  addSleeve(caliper, m);
  return caliper;
}

export const SRAM: CaliperShape = {
  build,
  hose: {
    rear: [onHose(-1), onHose(6), [66, -6.4, 4], [84, -9, 1], [98, -11, -1]],
    front: [onHose(-1), onHose(6), [66, -5.4, 2], [86, -6.6, -6]],
  },
};
