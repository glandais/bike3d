import * as THREE from "three";
import type { Materials } from "../materials.ts";
import { type Solid, box, carve, melt, pill, sculpt } from "../sculpt.ts";
import { Part, curveThrough, sweep, v3 } from "../shapes.ts";
import { BODY } from "./pose.ts";

/*
 * What a rider wears which keeps its shape: the helmet, the glasses and the
 * shoes. For the reference height, x: forwards, y: up
 */

type Triple = [number, number, number];

export const ellipsoid =
  ([cx, cy, cz]: Triple, [a, b, c]: Triple): Solid =>
  (x, y, z) => {
    const [u, v, w] = [(x - cx) / a, (y - cy) / b, (z - cz) / c];
    const k = Math.hypot(u, v, w);
    if (k < 1e-3) return -Math.min(a, b, c);
    // Over its slope, to be close to a distance
    return (k * (k - 1)) / Math.hypot(u / a, v / b, w / c);
  };

const SHELL: [Triple, Triple] = [
  [-14, 16, 0],
  [130, 106, 88],
];
/** Lower on the nape than on the forehead, and higher over the ears */
const rim: Solid = (x, y, z) =>
  (y -
    16 -
    0.13 * x -
    9 * Math.exp(-(((x + 18) / 42) ** 2)) * (z * z > 900 ? 1 : 0.6)) *
  0.97;

/** An opening through the shell, from above; z: at its front, and at its back */
function vent(
  [from, to]: [number, number],
  [z0, z1]: [number, number],
  [r0, r1]: [number, number],
): Solid {
  // The shell goes down at the sides: they open outwards
  const slot = pill([from, 0, z0], [to, 0, z1], r0, r1);
  return (x, y, z) => Math.max(slot(x, 0, z), 24 - y);
}

/** Around the middle of the skull */
export function addHelmet(part: Part, m: Materials): void {
  const sides = [1, -1].flatMap((s) => [
    // Rows of openings, which get closer to each other at the back
    vent([88, 34], [21 * s, 25 * s], [8, 10]),
    vent([20, -40], [25 * s, 25 * s], [9.5, 8.5]),
    vent([-56, -112], [23 * s, 15 * s], [8, 6]),
    vent([66, 12], [50 * s, 57 * s], [6.5, 8.5]),
    vent([-4, -58], [57 * s, 51 * s], [8, 6.5]),
    vent([-74, -108], [44 * s, 30 * s], [6, 4.5]),
  ]);
  const middle = [
    vent([106, 66], [0, 0], [7.5, 8.5]),
    vent([50, -8], [0, 0], [8.5, 8.5]),
    vent([-24, -84], [0, 0], [8, 6.5]),
  ];
  part.solid(
    sculpt(
      carve(
        5,
        // A little edge around the rim, and a tail
        melt(
          16,
          ellipsoid(...SHELL),
          pill([-112, 34, 22], [-112, 34, -22], 22),
        ),
        rim,
        ellipsoid([-10, 6, 0], [104, 92, 77]),
        ...middle,
        ...sides,
      ),
      [-155, -20, -100, 128, 132, 100],
      2.7,
    ),
    m.riderHelmet,
  );
  // Dark foam, seen through the openings
  part.solid(
    sculpt(
      carve(
        3,
        ellipsoid([-12, 11, 0], [112, 96, 80]),
        (x, y, z) => rim(x, y, z) - 2.5,
        ellipsoid([-6, 2, 0], [98, 88, 74]),
      ),
      [-135, -20, -95, 115, 120, 95],
      4.5,
    ),
    m.riderShorts,
  );
  // The cradle on the nape, with its dial
  const cradle = curveThrough([
    v3(-40, 6, 78),
    v3(-84, -8, 58),
    v3(-107, -16, 22),
    v3(-107, -16, -22),
    v3(-84, -8, -58),
    v3(-40, 6, -78),
  ]);
  part.solid(
    sweep(cradle, {
      side: v3(0, 1, 0),
      section: (_t, a) => [6 * Math.cos(a), 1.8 * Math.sin(a)],
      segments: 48,
    }),
    m.molded,
  );
  const dial = part.solid(new THREE.CylinderGeometry(9, 10, 7, 24), m.molded);
  dial.position.set(-111, -16, 0);
  dial.rotation.z = Math.PI / 2;

  const band = (points: THREE.Vector3[], wide = 5) =>
    part.solid(
      sweep(curveThrough(points), {
        section: (_t, a) => [wide * Math.cos(a), 1.2 * Math.sin(a)],
        segments: 40,
      }),
      m.riderShorts,
    );
  // Two straps on each side of the ear, which meet under it
  for (const s of [1, -1]) {
    const meet = v3(3, -69, 64 * s);
    band([v3(28, 26, 76 * s), v3(23, -20, 72 * s), v3(14, -50, 71 * s), meet]);
    band([
      ...[v3(-52, 14, 72 * s), v3(-42, -28, 72 * s), v3(-27, -57, 68 * s)],
      meet,
    ]);
    const slider = part.solid(new THREE.BoxGeometry(13, 17, 5), m.molded);
    slider.position.copy(meet);
    slider.rotation.x = -0.25 * s;
  }
  // Under the chin
  band([
    ...[v3(3, -69, 64), v3(24, -99, 56), v3(42, -122, 34), v3(52, -131, 12)],
    ...[v3(52, -131, -12), v3(42, -122, -34), v3(24, -99, -56)],
    v3(3, -69, -64),
  ]);
}

