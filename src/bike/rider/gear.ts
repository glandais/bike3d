import * as THREE from "three";
import type { Materials } from "../materials.ts";
import { type Solid, box, carve, melt, pill, sculpt } from "../sculpt.ts";
import { Part, curveThrough, sweep, v3 } from "../shapes.ts";
import { BODY } from "./pose.ts";
import type { Skull } from "./skull.ts";

/*
 * The glasses and the shoes of a rider. For the reference height, x: forwards, y: up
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

/** A wide lens in one piece, its frame above, and the arms along the head */
export function addGlasses(part: Part, m: Materials, skull: Skull): void {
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
    // Straight along the temple, then down behind the ear
    const { path } = skull.wrap(
      [v3(46, 11, 78 * s), v3(-20, 12, 80 * s), v3(-46, -8, 73 * s)],
      2.6,
      24,
    );
    const arm = curveThrough(path);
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
