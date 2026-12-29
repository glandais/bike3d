import type { Params } from "./dynamics/params.ts";

/** The rider gives a power, and the road decides of the speed */
export interface PowerEffort {
  /** W */
  power: number;
  /** Height by horizontal distance, positive uphill */
  grade: number;
}

/** What the rider does: holds a cadence on the flat, rpm, or gives a power */
export type Effort = number | PowerEffort;

/** The legs do not turn faster when they give a power, rpm (estimate) */
export const FASTEST_LEGS = 115;
/** Torque of the legs which hold back a fixed gear, N m (estimate) */
export const HOLDING_TORQUE = 60;
/** Smoothing of the power which is shown, s: a few turns of the cranks */
export const POWER_SMOOTHING = 1;

/** Weight along the slope: torque on the rear wheel, N m, against the ride */
export const slopeTorque = (p: Params, grade: number): number =>
  (p.mass * p.gravity * p.wheelRadius * grade) / Math.hypot(1, grade);

/** Largest torque of the rolling resistance on the rear wheel, N m */
export const rollingTorque = (p: Params): number =>
  p.rollingResistance * p.mass * p.gravity * p.wheelRadius;

/** Fastest wheel of the search, rad/s */
const FASTEST_WHEEL = 200;

/**
 * Speed of the wheel at which the bike settles, rad/s, without the friction of
 * the chain: 0 when the gear is too hard. ratio: turns of the wheel for a turn
 * of the cranks.
 */
export function steadyWheel(
  { power, grade }: PowerEffort,
  p: Params,
  ratio: number,
  freewheel: boolean,
): number {
  const constant = slopeTorque(p, grade) + rollingTorque(p);
  const air = 0.5 * p.airDensity * p.dragArea * p.wheelRadius ** 3;
  const resisting = (w: number) => constant + air * w * w;
  const settle = (given: number) => {
    let [low, high] = [0, FASTEST_WHEEL];
    for (let i = 0; i < 50; i++) {
      const middle = (low + high) / 2;
      if (resisting(middle) * middle <= given) low = middle;
      else high = middle;
    }
    return low;
  };
  const wheel = settle(power);
  if (resisting(wheel) * ratio > p.legTorque) return 0;
  const fastest = (FASTEST_LEGS * ratio * Math.PI) / 30;
  if (wheel <= fastest) return wheel;
  // The legs do not push any more: the slope does, or the bike slows down
  const held = freewheel ? 0 : HOLDING_TORQUE / ratio;
  return Math.max(fastest, Math.sqrt(Math.max(0, -constant - held) / air));
}
