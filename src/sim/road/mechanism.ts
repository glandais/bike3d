import type { Point } from "../../geometry.ts";
import { pitchRadius } from "../chain.ts";
import type { RoadParts } from "./parts.ts";

/** x, y, z, from the rear axle */
export type Vector = [number, number, number];

/** Bolt of the rear derailleur on the frame, from the axle */
export const HANGER: Point = { x: -8, y: -28 };
/** Fixed pivots of the parallelogram */
const UPPER_PIVOT: Vector = [-12, -42, 80];
/** The derailleur goes down when it goes inwards, to follow the cassette */
const SLANT = (33 * Math.PI) / 180;
/** From forward to down: direction of the links in the middle of their stroke */
const REACH = (50 * Math.PI) / 180;
/** Height of a tooth above the circle of the pins */
const TOOTH = 3.6;

/** The guide pulley is that far forward of the axle, on the biggest cog */
const GUIDE_X = 14;

/** Direction of the stroke, inwards; the links swing towards it */
export const STROKE: Vector = [0, -Math.sin(SLANT), -Math.cos(SLANT)];
/** Direction of the links in the middle of their stroke */
export const ALONG: Vector = [
  Math.cos(REACH),
  -Math.sin(REACH) * Math.cos(SLANT),
  Math.sin(REACH) * Math.sin(SLANT),
];

/** Parallelogram of the rear derailleur: two links with a constant length */
export interface Mechanism {
  upper: Vector;
  /** Length of the links */
  length: number;
  /** From the lower pivot to the axle of the guide pulley */
  knuckle: Vector;
}

const lowerPivot = (m: Mechanism, stroke: number): Vector => {
  const reach = Math.sqrt(m.length ** 2 - stroke ** 2);
  return [0, 1, 2].map(
    (i) => m.upper[i] + ALONG[i] * reach + STROKE[i] * stroke,
  ) as Vector;
};

/** Stroke of the links which puts the guide pulley at a lateral position */
function strokeAt(m: Mechanism, z: number): number {
  let stroke = 0;
  for (let i = 0; i < 20; i++) {
    const error = lowerPivot(m, stroke)[2] + m.knuckle[2] - z;
    if (Math.abs(error) < 1e-9) break;
    const slope =
      STROKE[2] - (ALONG[2] * stroke) / Math.sqrt(m.length ** 2 - stroke ** 2);
    const limit = 0.95 * m.length;
    stroke = Math.max(-limit, Math.min(limit, stroke - error / slope));
  }
  return stroke;
}

/** The derailleur is screwed to leave the wanted gap below the biggest cog */
export function createMechanism(parts: RoadParts): Mechanism {
  const { cassette, pulleyTeeth, cogGap } = parts;
  const big = cassette[cassette.length - 1];
  const middle = (cassette[0].z + big.z) / 2;
  const width = cassette[0].z - big.z;
  // Wide cassettes need a longer derailleur
  const length = 1.2 * width + Math.max(0, big.teeth - 36) * 0.6;
  const m: Mechanism = {
    upper: UPPER_PIVOT,
    length,
    knuckle: [0, 0, 0],
  };
  m.knuckle[2] = middle - lowerPivot(m, 0)[2];
  const [x, y] = lowerPivot(m, strokeAt(m, big.z));
  const distance =
    pitchRadius(big.teeth) + pitchRadius(pulleyTeeth[0]) + cogGap + 2 * TOOTH;
  m.knuckle[0] = GUIDE_X - x;
  m.knuckle[1] = -Math.sqrt(distance ** 2 - GUIDE_X ** 2) - y;
  return m;
}

/** Lower pivot of the links, and axle of the guide pulley */
export function moveMechanism(
  m: Mechanism,
  z: number,
): { pivot: Vector; guide: Point } {
  const pivot = lowerPivot(m, strokeAt(m, z));
  return {
    pivot,
    guide: { x: pivot[0] + m.knuckle[0], y: pivot[1] + m.knuckle[1] },
  };
}
