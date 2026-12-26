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

export interface BikeState {
  params: GeometryParams;
  /** Teeth */
  chainring: number;
  paint: string;
  /** Name of the preset, empty once its geometry is changed */
  preset: string;
}

export interface State {
  style: BikeStyle;
  bikes: Record<BikeStyle, BikeState>;
  /** Of the track bike: the wheel slides there, the frame does not change */
  slot: AxleSlot;
  /** Teeth of the fixed sprocket */
  sprocket: number;
  links: number;
  /** Elongation of the chain, in % */
  wear: number;
  /** Index in the road cassette */
  gear: number;
  rpm: number;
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
      params: { ...DEFAULT_PARAMS.track },
      chainring: 51,
      paint: "#0b5563",
      preset: "",
    },
    road: {
      params: { ...DEFAULT_PARAMS.road },
      chainring: 46,
      paint: "#8a1c1c",
      preset: "",
    },
  },
  slot: { min: 392, max: 412 },
  sprocket: 15,
  links: 98,
  wear: 0,
  gear: 5,
  rpm: 80,
  timeScale: 100,
  paused: false,
  frame: true,
  wheels: true,
  debug: false,
  followPin: false,
});