/** A wide lens in one piece, its frame above, and the arms along the head */
export function addGlasses(part: Part, m: Materials): void {
  const outside = ellipsoid([10, -8, 0], [102, 84, 82]);
  const inside = ellipsoid([5, -8, 0], [103.5, 84, 79.5]);
  const nose: Solid = (_x, y, z) =>
    y + 36 - 15 * Math.exp(-((z / 14) ** 2)) - 0.11 * Math.abs(z);
  part.solid(
    sculpt(
      carve(
        1.5,
        outside,
        inside,
        (x) => x - 46,
        (_x, y) => 12 - y,
        nose,
      ),
      [36, -42, -90, 121, 20, 90],
      2,
    ),
    m.riderLens,
  );
  // Thicker, along the top of the lens
  part.solid(
    sculpt(
      carve(
        1.5,
        ellipsoid([10, -8, 0], [104.5, 87, 84]),
        ellipsoid([5, -8, 0], [102, 83, 78.5]),
        (x) => x - 40,
        (_x, y) => 15.5 - y,
        (_x, y) => y - 8.5,
      ),
      [34, 2, -92, 124, 22, 92],
      2,
    ),
    m.molded,
  );
  for (const s of [1, -1]) {
    const arm = curveThrough([
      v3(46, 11, 78 * s),
      v3(10, 8, 81 * s),
      v3(-18, 2, 82 * s),
      v3(-36, -10, 80 * s),
    ]);
    part.solid(
      sweep(arm, {
        side: v3(0, 1, 0),
        section: (t, a) => [(4.6 - 1.4 * t) * Math.cos(a), 1.9 * Math.sin(a)],
      }),
      m.molded,
    );
  }
}

