import type { BikeGeometry } from "../geometry.ts";
import {
  TRACK_CHAIN_LINE,
  type ChainSetup,
  type ChainSimulator,
} from "./chain.ts";
import { KinematicChain } from "./legacy/index.ts";
import type { DrivetrainPose } from "./pose.ts";

/** Fixed gear: puts the simulated chain, which is in its own plane, on the bike */
export class FixedDrive {
  readonly pose: DrivetrainPose = {
    pins: new Float64Array(0),
    load: new Float64Array(0),
    crank: 0,
    sprocket: 0,
    wheel: 0,
    pulleys: [0, 0],
    wheelSpeed: 0,
  };
  private chain: ChainSimulator | null = null;
  /** Direction of the bottom bracket from the rear hub */
  private tilt = 0;

  configure(
    g: BikeGeometry,
    setup: Omit<ChainSetup, "chainstay" | "bbDrop">,
  ): void {
    const full = {
      ...setup,
      chainstay: Math.hypot(g.bb.x, g.bb.y),
      bbDrop: -g.bb.y,
    };
    this.tilt = Math.atan2(g.bb.y, g.bb.x);
    if (this.chain) this.chain.configure(full);
    else this.chain = new KinematicChain(full);
    this.place();
  }

  reset(): void {
    this.chain?.reset();
    this.place();
  }

  /** dt in seconds */
  step(dt: number, rpm: number): void {
    this.chain?.step(dt, rpm);
    this.place();
  }

  debugLines(): string[] {
    return this.chain?.debugLines() ?? [];
  }

  private place(): void {
    const { chain, pose, tilt } = this;
    if (!chain) return;
    const n = chain.load.length;
    if (pose.pins.length !== 3 * n) pose.pins = new Float64Array(3 * n);
    const cos = Math.cos(tilt);
    const sin = Math.sin(tilt);
    for (let i = 0; i < n; i++) {
      const x = chain.pins[2 * i];
      const y = chain.pins[2 * i + 1];
      pose.pins[3 * i] = x * cos - y * sin;
      pose.pins[3 * i + 1] = x * sin + y * cos;
      pose.pins[3 * i + 2] = TRACK_CHAIN_LINE;
    }
    pose.load = chain.load;
    pose.crank = chain.crankAngle + tilt;
    pose.sprocket = pose.wheel = chain.sprocketAngle + tilt;
    pose.wheelSpeed = chain.wheelSpeed;
  }
}
