import * as THREE from "three";
import { TRACK_CHAIN_LINE, pitchRadius } from "../../sim/chain.ts";
import { arcDecal } from "../decals.ts";
import type { Materials } from "../materials.ts";
import type { Pedal } from "../road/pedal-parts.ts";
import { addSocketHead, v3 } from "../shapes.ts";
import { teethShape } from "../teeth.ts";
import {
  addMesh,
  aligned,
  arcSlot,
  circle,
  curve,
  lathe,
  line,
  mergeMeshes,
  plate,
  rounded,
  roundPath,
  stamped,
  sweep,
} from "../tubes.ts";

type Corner = [number, number, number];

/** Half thickness of the chainring and of the sprocket: a 1/8" chain */
export const HALF = 1.55;
/** Inner face of the crank arms at the axle, thickness, then their slope */
const CRANK_Z = 48.5;
const CRANK_THICKNESS = 12;
const CRANK_OUT = 8.5;

/** Largest usual bolt circle fitting in the chainring */
export function boltCircle(teeth: number): number {
  if (teeth >= 42) return 144;
  if (teeth >= 38) return 130;
  if (teeth >= 34) return 110;
  return 94;
}

export function createTrackSprocket(
  materials: Materials,
  teeth: number,
): THREE.Group {
  const { steel, chrome, brushed, cogSteel } = materials;
  const group = new THREE.Group();
  const radius = pitchRadius(teeth);
  const outside = TRACK_CHAIN_LINE + HALF;
  const shape = teethShape(teeth);
  const bore = Math.min(17, radius - 9);
  shape.holes.push(circle(0, 0, bore));
  addMesh(group, plate(shape, TRACK_CHAIN_LINE - HALF, outside, 0.6), cogSteel);
  // Shoulder and thread of the hub, then the lockring with its notches
  addMesh(
    group,
    lathe([
      [bore + 1.8, 36],
      [bore + 1.8, TRACK_CHAIN_LINE - HALF],
    ]),
    steel,
  );
  addMesh(
    group,
    lathe([
      [bore, 34],
      [bore, outside + 3.6],
      [bore - 0.6, outside + 4],
      [bore - 2.4, outside + 4],
      [bore - 2.4, 34],
    ]),
    brushed,
  );
  const notches = 6;
  const ring: Corner[] = [];
  for (let i = 0; i < notches; i++) {
    for (let k = 0; k <= 6; k++) {
      const a = ((i + 0.1 + (0.8 * k) / 6) * 2 * Math.PI) / notches;
      ring.push([(bore + 3) * Math.cos(a), (bore + 3) * Math.sin(a), 0.2]);
    }
    for (const k of [0.92, 1.08]) {
      const a = ((i + k) * 2 * Math.PI) / notches;
      ring.push([(bore + 1.4) * Math.cos(a), (bore + 1.4) * Math.sin(a), 0.4]);
    }
  }
  const lockring = rounded(ring);
  lockring.holes.push(circle(0, 0, bore - 0.5));
  addMesh(group, plate(lockring, outside, outside + 3, 0.5, 2), chrome);
  if (radius > 27) {
    const text = { height: 4.4, color: "#111" };
    group.add(
      arcDecal(teeth + "T", Math.PI / 2, radius - 7.2, 1, () => outside, text),
    );
  }
  return mergeMeshes(group);
}

/** Plate with grooves milled in its front face */
function milled(
  outline: () => THREE.Shape,
  grooves: THREE.Path[],
  [z0, z1]: [number, number],
  depth: number,
  bevel: number,
): THREE.BufferGeometry[] {
  const front = outline();
  front.holes.push(...grooves);
  const floors = grooves.map((groove) => {
    // The floor is a bit wider than the groove
    const floor = new THREE.Shape(groove.getPoints(6));
    return plate(floor, z0 + bevel, z1 - depth, 0.01, 6);
  });
  return [plate(front, z0, z1, bevel, 7), ...floors];
}