/** Around the ankle, x: towards the toes. side: 1 for the right foot */
export function createShoe(m: Materials, side: 1 | -1 = 1): Part {
  const part = new Part();
  const [behind, above] = BODY.ankle;
  const ball = behind;
  /** The big toe is longer than the little one, towards the bike */
  const inwards = -side;
  const upper = melt(
    30,
    // Heel, instep, ball, and toes
    pill([-28, -38, 0], [24, -44, 0], 33, 30),
    pill([-30, -14, 0], [-22, 0, 0], 30, 31),
    pill([4, -14, 0], [58, -42, 2 * inwards], 33, 28),
    pill([50, -46, 0], [ball, -53, 4 * side], 30, 32),
    pill([ball - 6, -54, 4 * inwards], [ball + 50, -60, 7 * inwards], 30, 19),
  );
  const ground: Solid = (_x, y) => y + above;
  const cuff: Solid = (x, y) => 9 - y + 0.2 * x;
  part.solid(
    sculpt(
      carve(
        4,
        upper,
        (x, y, z) => ground(x, y, z) - 7,
        cuff,
        pill([-2, -8, 0], [-4, 60, 0], 32, 34),
        // Openings on the toes, then along the sides of the foot
        ...[-1, 0, 1].map((i) =>
          pill(
            [ball + 20, -34, 7 * inwards + 9 * i],
            [ball + 36, -40, 7 * inwards + 8 * i],
            2,
          ),
        ),
      ),
      [-75, -above - 4, -52, ball + 80, 26, 52],
      2.6,
    ),
    m.riderShoe,
  );
  // Soft collar around the ankle
  const collar = Array.from({ length: 24 }, (_, i) => {
    const a = (i * Math.PI) / 12;
    const x = -3 + 34 * Math.cos(a);
    return v3(x, 7 + 0.2 * x, 33 * Math.sin(a));
  });
  part.solid(
    sweep(new THREE.CatmullRomCurve3(collar, true), {
      section: (_t, a) => [4.2 * Math.cos(a), 4.2 * Math.sin(a)],
      segments: 72,
      radial: 12,
    }),
    m.riderShorts,
  );

  // Stiff carbon sole, a bit wider than the shoe, higher under the arch
  const outline = melt(
    26,
    pill([-28, 0, 0], [30, 0, 0], 31, 26),
    pill([30, 0, 2 * side], [ball, 0, 3 * side], 26, 38),
    pill([ball, 0, 3 * side], [ball + 46, 0, 6 * inwards], 38, 24),
  );
  const rise = (x: number) =>
    5 * Math.exp(-(((x - 24) / 26) ** 2)) +
    0.0022 * Math.max(0, x - ball - 8) ** 2;
  part.solid(
    sculpt(
      carve(
        2,
        (x, _y, z) => outline(x, 0, z),
        (x, y) => y + above - rise(x),
        (x, y) => -above + 7.5 + rise(x) - y,
      ),
      [-75, -above - 3, -52, ball + 85, -above + 22, 52],
      2.4,
    ),
    m.bareCarbon,
  );
  // Rubber under the heel, then the cleat, down to the pedal
  part.solid(
    sculpt(
      box([-34, -above - 2.5, 0], [19, 4.5, 20], 4),
      [-58, -above - 9, -24, -10, -above + 4, 24],
      1.8,
    ),
    m.rubber,
  );
  part.solid(
    sculpt(
      box([ball + 2, -above - 4.5, 0], [31, 5.5, 24], 3),
      [ball - 35, -above - 14, -28, ball + 40, -above + 5, 28],
      1.5,
    ),
    m.molded,
  );

  // Two dials, whose wires cross the tongue
  const top = (x: number, z: number) => {
    let y = 30;
    // Not further than the surface at each step
    for (let i = 0; i < 40; i++) y -= 0.8 * upper(x, y, z);
    return y;
  };
  for (const x of [42, 78]) {
    const dial = part.solid(new THREE.CylinderGeometry(7.5, 9, 6, 28), m.black);
    dial.position.set(x, top(x, 13 * side) + 1.5, 14 * side);
    dial.rotation.set(0.5 * side, 0, -0.45);
    for (const step of [-9, 3]) {
      const wire = curveThrough(
        [-24, -16, -8, 0, 8, 16, 24].map((z) => {
          const along = x + step + 4 * Math.cos(z / 12);
          return v3(along, top(along, z) + 0.5, z);
        }),
      );
      part.solid(
        sweep(wire, {
          section: (_t, a) => [0.9 * Math.cos(a), 0.9 * Math.sin(a)],
          radial: 8,
        }),
        m.black,
      );
    }
  }
  return part;
}
