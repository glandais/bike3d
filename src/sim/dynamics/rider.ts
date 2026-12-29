import {
  FASTEST_LEGS,
  HOLDING_TORQUE,
  rollingTorque,
  slopeTorque,
  type Effort,
} from "../effort.ts";
import { RING } from "./drivetrain.ts";
import type { Params } from "./params.ts";

/** Torque of the brakes which hold a stopped bike on a slope, N m (estimate) */
const BRAKES = 150;
/** The bike is stopped below this speed of the wheel, rad/s */
const STOPPED = 0.01;
/** Part of the torque of the legs which is sure to reach the wheel */
const SURE = 0.96;
/** The legs rest above their fastest cadence, and push again below it */
const REST_ABOVE = 1.03;
const PUSH_BELOW = 0.97;

const clamp = (x: number, limit: number): number =>
  Math.max(-limit, Math.min(limit, x));

/**
 * Legs of the rider: they hold a cadence, with a limited torque. When they give
 * a power, this cadence is their fastest one, and the power limits the torque
 * below it. The speeds are those of the crank and of the wheel.
 */
export class Rider {
  /** Torque on the crank, N m; positive when holding back the bike */
  torque = 0;
  /** Duration of a substep, s */
  h = 0;
  /** Slope of the road: height by horizontal distance, positive uphill */
  grade = 0;
  /** Torque of the brakes on the rear wheel, N m */
  brakes = 0;
  /** Power which is asked, W, or null for a cadence */
  private power: number | null = null;
  /** The bike is too fast for the legs, which rest */
  private resting = false;
  /** Strongest torques now, forward and backward, N m */
  private strength: number;
  private holding: number;
  private readonly p: Params;
  /** Speed of the crank wanted now, rad/s: negative when going forward */
  private target = 0;
  /** Sum of the errors of speed, rad */
  private missing = 0;

  constructor(p: Params) {
    this.p = p;
    this.strength = this.holding = p.legTorque;
  }

  /** The gear is too hard for the slope: the bike is stopped */
  get stalled(): boolean {
    return this.brakes > 0 && this.power !== null && this.power > 0;
  }

  /**
   * Takes in what is asked, before each substep. Returns the cadence to follow,
   * rpm. ratio: turns of the wheel for a turn of the cranks; wheelSpeed: rad/s,
   * negative when going forward.
   */
  heed(
    effort: Effort,
    ratio: number,
    wheelSpeed: number,
    freewheel: boolean,
  ): number {
    const { p } = this;
    if (typeof effort === "number") {
      this.power = null;
      this.grade = this.brakes = 0;
      this.resting = false;
      return effort;
    }
    const { power, grade } = effort;
    this.power = power;
    this.grade = grade;
    const available = power > 0 ? (SURE * p.legTorque) / ratio : 0;
    const needed = slopeTorque(p, grade) + rollingTorque(p);
    const stuck = needed > available && wheelSpeed > -STOPPED;
    this.brakes = stuck ? BRAKES : 0;
    const cadence = (-wheelSpeed * 30) / Math.PI / ratio;
    const limit = this.resting ? PUSH_BELOW : REST_ABOVE;
    this.resting =
      stuck || (freewheel && (power <= 0 || cadence > limit * FASTEST_LEGS));
    return this.resting ? 0 : FASTEST_LEGS;
  }

  rest(): void {
    this.torque = this.target = this.missing = 0;
  }

  /** At rest, the legs hold the crank with this torque */
  hold(torque: number): void {
    const { legTorque, cadenceIntegral } = this.p;
    this.torque = clamp(torque, legTorque);
    this.target = 0;
    this.missing = this.torque / cadenceIntegral;
  }

  /** The legs already turn at this speed of the crank */
  start(crankSpeed: number): void {
    this.target = crankSpeed;
  }

  /** The legs do not change of speed at once, nor run away from the crank */
  follow(rpm: number, speeds: Float64Array): void {
    const { h } = this;
    const crankSpeed = speeds[RING];
    const { cadenceSlew, legTorque, cadenceGain } = this.p;
    const wanted = (-rpm * 2 * Math.PI) / 60;
    this.target += clamp(wanted - this.target, cadenceSlew * h);
    const lead = (1.5 * legTorque) / cadenceGain;
    this.target = crankSpeed + clamp(this.target - crankSpeed, lead);
    this.strength = this.holding = legTorque;
    // Legs which rest only stop the cranks
    if (this.power === null || this.resting) return;
    // Standing still, a power would be an infinite torque
    const turning = Math.max(1e-3, -crankSpeed);
    this.strength = Math.min(legTorque, this.power / turning);
    this.holding = Math.min(legTorque, HOLDING_TORQUE);
  }

  /** Torque at a speed of the crank */
  push(crankSpeed: number): number {
    const { cadenceGain, cadenceIntegral } = this.p;
    const wanted =
      cadenceGain * (this.target - crankSpeed) + cadenceIntegral * this.missing;
    this.torque = Math.max(-this.strength, Math.min(this.holding, wanted));
    return this.torque;
  }

  /** The torque is at its limit, whatever the speed */
  get saturated(): boolean {
    return this.torque <= -this.strength || this.torque >= this.holding;
  }

  /** End of a substep */
  learn(speeds: Float64Array): void {
    if (this.saturated) return;
    const crankSpeed = speeds[RING];
    const { legTorque, cadenceIntegral } = this.p;
    this.missing = clamp(
      this.missing + this.h * (this.target - crankSpeed),
      legTorque / cadenceIntegral,
    );
  }
}

/**
 * Rolling resistance and brakes: frictions. It is the torque which would stop
 * the wheel, within its limit, and it never turns the wheel by itself.
 */
export const rollingDrag = (
  p: Params,
  stopping: number,
  brakes: number,
): number => clamp(stopping, rollingTorque(p) + brakes);

/** Aerodynamic drag: torque on the rear wheel, N m */
export function aeroDrag(p: Params, wheelSpeed: number): number {
  const v = wheelSpeed * p.wheelRadius;
  return -0.5 * p.airDensity * p.dragArea * v * Math.abs(v) * p.wheelRadius;
}

/** Both drags on a wheel which turns: torque on it, N m */
export const roadDrag = (p: Params, wheelSpeed: number): number =>
  aeroDrag(p, wheelSpeed) - Math.sign(wheelSpeed) * rollingTorque(p);