/** Along the x axis; leans outwards to clear the chain and the stays */
function addCrankArm(
  group: THREE.Object3D,
  length: number,
  { silver, black, chrome }: Materials,
): void {
  const outline = () => {
    const shape = new THREE.Shape();
    // Eye of the axle, waist of the arm, eye of the pedal
    shape.absarc(0, 0, 17.5, 0.9, 2 * Math.PI - 0.9, false);
    shape.bezierCurveTo(20, -12.4, 32, -12.4, 44, -12.2);
    shape.lineTo(length - 38, -10.4);
    shape.bezierCurveTo(
      length - 22,
      -10.2,
      length - 16,
      -11,
      length - 9,
      -11.2,
    );
    shape.absarc(length, 0, 14.2, -2.25, 2.25, false);
    shape.bezierCurveTo(length - 16, 11, length - 22, 10.2, length - 38, 10.4);
    shape.lineTo(44, 12.2);
    shape.bezierCurveTo(32, 12.4, 20, 12.4, 17.5 * Math.cos(0.9), 13.7);
    return shape;
  };
  const groove = rounded([
    [30, 4.6, 4.4],
    [length - 24, 3.6, 3.4],
    [length - 24, -3.6, 3.4],
    [30, -4.6, 4.4],
  ]);
  const top = CRANK_Z + CRANK_THICKNESS;
  const parts = milled(
    outline,
    [groove, roundPath(10.8, 36), roundPath(7.6, 28, length)],
    [CRANK_Z, top],
    1.6,
    1.7,
  );
  for (const geometry of parts) {
    const position = geometry.getAttribute("position");
    for (let i = 0; i < position.count; i++) {
      const out = (CRANK_OUT * position.getX(i)) / length;
      position.setZ(i, position.getZ(i) + out);
    }
    addMesh(group, geometry, silver);
  }
  // Boss around the square of the axle, behind the arm
  addMesh(
    group,
    lathe(
      [
        [0, 44],
        [14.5, 44],
        [15.5, 45],
        [16.4, CRANK_Z + 1],
      ],
      40,
    ),
    silver,
  );
  // Bolt of the axle, in the thread of the extractor
  addMesh(
    group,
    lathe(
      [
        [10.8, top - 1.5],
        [9.8, top - 1.4],
        [9.2, top - 1.59],
        [0, top - 1.59],
      ],
      32,
    ),
    black,
  );
  const seat = v3(0, 0, top - 1.6);
  addSocketHead(group, seat, v3(0, 0, 1), [8.4, 1.8], [chrome, black]);
  // End of the axle of the pedal
  addMesh(
    group,
    lathe([
      [7.6, top + CRANK_OUT - 1.55],
      [6.6, top + CRANK_OUT - 1.5],
      [6.2, top + CRANK_OUT - 1.55],
      [0, top + CRANK_OUT - 1.55],
    ]).translate(length, 0, 0),
    chrome,
  );
}

/** Five arms, the crank is between two of them */
function addSpider(
  group: THREE.Object3D,
  bolts: number,
  end: number,
  { silver }: Materials,
): void {
  const step = (2 * Math.PI) / 5;
  const turned = (a: number, x: number, y: number, r: number): Corner => [
    x * Math.cos(a) - y * Math.sin(a),
    x * Math.sin(a) + y * Math.cos(a),
    r,
  ];
  const arms = Array.from({ length: 5 }, (_, i) => (i + 0.5) * step);
  const outline = () =>
    rounded(
      arms.flatMap((a) => [
        turned(a, end, -6.8, 6.4),
        turned(a, end, 6.8, 6.4),
        turned(a, bolts - 10, 6.9, 12),
        turned(a + step / 2, 20, 0, 15),
        turned(a + step, bolts - 10, -6.9, 12),
      ]),
    );
  const grooves = arms.map((a) =>
    rounded([
      turned(a, 25, -3.4, 3),
      turned(a, bolts - 10, -2.2, 2),
      turned(a, bolts - 10, 2.2, 2),
      turned(a, 25, 3.4, 3),
    ]),
  );
  const z0 = TRACK_CHAIN_LINE + HALF;
  for (const geometry of milled(outline, grooves, [z0, z0 + 5], 1.2, 1)) {
    addMesh(group, geometry, silver);
  }
}

