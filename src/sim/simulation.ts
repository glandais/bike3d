import type { BikeGeometry, BikeStyle } from "../geometry.ts";
import type { Language } from "../i18n/i18n.ts";
import {
  Engine,
  type Order,
  type Report,
  type RoadReport,
  type TrackReport,
  type TrackSetup,
} from "./engine.ts";
import type { Effort } from "./effort.ts";
import type { DrivetrainPose } from "./pose.ts";
import { RoadDrive } from "./road/drive.ts";
import type { Mechanism } from "./road/mechanism.ts";
import type { RoadParts } from "./road/parts.ts";

export interface Request {
  order: Order;
  /** Of the bike it is for */
  epoch: number;
}

export interface Answer {
  report: Report;
  epoch: number;
  step: boolean;
}

/** Steps which the worker may have to do: the next ones wait, and are merged */
const MOST_STEPS = 2;
/** Longest time which waits for the worker, s; the rest is lost */
const MAX_LATE = 0.1;

const still = (): DrivetrainPose => ({
  pins: new Float64Array(0),
  load: new Float64Array(0),
  crank: 0,
  sprocket: 0,
  wheel: 0,
  pulleys: [0, 0],
  wheelSpeed: 0,
});

/**
 * The simulation as the page sees it: orders go to a worker, which answers with
 * where everything is. The page draws the newest answer, one image late.
 */
export class Simulation {
  track: TrackReport = {
    pose: still(),
    moving: false,
    status: "ok",
    crankSpeed: 0,
    power: 0,
    stalled: false,
    upperTension: 0,
    lowerTension: 0,
    debug: [],
  };
  road: RoadReport = {
    pose: still(),
    rear: {
      z: 0,
      pivot: [0, 0, 0],
      axle: { x: 0, y: 0 },
      guide: { x: 0, y: 0 },
      tension: { x: 0, y: 0 },
      cageAngle: 0,
    },
    frontZ: 0,
    moving: false,
    ring: 0,
    cog: 0,
    ratio: 1,
    crankSpeed: 0,
    power: 0,
    upperTension: 0,
    lowerTension: 0,
    slack: 0,
    rubbing: false,
    stalled: false,
  };
  /** Only sizes the parts of the road bike, at once: it does not move */
  private readonly sized = new RoadDrive();
  private worker: Worker | null = null;
  /** Without a worker */
  private engine: Engine | null = null;
  /** The last ones which set each bike, for another engine */
  private readonly setups = new Map<string, Order>();
  private epoch = 0;
  private steps = 0;
  /** Not asked yet, s */
  private late = 0;
  private turned = 0;

  constructor() {
    try {
      this.worker = new Worker(new URL("./engine-worker.ts", import.meta.url), {
        type: "module",
      });
      this.worker.onmessage = ({ data }: MessageEvent<Answer>) => {
        if (data.step) this.steps--;
        if (data.epoch === this.epoch) this.accept(data.report);
      };
      this.worker.onerror = () => this.replaceWorker();
    } catch {
      this.engine = new Engine();
    }
  }

  /** Links of the chain of the road bike */
  get links(): number {
    return this.sized.links;
  }

  /** Rear derailleur of the road bike */
  get mechanism(): Mechanism {
    return this.sized.mechanism;
  }

  configureTrack(geometry: BikeGeometry, setup: TrackSetup): void {
    this.send({ do: "track", geometry, setup });
  }

  configureRoad(
    geometry: BikeGeometry,
    parts: RoadParts,
    ring: number,
    cog: number,
  ): void {
    const { sized } = this;
    if (sized.setup(geometry, parts, ring, cog)) {
      // The gear of the previous bike may not exist on this one
      this.epoch++;
      this.road = { ...this.road, ring: sized.ring, cog: sized.cog };
    }
    this.send({ do: "road", geometry, parts, ring, cog });
  }

  /** Starts again: see the order */
  reset(effort: Effort): void {
    this.epoch++;
    this.late = this.turned = 0;
    this.send({ do: "reset", effort });
  }

  /** dt: simulated time, s; debug: language of the values of the overlay */
  step(
    style: BikeStyle,
    dt: number,
    effort: Effort,
    debug: Language | null,
  ): void {
    this.late = Math.min(this.late + dt, MAX_LATE);
    if (this.steps >= MOST_STEPS) return;
    if (this.worker) this.steps++;
    this.send({ do: "step", style, dt: this.late, effort, debug });
    this.late = 0;
  }

  /** Turn of the wheel of the road bike since the last call, rad */
  takeTurn(): number {
    const { turned } = this;
    this.turned = 0;
    return turned;
  }

  private send(order: Order): void {
    if (order.do !== "step") {
      // The last one stays the last
      this.setups.delete(order.do);
      this.setups.set(order.do, order);
    }
    if (this.engine) this.accept(this.engine.run(order));
    else this.worker?.postMessage({ order, epoch: this.epoch } as Request);
  }

  private accept({ track, road, turn }: Report): void {
    if (track) this.track = track;
    if (road) this.road = road;
    this.turned += turn;
  }

  /** The page computes by itself, from a standstill */
  private replaceWorker(): void {
    if (!this.worker) return;
    this.worker.terminate();
    this.worker = null;
    this.steps = 0;
    this.engine = new Engine();
    for (const order of this.setups.values()) {
      this.accept(this.engine.run(order));
    }
  }
}
