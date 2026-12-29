import type { BikeGeometry, BikeStyle } from "../geometry.ts";
import { type Language, setLanguage } from "../i18n/i18n.ts";
import type { ChainSetup, ChainStatus } from "./chain.ts";
import type { Effort } from "./effort.ts";
import { FixedDrive } from "./fixed.ts";
import type { DrivetrainPose } from "./pose.ts";
import { RoadDrive, type RearDerailleur } from "./road/drive.ts";
import type { RoadParts } from "./road/parts.ts";

export type TrackSetup = Omit<ChainSetup, "chainstay" | "bbDrop">;

/** What the page asks the simulation */
export type Order =
  | { do: "track"; geometry: BikeGeometry; setup: TrackSetup }
  | {
      do: "road";
      geometry: BikeGeometry;
      parts: RoadParts;
      ring: number;
      cog: number;
    }
  /**
   * At the speed to which the power leads; for a cadence, at its speed on the
   * road bike, and from a standstill on the track bike
   */
  | { do: "reset"; effort: Effort }
  | {
      do: "step";
      style: BikeStyle;
      /** Simulated time, s */
      dt: number;
      effort: Effort;
      /** Asks for the values of the debug overlay, in this language */
      debug: Language | null;
    };

/** What the page shows of the track bike */
export interface TrackReport {
  pose: DrivetrainPose;
  moving: boolean;
  status: ChainStatus;
  crankSpeed: number;
  power: number;
  stalled: boolean;
  upperTension: number;
  lowerTension: number;
  debug: string[];
}

/** What the page shows of the road bike */
export interface RoadReport {
  pose: DrivetrainPose;
  rear: RearDerailleur;
  frontZ: number;
  moving: boolean;
  /** Where the newest links are, as indexes from the smallest sprocket */
  ring: number;
  cog: number;
  ratio: number;
  crankSpeed: number;
  power: number;
  upperTension: number;
  lowerTension: number;
  slack: number;
  rubbing: boolean;
  stalled: boolean;
}

export interface Report {
  track?: TrackReport;
  road?: RoadReport;
  /** Of the wheel of the road bike during this step, forward, rad */
  turn: number;
}

/** Both drivetrains, moved by orders: in a worker, or in the page without it */
export class Engine {
  private readonly fixed = new FixedDrive();
  private readonly road = new RoadDrive();

  run(order: Order): Report {
    const { fixed, road } = this;
    switch (order.do) {
      case "track":
        fixed.configure(order.geometry, order.setup);
        return { track: this.track(false), turn: 0 };
      case "road":
        road.configure(order.geometry, order.parts, order.ring, order.cog);
        return { road: this.ridden(), turn: 0 };
      case "reset": {
        const { effort } = order;
        fixed.reset();
        if (typeof effort !== "number") fixed.launch(effort);
        road.reset();
        road.launch(effort);
        return { track: this.track(false), road: this.ridden(), turn: 0 };
      }
      case "step": {
        const { style, dt, effort, debug } = order;
        if (style === "track") {
          fixed.step(dt, effort);
          if (debug) setLanguage(debug);
          return { track: this.track(debug !== null), turn: 0 };
        }
        const { wheel } = road.pose;
        road.step(dt, effort);
        // The wheel turns clockwise
        return { road: this.ridden(), turn: wheel - road.pose.wheel };
      }
    }
  }

  private track(debug: boolean): TrackReport {
    const { pose, moving, status, upperTension, lowerTension } = this.fixed;
    const { crankSpeed, power, stalled } = this.fixed;
    return {
      pose: { ...pose },
      moving,
      status,
      crankSpeed,
      power,
      stalled,
      upperTension,
      lowerTension,
      debug: debug ? this.fixed.debugLines() : [],
    };
  }

  private ridden(): RoadReport {
    const { road } = this;
    return {
      pose: { ...road.pose },
      rear: { ...road.rear },
      frontZ: road.frontZ,
      moving: road.moving,
      ring: road.rings.newest,
      cog: road.cassette.newest,
      ratio: road.ratio,
      crankSpeed: road.crankSpeed,
      power: road.power,
      upperTension: road.upperTension,
      lowerTension: road.lowerTension,
      slack: road.slack,
      rubbing: road.rubbing,
      stalled: road.stalled,
    };
  }
}
