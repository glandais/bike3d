import type { Point } from "../../geometry.ts";
import { pitchRadius } from "../chain.ts";
import type { RoadParts } from "./parts.ts";

/** x, y, z, from the rear axle */
export type Vector = [number, number, number];

/** Bolt of the rear derailleur on the frame, from the axle */
export const HANGER: Point = { x: -8, y: -28 };
/** Lateral position of the fixed pivots */
const PIVOT_Z = 84;
/** Height of a tooth above the circle of the pins */
const TOOTH = 3.6;

/** Measured on photos of the derailleurs, seen from the side, from the bolt */
interface Layout {
  /** Middle of the fixed pivots of the links */
  fixed: Point;
  /** Middle of the moving pivots, in the middle of the stroke */
  moving: Point;
  /** Axle of the cage */
  cage: Point;
  /** From the axle of the cage to the guide pulley, along the cage */
  offset: number;
  /** The derailleur goes down by that angle when it goes inwards, degrees */
  slant: number;
  /** End of the travel of the B screw, rad: before the chainstay */
  maxTilt: number;
}

const LAYOUTS: Record<RoadParts["style"], Layout> = {
  shimano: {
    fixed: { x: -23, y: -36 },
    moving: { x: 33, y: -36 },
    cage: { x: 50, y: -38 },
    offset: 24,
    slant: 25,
    maxTilt: 0.25,
  },
  classic: {
    fixed: { x: -2, y: -18 },
    moving: { x: 30, y: -40 },
    cage: { x: 38, y: -44 },
    offset: 12,
    slant: 28,
    maxTilt: 0.6,
  },
  sram: {
    fixed: { x: -36, y: -46 },
    moving: { x: 15, y: -58 },
    cage: { x: 25, y: -64 },
    offset: 0,
    slant: 38,
    maxTilt: 0.6,
  },
  campagnolo: {
    fixed: { x: -50, y: -37 },
    moving: { x: 8, y: -46 },
    cage: { x: 36, y: -68 },
    offset: 0,
    slant: 30,
    maxTilt: 0.6,
  },
};
/** The links go inwards by that length, in the middle of their stroke */
const INWARDS = 20;

const dot = (a: Vector, b: Vector) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (v: Vector) =>
  v.map((c) => c / Math.sqrt(dot(v, v))) as unknown as Vector;

export const turn = <T extends Point>({ x, y }: T, angle: number): Point => ({
  x: x * Math.cos(angle) - y * Math.sin(angle),
  y: x * Math.sin(angle) + y * Math.cos(angle),
});

/** Parallelogram of the rear derailleur: two links with a constant length */
export interface Mechanism {
  /** Rotation around the bolt, set by the B screw */
  tilt: number;
  /** Size of the derailleur, which depends on the biggest cog it accepts */
  scale: number;
  fixed: Vector;
  length: number;
  /** Direction of the links in the middle of their stroke */
  along: Vector;
  /** Direction of the stroke, inwards */
  stroke: Vector;
  /** From the moving pivots to the axle of the cage; z: to the pulleys */
  knuckle: Vector;
  /** From the axle of the cage to the guide pulley, along the cage */
  offset: number;
}

const movingPivot = (m: Mechanism, stroke: number): Vector => {
  const reach = Math.sqrt(m.length ** 2 - stroke ** 2);
  return [0, 1, 2].map(
    (i) => m.fixed[i] + m.along[i] * reach + m.stroke[i] * stroke,
  ) as Vector;
};

/** Stroke of the links which puts the pulleys at a lateral position */
function strokeAt(m: Mechanism, z: number): number {
  let stroke = 0;
  for (let i = 0; i < 20; i++) {
    const error = movingPivot(m, stroke)[2] + m.knuckle[2] - z;
    if (Math.abs(error) < 1e-9) break;
    const slope =
      m.stroke[2] -
      (m.along[2] * stroke) / Math.sqrt(m.length ** 2 - stroke ** 2);
    const limit = 0.95 * m.length;
    stroke = Math.max(-limit, Math.min(limit, stroke - error / slope));
  }
  return stroke;
}

