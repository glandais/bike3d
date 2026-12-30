import type { Materials } from "../materials.ts";
import {
  type Solid,
  barrel,
  box,
  carve,
  corner,
  melt,
  sculpt,
} from "../sculpt.ts";
import { Part, addSocketHead, rod, v3 } from "../shapes.ts";
import { common } from "./forging.ts";

/*
 * What holds a front derailleur: a tab beside the seat tube, with an upright
 * slot, and a bolt which goes through it from the front into the body. The tab
 * is on a base fixed to the frame, or on a clamp around a round tube.
 *
 * x: to the drive side, y: backwards, z: up along the seat tube, from its axis
 * at the height of the bolt.
 */

/** Section of the seat tube there, half sizes; front and rear: from its axis */
export interface SeatSection {
  front: number;
  rear: number;
  width: number;
  /** Of the superellipse, 2: ellipse */
  exponent: number;
  /** How much thinner it is, by mm upwards */
  taper: number;
}

/** Where the bolt goes in the front face of the body */
export interface HeldAt {
  x: number;
  /** Backwards, negative: this face is in front of the axis */
  y: number;
}

export const TAB = 3;
/** Half height of the tab */
const TALL = 12;
/** Beyond the bolt, sideways */
const BESIDE = 6.4;
/** Half height of the clamp */
export const BAND = 6;

/** Distance to the seat tube, good enough close to its surface */
function tubeField({
  front,
  rear,
  width,
  exponent,
  taper,
}: SeatSection): Solid {
  const middle = (rear - front) / 2;
  const depth = (rear + front) / 2;
  return (x, y, z) => {
    const across = width - taper * z;
    const [a, b] = [Math.abs(x) / across, Math.abs(y - middle) / depth];
    const r = (a ** exponent + b ** exponent) ** (1 / exponent);
    return (r - 1) * (a > b ? across : depth);
  };
}

/** Straight wall between two places of the section */
function wall(
  [ax, ay]: [number, number],
  [bx, by]: [number, number],
  half: number,
  tall: number,
): Solid {
  const [dx, dy] = [bx - ax, by - ay];
  const square = dx * dx + dy * dy || 1;
  return (x, y, z) => {
    const t = Math.max(
      0,
      Math.min(1, ((x - ax) * dx + (y - ay) * dy) / square),
    );
    const side = Math.hypot(x - ax - t * dx, y - ay - t * dy) - half + 0.8;
    return corner(side, Math.abs(z) - tall + 0.8) - 0.8;
  };
}

/**
 * held: where the body is; clamp: height of the clamp from the bolt, without it
 * the tab is on the frame; bolted: false when the body hides its bolt
 */
export function createHanger(
  m: Materials,
  metal: Materials["black"],
  seat: SeatSection,
  held: HeldAt,
  { clamp, bolted = true }: { clamp?: number; bolted?: boolean } = {},
): Part {
  const part = new Part();
  const tube = tubeField(seat);
  /** Middle of the tab, whose rear face is on the body */
  const y = held.y - TAB / 2;
  const right = held.x + BESIDE;
  const left = Math.min(seat.width - 2, held.x - BESIDE);
  // From the side of the tube, in front of its axis when the tab is there
  const foot: [number, number] = [
    seat.width - 1.5,
    Math.max(y, -0.45 * seat.front),
  ];
  const tab = melt(
    2.5,
    box([(left + right) / 2, y, 0], [(right - left) / 2, TAB / 2, TALL], 1.2),
    wall(foot, [Math.max(left + 1.6, foot[0]), y], 2, 9),
  );
  /** Slot of the bolt, to set the height */
  const slot: Solid = (px, _y, pz) =>
    Math.hypot(px - held.x, Math.max(0, Math.abs(pz) - 5.6)) - 2.8;

  let around: Solid;
  let low = -TALL - 2;
  let high = TALL + 2;
  const round = seat.width;
  // Ears of the screw of the clamp, on the other side
  const out = v3(-0.94, -0.34).normalize();
  const side = v3(-out.y, out.x);
  const ear = (d: number, k: number) =>
    out.clone().multiplyScalar(d).addScaledVector(side, k);
  if (clamp === undefined) {
    // Base along the tube, with a rivet above and below the tab
    around = common(
      0.8,
      (px, py, pz) => Math.max(tube(px, py, pz) - 2, -1.6 - tube(px, py, pz)),
      box([seat.width, foot[1] + 1, 0], [seat.width - 4, 6.5, 17], 3),
    );
    [low, high] = [-19, 19];
  } else {
    const on = (d: number, k: number): [number, number, number] => {
      const p = ear(d, k);
      return [p.x, p.y, clamp];
    };
    around = melt(
      2.5,
      barrel([0, 0, clamp - BAND], [0, 0, clamp + BAND], round + 3.4, 1.2),
      barrel(on(round + 7, -5), on(round + 7, 5), 5, 0.8),
      // Up to the height of the tab
      common(
        0.8,
        (px, py, pz) => tube(px, py, pz) - 3.2,
        box(
          [round, foot[1] + 1, clamp / 2],
          [round - 5, 7, BAND + Math.abs(clamp) / 2],
          2,
        ),
      ),
    );
    low = Math.min(low, clamp - BAND - 2);
    high = Math.max(high, clamp + BAND + 2);
  }
  const holes: Solid[] = [slot];
  if (clamp !== undefined)
    holes.push(
      barrel([0, 0, low - 9], [0, 0, high + 9], round, 0.2),
      // Between the ears
      (px, py, pz) =>
        Math.max(
          Math.abs(px * side.x + py * side.y) - 0.7,
          round - 2 - (px * out.x + py * out.y),
          Math.abs(pz - clamp) - 12,
        ),
    );
  const x0 = clamp === undefined ? 0 : -round - 14;
  const reach = clamp === undefined ? seat.rear : round + 6;
  part.solid(
    sculpt(
      carve(0.6, melt(2, tab, around), ...holes),
      [x0, Math.min(-reach, y - 4) - 2, low, right + 3, reach + 2, high],
      0.8,
    ),
    metal,
  );

  if (clamp === undefined) {
    // Outwards from the surface of the tube
    const e = 0.2;
    for (const z of [-13, 13]) {
      const [px, py] = [seat.width, foot[1] + 1];
      const n = v3(
        tube(px + e, py, z) - tube(px - e, py, z),
        tube(px, py + e, z) - tube(px, py - e, z),
      ).normalize();
      const p = v3(px, py, z);
      p.addScaledVector(n, 2 - tube(px, py, z));
      part.solid(
        rod(
          p.clone().addScaledVector(n, -1),
          p.clone().addScaledVector(n, 0.9),
          2.3,
        ),
        m.steel,
      );
    }
  } else {
    addSocketHead(
      part,
      ear(round + 7, 5).setZ(clamp),
      side,
      [3.6, 2.6],
      [m.steel, m.pit],
    );
  }
  if (!bolted) return part;
  // Hollow washer, then the head of the bolt, which goes on into the body
  const front = y - TAB / 2;
  const on = (d: number) => v3(held.x, front - d, 0);
  part.solid(rod(on(-TAB - 2), on(0), 2.4), m.steel);
  part.solid(rod(on(-0.2), on(1.2), 5.8), m.brushed);
  part.solid(rod(on(1), on(2.2), 4.9), m.brushed);
  addSocketHead(part, on(2.2), v3(0, -1, 0), [3.9, 4.4], [m.steel, m.pit]);
  return part;
}