/** Chainring, spider, crank arms and axle, turning around the origin */
export function createTrackCrankset(
  materials: Materials,
  teeth: number,
  crankLength: number,
): THREE.Group {
  const { silver, chrome, steel } = materials;
  const group = new THREE.Group();
  const radius = pitchRadius(teeth);
  const bolts = boltCircle(teeth) / 2;
  const step = (2 * Math.PI) / 5;
  const outside = TRACK_CHAIN_LINE + HALF;
  const shape = teethShape(teeth);
  // Long slots between the bolts, when there is room for them
  const [slot0, slot1] = [bolts - 9, Math.min(bolts + 13, radius - 12.5)];
  const slotted = slot1 - slot0 > 7;
  shape.holes.push(roundPath(slotted ? bolts - 16 : bolts - 7, 80));
  for (let i = 0; i < 5 && slotted; i++) {
    const a = i * step;
    const corner = Math.min(6, (slot1 - slot0) / 2 - 0.2);
    shape.holes.push(arcSlot(slot0, slot1, a - 0.43, a + 0.43, corner));
  }
  addMesh(
    group,
    stamped(shape, TRACK_CHAIN_LINE - HALF, outside, {
      chamfer: 0.6,
      curveSegments: 6,
    }),
    silver,
  );
  // Within the chain
  const end = Math.min(bolts + 7, radius - 5.2);
  addSpider(group, bolts, end, materials);
  for (let i = 0; i < 5; i++) {
    const a = (i + 0.5) * step;
    addMesh(
      group,
      lathe(
        [
          [0, 38.4],
          [4.6, 38.4],
          [5, 38.9],
          [5, outside + 5.4],
          [0, outside + 5.4],
        ],
        20,
      ).translate(bolts * Math.cos(a), bolts * Math.sin(a), 0),
      chrome,
    );
    const seat = v3(bolts * Math.cos(a), bolts * Math.sin(a), outside + 5.4);
    addSocketHead(
      group,
      seat,
      v3(0, 0, 1),
      [5, 1.4],
      [chrome, materials.black],
    );
  }
  const text = { height: 5.6, color: "#222", font: "bold $px serif" };
  if (radius - 12.5 > bolts) {
    // Next to a bolt, on the band below the teeth
    const place = Math.max(bolts + 9.5, radius - 9.8);
    group.add(
      arcDecal(teeth + "T", 1.5 * step, place, 1, () => outside, text),
      arcDecal("BIKE3D", 3.5 * step, place, 1, () => outside, text),
    );
  }

  addMesh(group, sweep(line(v3(0, 0, -50), v3(0, 0, 50)), 8.5), steel);
  addCrankArm(group, crankLength, materials);
  const left = new THREE.Group();
  left.rotation.z = Math.PI;
  left.scale.z = -1;
  addCrankArm(left, crankLength, materials);
  group.add(mergeMeshes(left));
  return mergeMeshes(group);
}

/** Side of the cage: x is along the axle, y up */
function cagePlate(): THREE.Shape {
  const shape = rounded([
    [-37, -5, 3],
    [-37, 8, 2],
    [-33, 11.5, 2],
    [-27, 8, 6],
    [-16, 9, 6],
    [-12, 11.5, 3],
    [-8, 9, 6],
    [8, 9, 6],
    [12, 11.5, 3],
    [16, 9, 6],
    [27, 8, 6],
    [33, 11.5, 2],
    [37, 8, 2],
    [37, -5, 3],
    [28, -9, 5],
    [8, -9.5, 5],
    [0, -14, 4],
    [-8, -9.5, 5],
    [-28, -9, 5],
  ]);
  const hole = (x: number, half: number) =>
    rounded([
      [x - half, -4.5, 2.5],
      [x + half, -4.5, 2.5],
      [x + half, 4, 2.5],
      [x - half, 4, 2.5],
    ]);
  shape.holes.push(hole(-15, 11), hole(15, 11));
  return shape;
}

/** Outside of the end of a crank arm */
export const CRANK_FACE = CRANK_Z + CRANK_THICKNESS + CRANK_OUT;

/** Middle of the pedal along its axle */
export const PEDAL_Z = 119;

