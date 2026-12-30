/*
 * How the feet of a rider lean while they pedal. Moderate, as most riders do:
 * the toes are always a bit down, the least when the foot pushes, just after
 * the crank points forward, and the most when it comes back up
 */

const { PI, cos } = Math;

/** Toes down on average, and how much it changes, radians */
const MEAN = (15 * PI) / 180;
const SWING = (12 * PI) / 180;
/** After the top of the turn, when the foot is the closest to level */
const LEVEL = (100 * PI) / 180;

/**
 * Angle of a pedal from the horizontal, negative when the toes are down.
 * crank: angle of its arm, from the front and towards the top, radians
 */
export function footAngle(crank: number): number {
  const afterTop = PI / 2 - crank;
  return SWING * cos(afterTop - LEVEL) - MEAN;
}
