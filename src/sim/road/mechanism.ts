import type { Point } from "../../geometry.ts";
import { pitchRadius } from "../chain.ts";
import type { RearModel, RoadParts } from "./parts.ts";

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
  /** Clamped around the axle of the wheel */
  direct?: boolean;
  /** Middle of the fixed pivots of the links */
  fixed: Point;
  /** Middle of the moving pivots, in the middle of the stroke */
  moving: Point;
  /** Axle of the cage */
  cage: Point;
  /** From the axle of the cage to the guide pulley, along the cage */
  offset: number;
  /** The same across the cage, backwards: the pulley follows the cogs */
  side?: number;
  /** Usual direction of the cage on the biggest cog, when it matters */
  usual?: number;
  /**
   * The derailleur goes down when it goes inwards: slant of the stroke, as a
   * part of the angle of the cassette. The cage and the direction of the axle
   * give the rest. Not published: tuned to keep the guide pulley near the cogs.
   */
  slant: number;
  /** End of the travel of the B screw, rad: before the chainstay */
  maxTilt: number;
  /** The fixed pivots are further out than usual */
  out?: number;
  /** Highest points of the moving body, from the axle of the cage */
  tops: Point[];
}

/**
 * From the line of the chainstay down to the moving body on the smallest cog,
 * mm: the stays of the carbon frames are up to 18 mm deep there.
 */
export const BELOW_STAY = 20;
/** The same to the teeth of the guide pulley, inside of the stay, mm */
const PULLEY_BELOW_STAY = 17;

const SRAM: Layout = {
  fixed: { x: -38.5, y: -55 },
  moving: { x: 16, y: -60 },
  cage: { x: 27, y: -62.5 },
  offset: 0,
  slant: 0.6,
  maxTilt: 0.6,
  tops: [
    { x: 0.5, y: 34.5 },
    { x: 12, y: 29 },
  ],
};

