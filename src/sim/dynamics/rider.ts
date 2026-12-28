import { RING } from "./drivetrain.ts";
import type { Params } from "./params.ts";

const clamp = (x: number, limit: number): number =>
  Math.max(-limit, Math.min(limit, x));

/**
 * Legs of the rider: they hold a cadence, with a limited torque. The speeds are
 * those of the crank and of the wheel.
 */
export class Rider {
  /** Torque on the crank, N m; positive when holding back the bike */
  torque = 0;
  /** Duration of a substep, s */
  h = 0;
  private readonly p: Params;
  /** Speed of the crank wanted now, rad/s: negative when going forward */
  private target = 0;
  /** Sum of the errors of speed, rad */
  private missing = 0;

  constructor(p: Params) {
    this.p = p;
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
  }

  /** Torque at a speed of the crank */
  push(crankSpeed: number): number {
    const { cadenceGain, cadenceIntegral, legTorque } = this.p;
    const wanted =
      cadenceGain * (this.target - crankSpeed) + cadenceIntegral * this.missing;
    this.torque = clamp(wanted, legTorque);
    return this.torque;
  }

  /** The torque is at its limit, whatever the speed */
  get saturated(): boolean {
    return Math.abs(this.torque) >= this.p.legTorque;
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

/** Largest torque of the rolling resistance on the rear wheel, N m */
export const rollingTorque = (p: Params): number =>
  p.rollingResistance * p.mass * p.gravity * p.wheelRadius;

/**
 * Rolling resistance: a friction. It is the torque which would stop the wheel,
 * within its limit, and it never turns the wheel by itself.
 */
export const rollingDrag = (p: Params, stopping: number): number =>
  clamp(stopping, rollingTorque(p));

/** Aerodynamic drag: torque on the rear wheel, N m */
export function aeroDrag(p: Params, wheelSpeed: number): number {
  const v = wheelSpeed * p.wheelRadius;
  return -0.5 * p.airDensity * p.dragArea * v * Math.abs(v) * p.wheelRadius;
}

/** Both drags on a wheel which turns: torque on it, N m */
export const roadDrag = (p: Params, wheelSpeed: number): number =>
  aeroDrag(p, wheelSpeed) - Math.sign(wheelSpeed) * rollingTorque(p);