/** Track pedal with its toe clip, on the drive side, axle on the z axis */
export function createTrackPedal(materials: Materials): Pedal {
  const { steel, chrome, silver, leather } = materials;
  const pedal = new THREE.Group();
  // Axle with its flats for the spanner
  const axle = new THREE.Group();
  addMesh(axle, sweep(line(v3(0, 0, 60), v3(0, 0, 90)), 5.6), steel);
  addMesh(
    axle,
    lathe(
      [
        [0, 69.6],
        [8.6, 69.6],
        [9, 70.4],
        [9, 76],
        [7, 77.5],
        [0, 77.5],
      ],
      8,
    ),
    steel,
  );
  addMesh(
    pedal,
    lathe(
      [
        [0, 79],
        [12, 79],
        [13.4, 80.4],
        [13.4, 90],
        [11.6, 94],
        [9.6, 99],
        [9, 108],
        [9, 128],
        [9.8, 137],
        [12, 141],
        [12.6, 143],
        [12.6, 153],
        [0, 153],
      ],
      40,
    ),
    silver,
  );
  // Dust cap with its knurls
  addMesh(
    pedal,
    lathe(
      [
        [0, 153],
        [11.4, 153],
        [11.4, 157],
        [10, 160],
        [6, 162],
        [0, 162.6],
      ],
      40,
    ),
    silver,
  );
  const knurl = (_: number, a: number): [number, number] => {
    const r = Math.round((a * 28) / Math.PI) % 2 ? 12.4 : 11.6;
    return [r, r];
  };
  addMesh(
    pedal,
    sweep(line(v3(0, 0, 153), v3(0, 0, 157)), knurl, {
      sides: 56,
      ref: v3(1),
    }),
    silver,
  );

  for (const x of [-32, 32]) {
    const plateGeometry = plate(cagePlate(), -1.1, 1.1, 0.4, 5)
      .rotateY(Math.PI / 2)
      .translate(x, 0, PEDAL_Z);
    addMesh(pedal, plateGeometry, chrome);
    for (const z of [85, 148]) {
      // Arms from the body, held by two rivets
      addMesh(
        pedal,
        sweep(
          line(v3(0, 0, z), v3(x, 0, z + (z < PEDAL_Z ? 0.5 : 3)), 6),
          (t) => [5.4 - 1.4 * t, 6.4 - 0.8 * t],
          { roundness: 0.7 },
        ),
        silver,
      );
      for (const y of [-2.6, 3.4]) {
        const rivet = lathe(
          [
            [2.6, 0],
            [2.3, 0.8],
            [0, 1.3],
          ],
          12,
        );
        const out = v3(Math.sign(x));
        const place = v3(x, y, z).addScaledVector(out, 1.1);
        addMesh(pedal, aligned(rivet, place, out), steel);
      }
    }
  }
  addToeClip(pedal, materials);
  addStrap(pedal, chrome, leather);
  const turning = mergeMeshes(axle);
  return {
    view: new THREE.Group().add(mergeMeshes(pedal), turning),
    axle: turning,
  };
}

/** Steel clip: a plate on the cage, two bands around the shoe, a loop on top */
function addToeClip(
  pedal: THREE.Object3D,
  { chrome, steel, black, leather, lining }: Materials,
): void {
  const flat = { sides: 10, roundness: 0.6 };
  for (const side of [1, -1]) {
    const band = curve(
      [
        v3(35, 3, PEDAL_Z + side * 9),
        v3(46, 4, PEDAL_Z + side * 12),
        v3(68, 7, PEDAL_Z + side * 21),
        v3(89, 16, PEDAL_Z + side * 26),
        v3(99, 32, PEDAL_Z + side * 23),
        v3(94, 52, PEDAL_Z + side * 18),
        v3(74, 64.5, PEDAL_Z + side * 14),
        v3(44, 70, PEDAL_Z + side * 9),
        v3(16, 79, PEDAL_Z + side * 5),
      ],
      32,
    );
    addMesh(
      pedal,
      sweep(band, (t) => [5.5 - 1.6 * Math.sin(Math.PI * t), 0.8], flat),
      chrome,
    );
    // Leather sewn around the front, which protects the shoe
    addMesh(
      pedal,
      sweep(
        band.slice(9, 24),
        (t) => {
          const end = Math.sqrt(1 - Math.abs(2 * t - 1) ** 10 * 0.5);
          return [5.9 * end, 2.1 * end];
        },
        { sides: 16, roundness: 0.75 },
      ),
      leather,
    );
    // Its seam, on the outside
    const middle = v3(60, 36, PEDAL_Z);
    const seam = curve(band.slice(10, 23), 72).map((p, i, all) => {
      const next = all[Math.min(i + 1, all.length - 1)];
      const before = all[Math.max(i - 1, 0)];
      const tangent = next.clone().sub(before).normalize();
      const out = p.clone().sub(middle).setZ(0);
      out.addScaledVector(tangent, -out.dot(tangent)).normalize();
      return p.clone().addScaledVector(out, 2.05);
    });
    for (let i = 0; i + 1 < seam.length; i += 2) {
      addMesh(
        pedal,
        sweep(line(seam[i], seam[i + 1]), 0.42, { sides: 6 }),
        lining,
      );
    }
  }
  const across = { ...flat, ref: v3(0, 0, 1) };
  // The bands are one piece of steel on the cage, in front and on top
  addMesh(
    pedal,
    sweep(
      line(v3(35, 3, PEDAL_Z), v3(56, 5, PEDAL_Z), 8),
      () => [15, 0.8],
      across,
    ),
    chrome,
  );
  addMesh(
    pedal,
    sweep(
      line(v3(34.2, -8, PEDAL_Z), v3(34.2, 9, PEDAL_Z)),
      () => [17, 0.8],
      across,
    ),
    chrome,
  );
  addMesh(
    pedal,
    sweep(
      line(v3(99.6, 31, PEDAL_Z - 22), v3(99.6, 31, PEDAL_Z + 22)),
      () => [4.5, 0.8],
      { ...flat, ref: v3(0.15, 1) },
    ),
    chrome,
  );
  addMesh(
    pedal,
    sweep(
      line(v3(34, 72.6, PEDAL_Z), v3(5, 83, PEDAL_Z), 6),
      () => [8.5, 0.9],
      across,
    ),
    chrome,
  );
  for (const z of [-10, 10]) {
    const seat = v3(35, 0, PEDAL_Z + z);
    addSocketHead(pedal, seat, v3(1), [4, 2.6], [steel, black]);
  }
}

