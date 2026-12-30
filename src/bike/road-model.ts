import type * as THREE from "three";
import type { Cockpit } from "../cockpit.ts";
import type { BikeGeometry } from "../geometry.ts";
import type { RoadParts } from "../sim/road/parts.ts";
import type { CockpitParts } from "./cockpit-parts.ts";
import type { Materials } from "./materials.ts";
import type { Finish } from "./metal/model.ts";
import type { CaliperName } from "./road/calipers.ts";
import type { Port } from "./road/derailleurs.ts";
import type { GpsScreen } from "./road/gps-screen.ts";
import type { SeatSection } from "./road/hanger.ts";
import type { Controls } from "./road/hoods.ts";
import type { Skins } from "./road/skins.ts";

export type Control = RoadParts["control"];

/** Parts of a real road bike */
export interface RoadModel {
  /** Of the paint, when it is not the usual one */
  finish?: Finish;
  /** With its fork, and the disc brakes of the groupset */
  frame: (
    m: Materials,
    g: BikeGeometry,
    skins: Skins,
    caliper: CaliperName,
  ) => THREE.Object3D;
  cockpit: (
    m: Materials,
    g: BikeGeometry,
    gps: GpsScreen,
    cockpit: Cockpit,
    controls: Controls,
    parts: CockpitParts,
  ) => THREE.Object3D;
  /**
   * Housings and hoses which are seen, with the brakes on the rims. A one-piece
   * cockpit hides them all.
   */
  cables?: (
    m: Materials,
    g: BikeGeometry,
    control: Control,
    cockpit: Cockpit,
    /** Without a front derailleur, it has no housing */
    single: boolean,
    parts: CockpitParts,
  ) => THREE.Object3D;
  /**
   * The front derailleur is on a hanger of the frame, not on a clamp: seat tube
   * around a height above the bottom bracket
   */
  braze?: (g: BikeGeometry, height: number) => SeatSection;
  /** Radius of the seat tube in this clamp, when it is not the usual one */
  seatTube?: number;
  /** Brakes on the rims: there are no discs on the wheels */
  rimBrakes?: boolean;
  /** Where the housing of the rear derailleur starts, from the rear axle */
  port?: (g: BikeGeometry, control: Control) => Port;
  /**
   * Where the cable of the front derailleur comes from, from the bottom
   * bracket, when it is not inside of the seat tube
   */
  frontWire?: (g: BikeGeometry) => THREE.Vector3;
}
