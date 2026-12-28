import type { RoadReport } from "../engine.ts";

/** What the computer measures */
type Measured = Pick<RoadReport, "crankSpeed" | "ratio" | "power" | "pose">;

/** What the GPS computer shows */
export interface RideValues {
  /** km/h */
  speed: number;
  /** rpm */
  cadence: number;
  /** Of the legs in the simulation, W */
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

  values(drive: Measured, wheelRadius: number): RideValues {
    const { crankSpeed, ratio } = drive;
    const { wheelSpeed } = drive.pose;
    const speed = (wheelSpeed * wheelRadius) / 1000;
    // Slower legs do not push: the freewheel turns
    const pushing = crankSpeed > 0 && crankSpeed * ratio > 0.97 * wheelSpeed;
    return {
      speed: speed * 3.6,
      cadence: Math.max(0, (crankSpeed * 30) / Math.PI),
      power: pushing ? Math.max(0, drive.power) : 0,
      distance: this.distance / 1000,
    };
  }
}
