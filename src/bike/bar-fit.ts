import type { BarSizes } from "../cockpit.ts";
import { deg2rad } from "../geometry.ts";

type Triple = [x: number, y: number, z: number];

/** The part held by the stem never changes, mm from its middle */
const CLAMPED = 40;

export type Fit = (point: Triple) => Triple;

/**
 * Moves the points of half a bar, forward, up and sideways from the stem, to
 * give it other sizes. The tops are longer or shorter, the bend goes further,
 * and the drops lean outwards: their height and their length stay. lever: where
 * the width of a drop bar is measured, when it is not at the front of the bend.
 */
export function barFit(
  points: Triple[],
  usual: BarSizes,
  wanted: BarSizes,
  lever?: Triple,
): Fit {
  const wider = (wanted.barWidth - usual.barWidth) / 2;
  const further = wanted.barReach - usual.barReach;
  const lean =
    Math.tan(deg2rad(wanted.barFlare)) - Math.tan(deg2rad(usual.barFlare));
  if (!wider && !further && !lean) return (point) => [...point];
  const end = points[points.length - 1];
  const flat = !usual.barReach;
  const front = points.reduce((a, b) => (b[0] > a[0] ? b : a));
  const [, level] = lever ?? front;
  /** Where the tops end */
  const corner = flat
    ? 0.55 * end[2]
    : points.find(([x]) => x > 0.1 * front[0])![2];
  return ([x, y, z]) => {
    const k = Math.min(1, Math.max(0, (z - CLAMPED) / (corner - CLAMPED)));
    const forward = flat || y < front[1] ? further : (x * further) / front[0];
    return [x + forward, y, z + k * (wider + (level - y) * lean)];
  };
}