/** Leather strap through the cage and the clip, with its buckle outside */
function addStrap(
  pedal: THREE.Object3D,
  chrome: THREE.Material,
  leather: THREE.Material,
): void {
  const x = 13;
  /** Of its outer side, where the buckle is */
  const OUT = PEDAL_Z + 51.5;
  const ring = curve(
    [
      v3(x, -10.5, PEDAL_Z),
      v3(x, -9.5, PEDAL_Z - 26),
      v3(x, -1, PEDAL_Z - 43),
      v3(x, 20, PEDAL_Z - 48.6),
      v3(x, 36, PEDAL_Z - 48.6),
      v3(x, 50, PEDAL_Z - 45.4),
      v3(x, 60, PEDAL_Z - 39.6),
      v3(x, 68.6, PEDAL_Z - 30.4),
      v3(x, 75, PEDAL_Z - 17),
      v3(x, 77.8, PEDAL_Z),
      v3(x, 75.4, PEDAL_Z + 18),
      v3(x, 69, PEDAL_Z + 32),
      v3(x, 60, PEDAL_Z + 42.5),
      v3(x, 50, PEDAL_Z + 48.6),
      v3(x, 36, PEDAL_Z + 51.5),
      v3(x, 22, PEDAL_Z + 51.5),
      v3(x, -1, PEDAL_Z + 46),
      v3(x, -9.5, PEDAL_Z + 28),
      v3(x, -10.5, PEDAL_Z),
    ],
    72,
  );
  const wide = { sides: 8, roundness: 0.4, ref: v3(1) };
  addMesh(
    pedal,
    sweep(ring, () => [5, 1], wide),
    leather,
  );
  // The free end of the strap hangs from the buckle
  const tail = curve(
    [v3(x, 34, OUT), v3(x, 46, OUT), v3(x, 62, OUT + 7), v3(x, 78, OUT + 18)],
    24,
  );
  addMesh(
    pedal,
    sweep(tail, () => [5, 1], wide),
    leather,
  );
  const buckle = v3(x, 36, OUT);
  for (const dx of [-6.4, 6.4]) {
    addMesh(
      pedal,
      sweep(
        line(
          buckle.clone().add(v3(dx, -9, -0.5)),
          buckle.clone().add(v3(dx, 9, 3)),
        ),
        () => [1, 3.4],
        { ref: v3(1), sides: 10 },
      ),
      chrome,
    );
  }
  // Steel tab holding the buckle, riveted on the strap
  addMesh(
    pedal,
    sweep(line(v3(x, 7, OUT + 0.1), v3(x, 29, OUT + 2)), () => [5.8, 1], wide),
    chrome,
  );
  const rivet = lathe(
    [
      [3.4, 0],
      [3, 1],
      [1.6, 1.7],
      [0, 1.9],
    ],
    20,
  );
  const out = v3(0, -0.09, 1).normalize();
  addMesh(pedal, aligned(rivet, v3(x, 15, OUT + 1.7), out), chrome);
  // Toothed roller, which bites the strap
  const teeth = (_: number, a: number): [number, number] => {
    const r = Math.round((a * 12) / Math.PI) % 2 ? 3 : 2.3;
    return [r, r];
  };
  const roller = buckle.clone().add(v3(0, 0, 3.4));
  addMesh(
    pedal,
    sweep(
      line(roller.clone().setX(x - 5.2), roller.clone().setX(x + 5.2)),
      teeth,
      { sides: 24, ref: v3(0, 1) },
    ),
    chrome,
  );
  for (const [y, z, r] of [
    [-8, 2.4, 1.6],
    [0, 3.4, 1.4],
    [8, 5, 1.6],
  ]) {
    const middle = buckle.clone().add(v3(0, y, z));
    addMesh(
      pedal,
      sweep(
        line(middle.clone().setX(x - 6.6), middle.clone().setX(x + 6.6)),
        r,
        {
          sides: 12,
        },
      ),
      chrome,
    );
  }
}
