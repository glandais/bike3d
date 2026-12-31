import type { Materials } from "../materials.ts";
import { type Solid, carve, sculpt } from "../sculpt.ts";
import { type Part, curveThrough, sweep, v3 } from "../shapes.ts";
import type { Skull } from "./skull.ts";

/*
 * The glasses of a rider. For the reference height, x: forwards, y: up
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
