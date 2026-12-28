import type { RoadDrive } from "./drive.ts";

/** Assumed: a rider of 75 kg and a bike of 8 kg, kg */
const MASS = 83;
/** Good road tires on tarmac */
const ROLLING = 0.004;
/** Hands on the hoods, m² */
const DRAG_AREA = 0.32;
/** At 15 °C, at sea level, kg/m³ */
const AIR = 1.225;
const GRAVITY = 9.81;
/** Of the drivetrain */
const EFFICIENCY = 0.97;

/** Power of the rider at a steady speed on the flat without wind, W; m/s */
export function flatPower(speed: number): number {
  const rolling = ROLLING * MASS * GRAVITY;
  const air = (AIR * DRAG_AREA * speed * speed) / 2;
  return ((rolling + air) * speed) / EFFICIENCY;
}

/** What the GPS computer shows */
export interface RideValues {
  /** km/h */
  speed: number;
  /** rpm */
  cadence: number;
  /** W */
  power: number;
  /** Since the start, km */
  distance: number;
}

/** The ride since the start */
export class Ride {
  /** m */
  private distance = 0;

  reset(): void {
    this.distance = 0;
  }

  /** turn: rotation of the wheel, rad; wheelRadius: mm */
  roll(turn: number, wheelRadius: number): void {
    this.distance += (turn * wheelRadius) / 1000;
  }

  values(drive: RoadDrive, wheelRadius: number): RideValues {
    const { crankSpeed, ratio } = drive;
    const { wheelSpeed } = drive.pose;
    const speed = (wheelSpeed * wheelRadius) / 1000;
    // Slower legs do not push: the freewheel turns
    const pushing = crankSpeed > 0 && crankSpeed * ratio > 0.97 * wheelSpeed;
    return {
      speed: speed * 3.6,
      cadence: Math.max(0, (crankSpeed * 30) / Math.PI),
      power: pushing ? flatPower(speed) : 0,
      distance: this.distance / 1000,
    };
  }
}
