import { usualCockpit, type Cockpit } from "./cockpit.ts";
import type { OtherParts } from "./parts.ts";
import { type RiderState, usualRider } from "./rider.ts";
import { usualSaddleHeight } from "./saddle.ts";
import type { RoadDrivetrain } from "./groupsets.ts";
import {
  DEFAULT_PARAMS,
  type BikeStyle,
  type GeometryParams,
} from "./geometry.ts";

/** Chainstay with the axle at the front and at the rear of the track ends, mm */
export interface AxleSlot {
  min: number;
  max: number;
}

export type RealTrackBike =
  | "look-875"
  | "langster"
  | "tipo-pista"
  | "big-block"
  | "steamroller";

export type RealRoadBike =
  | "tarmac-sl8"
  | "venge"
  | "scultura"
  | "teammachine"
  | "pacer";

/** What the frame and its cockpit look like; custom: the one of the style */
export type BikeModel = "custom" | RealTrackBike | RealRoadBike;

export interface BikeState {
  model: BikeModel;
  params: GeometryParams;
  cockpit: Cockpit;
  /** The parts which are not the ones of the frame at first */
  parts: OtherParts;
  /** The wanted one, mm: a long seat tube may keep the saddle higher */
  saddleHeight: number;
  paint: string;
  /** Name of the preset, empty once one of its dimensions is changed */
  preset: string;
}

export interface RoadState extends RoadDrivetrain {
  /** Gear: indexes from the smallest sprocket */
  ring: number;
  cog: number;
}

export interface State {
  style: BikeStyle;
  bikes: Record<BikeStyle, BikeState>;
  /** Of the track bike: the wheel slides there, the frame does not change */
  slot: AxleSlot;
  /** Teeth of the track bike */
  chainring: number;
  sprocket: number;
  links: number;
  /** Elongation of the chain, in % */
  wear: number;
  /** Drivetrain of the road bike */
  road: RoadState;
  rpm: number;
  /** The rider gives a power on a slope, instead of holding the cadence */
  byPower: boolean;
  /** W */
  power: number;
  /** Slope, in %: positive uphill */
  grade: number;
  /** The road bike shifts by itself, when the rider gives a power */
  autoShift: boolean;
  rider: RiderState;
  /** Speed of the time, in % */
  timeScale: number;
  paused: boolean;
  frame: boolean;
  wheels: boolean;
  debug: boolean;
  followPin: boolean;
}

export const createState = (style: BikeStyle = "track"): State => ({
  style,
  bikes: {
    track: {
      model: "custom",
      params: { ...DEFAULT_PARAMS.track },
      cockpit: usualCockpit("track", "custom"),
      parts: {},
      saddleHeight: usualSaddleHeight("track", "custom"),
      paint: "#0b5563",
      preset: "",
    },
    road: {
      model: "custom",
      params: { ...DEFAULT_PARAMS.road },
      cockpit: usualCockpit("road", "custom"),
      parts: {},
      saddleHeight: usualSaddleHeight("road", "custom"),
      paint: "#8a1c1c",
      preset: "",
    },
  },
  slot: { min: 392, max: 412 },
  chainring: 51,
  sprocket: 15,
  links: 98,
  wear: 0,
  road: {
    groupset: "shimano-105",
    rings: 0,
    cassette: "11-34",
    ring: 1,
    cog: 5,
  },
  rpm: 80,
  byPower: false,
  power: 200,
  grade: 0,
  autoShift: false,
  rider: usualRider(),
  timeScale: 100,
  paused: false,
  frame: true,
  wheels: true,
  debug: false,
  followPin: false,
});
