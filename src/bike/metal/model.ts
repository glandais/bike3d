import type * as THREE from "three";
import type { Cockpit } from "../../cockpit.ts";
import type { BikeGeometry, GeometryParams } from "../../geometry.ts";
import type { CockpitParts } from "../cockpit-parts.ts";
import type { Materials } from "../materials.ts";
import type { Skins } from "../road/skins.ts";

/** Look of a paint: metalness from a solid colour, 0, to a metallic one, 1 */
export interface Finish {
  metalness: number;
  roughness: number;
}

/** Parts of a real track bike, for the wheel at the rear of the track ends */
export interface TrackModel {
  /** Of the paint, when it is not the usual one */
  finish?: Finish;
  /** Thickness of the track ends, when it is not the usual one */
  trackEnd?: number;
  /** When the frame differs from the one of the published chart */
  geometry?: (params: GeometryParams, g: BikeGeometry) => BikeGeometry;
  /** travel: how far the axle can go forward, in mm */
  frame: (
    m: Materials,
    g: BikeGeometry,
    skins: Skins,
    travel: number,
  ) => THREE.Group;
  /** Pads of the rear brake, which follow the axle: how far it is forward */
  rearPads?: (
    m: Materials,
    g: BikeGeometry,
    travel: number,
    axle: number,
  ) => THREE.Group;
  /** The cockpit of the bike, or others which fit */
  cockpit: (
    m: Materials,
    g: BikeGeometry,
    cockpit: Cockpit,
    parts: CockpitParts,
  ) => THREE.Group;
  /** Brakes and their housings, which go to the bar */
  cables?: (
    m: Materials,
    g: BikeGeometry,
    travel: number,
    cockpit: Cockpit,
    parts: CockpitParts,
  ) => THREE.Group;
}