function build(parts: RoadParts, scale: number, tilt: number): Mechanism {
  const layout = LAYOUTS[parts.style];
  const { cassette } = parts;
  const big = cassette[cassette.length - 1];
  const place = (p: Point) => turn({ x: p.x * scale, y: p.y * scale }, tilt);
  const [fixed, moving, cage] = [layout.fixed, layout.moving, layout.cage].map(
    place,
  );
  const link: Vector = [
    moving.x - fixed.x,
    moving.y - fixed.y,
    -INWARDS * scale,
  ];
  const along = unit(link);
  const slant = (layout.slant * Math.PI) / 180;
  const down = turn({ x: 0, y: -Math.sin(slant) }, tilt);
  const inwards: Vector = [down.x, down.y, -Math.cos(slant)];
  const k = dot(inwards, along);
  const stroke = unit(inwards.map((c, i) => c - k * along[i]) as Vector);
  return {
    tilt,
    scale,
    fixed: [HANGER.x + fixed.x, HANGER.y + fixed.y, PIVOT_Z],
    length: Math.sqrt(dot(link, link)),
    along,
    stroke,
    knuckle: [
      cage.x - moving.x,
      cage.y - moving.y,
      (cassette[0].z + big.z) / 2 - (PIVOT_Z - INWARDS * scale),
    ],
    offset: layout.offset * scale,
  };
}

export const guideOf = (
  m: Mechanism,
  axle: Point,
  cageAngle: number,
): Point => ({
  x: axle.x + m.offset * Math.cos(cageAngle),
  y: axle.y + m.offset * Math.sin(cageAngle),
});

/** Where a decreasing function of x reaches a value */
function solve(f: (x: number) => number, low: number, high: number): number {
  for (let i = 0; i < 40; i++) {
    const middle = (low + high) / 2;
    if (f(middle) > 0) low = middle;
    else high = middle;
  }
  return (low + high) / 2;
}

/**
 * The size of the derailleur leaves the wanted gap below the biggest cog it
 * accepts; for a smaller cassette, the B screw brings it nearer.
 */
export function createMechanism(
  parts: RoadParts,
  /** On the biggest cog */
  cageAngle: number,
): Mechanism {
  const { cassette, pulleyTeeth, cogGap, maxCog, maxCogGap } = parts;
  const { maxTilt } = LAYOUTS[parts.style];
  const big = cassette[cassette.length - 1];
  const excess = (teeth: number, gap: number, scale: number, tilt: number) => {
    const m = build(parts, scale, tilt);
    const guide = guideOf(m, moveMechanism(m, big.z).axle, cageAngle);
    const pulleys = pitchRadius(teeth) + pitchRadius(pulleyTeeth[0]);
    return Math.hypot(guide.x, guide.y) - pulleys - gap - 2 * TOOTH;
  };
  const scale = solve((s) => -excess(maxCog, maxCogGap, s, 0), 0.7, 2);
  const tilt = solve((t) => excess(big.teeth, cogGap, scale, t), 0, maxTilt);
  if (tilt < maxTilt - 1e-3) return build(parts, scale, tilt);
  // Too long for this cassette: a shorter derailleur is needed
  const short = solve((s) => -excess(big.teeth, cogGap, s, maxTilt), 0.5, 2);
  return build(parts, short, maxTilt);
}

/** Moving pivots of the links, and axle of the cage */
export function moveMechanism(
  m: Mechanism,
  z: number,
): { pivot: Vector; axle: Point } {
  const pivot = movingPivot(m, strokeAt(m, z));
  return {
    pivot,
    axle: { x: pivot[0] + m.knuckle[0], y: pivot[1] + m.knuckle[1] },
  };
}