const LAYOUTS: Record<RearModel, Layout> = {
  shimano: {
    fixed: { x: -23, y: -36 },
    moving: { x: 33, y: -36 },
    cage: { x: 50, y: -38 },
    // Not measured: the one of the photos would lead the pulley too far away
    offset: 12,
    slant: 0.8,
    maxTilt: 0.1,
    tops: [{ x: 9, y: 21.5 }],
  },
  classic: {
    fixed: { x: -12.6, y: -38.3 },
    moving: { x: 33.6, y: -35.0 },
    cage: { x: 49.5, y: -43.0 },
    offset: 4,
    // Less than on the photos, which would lead the pulley too far away
    side: 12,
    usual: -1.3,
    slant: 0.75,
    out: 4,
    maxTilt: 0.6,
    // The last one: the cage around the guide pulley, on the smallest cog
    tops: [
      { x: -13.5, y: 26.1 },
      { x: 0, y: 36 },
    ],
  },
  sram: SRAM,
  red: SRAM,
  // Around the axle of the wheel, without a hanger
  xplr: {
    direct: true,
    fixed: { x: 20.5, y: -59.4 },
    moving: { x: 68, y: -66 },
    cage: { x: 83.1, y: -71.5 },
    offset: 7,
    side: 52,
    usual: -0.1,
    slant: 0,
    maxTilt: 0.2,
    tops: [{ x: -7.5, y: 18 }],
  },
  "record-12": {
    fixed: { x: -88, y: -44 },
    moving: { x: -25, y: -63 },
    cage: { x: 22, y: -67 },
    offset: 0,
    slant: 0.78,
    maxTilt: 0.6,
    tops: [{ x: -21.5, y: 27 }],
  },
  "record-13": {
    fixed: { x: -65, y: -36 },
    moving: { x: -8, y: -47 },
    cage: { x: 30, y: -68 },
    offset: 0,
    slant: 0.78,
    maxTilt: 0.6,
    tops: [{ x: -12, y: 42.5 }],
  },
  ekar: {
    fixed: { x: -23, y: -49 },
    moving: { x: 22, y: -71 },
    cage: { x: 58, y: -84.5 },
    offset: -8,
    side: 53,
    usual: -0.6,
    slant: 0.2,
    maxTilt: 0.3,
    tops: [{ x: -14, y: 38.5 }],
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
  /** On the frame, from the axle of the wheel */
  bolt: Point;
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
  /** The same across the cage, backwards */
  side: number;
}

const movingPivot = (m: Mechanism, stroke: number): Vector => {
  const reach = Math.sqrt(m.length ** 2 - stroke ** 2);
  return [0, 1, 2].map(
    (i) => m.fixed[i] + m.along[i] * reach + m.stroke[i] * stroke,
  ) as Vector;
};

/** Stroke of the links which puts the pulleys at a lateral position */
export function strokeAt(m: Mechanism, z: number): number {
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
  const layout = LAYOUTS[parts.derailleur];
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
  const slant = layout.slant * parts.coneAngle;
  const down = turn({ x: 0, y: -Math.sin(slant) }, tilt);
  const inwards: Vector = [down.x, down.y, -Math.cos(slant)];
  const k = dot(inwards, along);
  const stroke = unit(inwards.map((c, i) => c - k * along[i]) as Vector);
  const pivotZ = PIVOT_Z + (layout.out ?? 0);
  const bolt = layout.direct ? { x: 0, y: 0 } : HANGER;
  return {
    bolt,
    tilt,
    scale,
    fixed: [bolt.x + fixed.x, bolt.y + fixed.y, pivotZ],
    length: Math.sqrt(dot(link, link)),
    along,
    stroke,
    knuckle: [
      cage.x - moving.x,
      cage.y - moving.y,
      (cassette[0].z + big.z) / 2 - (pivotZ - INWARDS * scale),
    ],
    offset: layout.offset * scale,
    side: (layout.side ?? 0) * scale,
  };
}

export const guideOf = (
  m: Mechanism,
  axle: Point,
  cageAngle: number,
): Point => ({
  x: axle.x + m.offset * Math.cos(cageAngle) + m.side * Math.sin(cageAngle),
  y: axle.y + m.offset * Math.sin(cageAngle) - m.side * Math.cos(cageAngle),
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
 * accepts; for a smaller cassette, the B screw brings it nearer, but not into
 * the chainstay.
 */
export function createMechanism(
  parts: RoadParts,
  /** On the biggest cog */
  cageAngle: number,
  /** Bottom bracket, from the axle of the wheel */
  bb: Point,
): Mechanism {
  const { cassette, pulleyTeeth, cogGap, maxCog, maxCogGap } = parts;
  const { maxTilt, tops } = LAYOUTS[parts.derailleur];
  const big = cassette[cassette.length - 1];
  const excess = (
    teeth: number,
    gap: number,
    scale: number,
    tilt: number,
    angle = cageAngle,
  ) => {
    const m = build(parts, scale, tilt);
    const guide = guideOf(m, moveMechanism(m, big.z).axle, angle);
    const pulleys = pitchRadius(teeth) + pitchRadius(pulleyTeeth[0]);
    return Math.hypot(guide.x, guide.y) - pulleys - gap - 2 * TOOTH;
  };
  // Its size does not depend on the bike, whose length turns the cage
  const { usual } = LAYOUTS[parts.derailleur];
  const size = (s: number) =>
    -excess(maxCog, maxCogGap, s, 0, usual ?? cageAngle);
  const scale = solve(size, 0.7, 2);
  const lowest = usual === undefined ? 0 : -0.15;
  const tilt = solve(
    (t) => excess(big.teeth, cogGap, scale, t),
    lowest,
    maxTilt,
  );
  // On the smallest cog, the moving body is the highest
  const room = (scale: number, tilt: number) => {
    const m = build(parts, scale, tilt);
    const { axle } = moveMechanism(m, cassette[0].z);
    const below = (x: number, y: number) =>
      (bb.y * (axle.x + x) - bb.x * (axle.y + y)) / Math.hypot(bb.x, bb.y);
    const body = tops.map((top) => {
      const { x, y } = turn({ x: top.x * scale, y: top.y * scale }, tilt);
      return below(x, y) - BELOW_STAY;
    });
    // The guide pulley may turn around the axle of the cage
    if (!m.offset && !m.side) {
      const tip = pitchRadius(pulleyTeeth[0]) + TOOTH;
      body.push(below(0, 0) - tip - PULLEY_BELOW_STAY);
    }
    return Math.min(...body);
  };
  if (room(scale, tilt) < 0) {
    const held = solve((t) => room(scale, t), lowest, tilt);
    return build(parts, scale, held);
  }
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
