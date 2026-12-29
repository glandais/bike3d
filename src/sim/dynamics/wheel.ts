import type { Params } from "./params.ts";

/**
 * Chainring or sprocket. Its teeth follow ISO 606: an arc under the roller (the
 * seat), then a convex arc (the flank) up to the tip. Both radii are half way
 * between the smallest and the largest tooth gaps. The angle of the seat depends
 * on the bike: see SEAT_ANGLE.
 */
export interface ToothedWheel {
  teeth: number;
  /** Radius of the pitch circle, m */
  radius: number;
  /** Angle between two seats */
  step: number;
  /** The centre of the seat is at this distance of the axis, m */
  seat: number;
  /** Clearance of the roller in its seat, m */
  play: number;
  /** Half of the angle of the seat */
  cosHalf: number;
  sinHalf: number;
  /** Centre of the flank, and its radius plus the one of a roller, m */
  flankX: number;
  flankY: number;
  flank: number;
  /** Distance to the axis of a roller on the tip of a tooth, m */
  tip: number;
  /** Limit between two gaps: tangent of half a step */
  tanHalfStep: number;
  /** A pulley: its teeth follow the chain, only its circle holds the rollers */
  smooth: boolean;
  /** Direction of the first seat, when the rotor is at 0 */
  phase: number;
  /** Direction of each seat */
  cos: Float64Array;
  sin: Float64Array;
}

/**
 * Angle of a seat, degrees, before the part which depends on the teeth: from 120
 * to 140 in the standard. The largest one holds a worn chain best: with the
 * middle one, a chain worn by 2% and 6 mm too long skips on a sprocket of 10
 * teeth. A derailleur keeps the chain tight, but around fewer teeth: there, with
 * the largest one, the rollers end up on the tips of a cog of 9 or 10 teeth when
 * the rider pushes hard, and the chain skips.
 */
export const SEAT_ANGLE = { fixed: 140, derailleur: 130 };

export function createWheel(
  teeth: number,
  p: Params,
  { phase = 0, smooth = false, seatAngle = SEAT_ANGLE.fixed } = {},
): ToothedWheel {
  const radius = p.pitch / (2 * Math.sin(Math.PI / teeth));
  const step = (2 * Math.PI) / teeth;
  const half = ((seatAngle - 90 / teeth) * Math.PI) / 360;
  const cosHalf = Math.cos(half);
  const sinHalf = Math.sin(half);
  const roller = 2 * p.rollerRadius;
  const flank =
    (0.12 * roller * (teeth + 2) + 0.008 * roller * (teeth * teeth + 180)) / 2;
  // A roller at the bottom of its seat is exactly on the pitch circle
  const seat = radius + p.seatPlay;
  const reach = p.rollerRadius + p.seatPlay + flank;
  return {
    teeth,
    radius,
    step,
    seat,
    play: p.seatPlay,
    cosHalf,
    sinHalf,
    flankX: seat - reach * cosHalf,
    flankY: reach * sinHalf,
    flank: flank + p.rollerRadius,
    tip: radius + p.toothHeight + p.rollerRadius,
    tanHalfStep: Math.tan(step / 2),
    smooth,
    phase,
    cos: Float64Array.from({ length: teeth }, (_, k) =>
      Math.cos(phase + k * step),
    ),
    sin: Float64Array.from({ length: teeth }, (_, k) =>
      Math.sin(phase + k * step),
    ),
  };
}

/**
 * Distance between a roller and the teeth. x: from the axis towards the seat,
 * y >= 0: sideways. Fills out with the distance (negative when the roller is
 * pressed), the normal pushing the roller away, and the curvature of the level
 * lines of the distance: positive in a hollow.
 */
export function toothGap(
  wheel: ToothedWheel,
  x: number,
  y: number,
  out: Float64Array,
): void {
  const wx = x - wheel.seat;
  if (y * wheel.cosHalf + wx * wheel.sinHalf < 0) {
    const d = Math.sqrt(wx * wx + y * y);
    out[0] = wheel.play - d;
    out[1] = -wx / d;
    out[2] = -y / d;
    out[3] = 1 / d;
    return;
  }
  const fx = x - wheel.flankX;
  const fy = y - wheel.flankY;
  const d = Math.sqrt(fx * fx + fy * fy);
  const r = Math.sqrt(x * x + y * y);
  const gap = d - wheel.flank;
  if (r - wheel.tip > gap) {
    out[0] = r - wheel.tip;
    out[1] = x / r;
    out[2] = y / r;
    out[3] = -1 / r;
  } else {
    out[0] = gap;
    out[1] = fx / d;
    out[2] = fy / d;
    out[3] = -1 / d;
  }
}
