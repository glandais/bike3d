import type { BikeGeometry } from "../geometry.ts";
import {
  TRACK_CHAIN_LINE,
  type ChainSetup,
  type ChainSimulator,
  type ChainStatus,
} from "./chain.ts";
import { DynamicChain, warmUp } from "./dynamics/index.ts";
import type { Effort, PowerEffort } from "./effort.ts";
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
    else {
      warmUp(full);
      this.chain = new DynamicChain(full);
    }
    this.place();
  }

  reset(): void {
    this.chain?.reset();
    this.place();
  }

  /** Rides at once at the speed to which a power leads */
  launch(effort: PowerEffort): void {
    this.chain?.launch(effort);
    this.place();
  }

  /** dt in seconds */
  step(dt: number, effort: Effort): void {
    this.chain?.step(dt, effort);
    this.place();
  }

  get status(): ChainStatus {
    return this.chain?.status ?? "ok";
  }

  /** Tensions of the runs of the chain, N */
  get upperTension(): number {
    return this.chain?.upperTension ?? 0;
  }

  get lowerTension(): number {
    return this.chain?.lowerTension ?? 0;
  }

  /** The run which pulls, and the other one, N */
  get tightTension(): number {
    return this.chain?.tightTension ?? 0;
  }

  get slackTension(): number {
    return this.chain?.slackTension ?? 0;
  }

  /** rad/s, positive when going forward */
  get crankSpeed(): number {
    return this.chain?.crankSpeed ?? 0;
  }

  /** Of the legs, W: negative when they hold back the bike */
  get power(): number {
    return this.chain?.power ?? 0;
  }

  /** The gear is too hard for the slope: the bike is stopped */
  get stalled(): boolean {
    return this.chain?.stalled ?? false;
  }

  /** Even without pedalling: the bike slows down, the chain swings */
  get moving(): boolean {
    return this.chain?.moving ?? false;
  }

  /** Simulated time since the last reset, s */
  get time(): number {
    return this.chain?.time ?? 0;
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
