import { type Solid, barrel } from "./sculpt.ts";

/* Bolts which hold the cover of a stem on the bar, in the axes of its clamp:
 * the middle of the bar is at 0, x goes out of the cover */

/** The bar in its clamp */
export const BAR_RADIUS = 15.9;
/** Of the cover, between the heads of the bolts and the bar */
const WALL = 1.4;
/** Around the heads */
const ROOM = 0.8;

/** Where the heads lie: they have to clear the bar when they are close to it */
export function boltSeat(y: number, radius: number): number {
  const inner = y - radius - ROOM;
  const outer = BAR_RADIUS + WALL;
  return Math.max(7.6, Math.sqrt(Math.max(0, outer ** 2 - inner ** 2)));
}

/** Spot faces, without which the clamp would cover a part of the heads */
export const spotFaces = (
  seat: number,
  [by, bz]: [y: number, z: number],
  radius: number,
): Solid[] =>
  [1, -1].flatMap((y) =>
    [1, -1].map((z) =>
      barrel([seat, by * y, bz * z], [60, by * y, bz * z], radius + ROOM, 0.1),
    ),
  );
