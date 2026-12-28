import type * as THREE from "three";
import type { BikeGeometry, GeometryParams, Point } from "../geometry.ts";
import type { Materials } from "./materials.ts";
import type { Finish } from "./metal/model.ts";
import type { GpsScreen } from "./road/gps-screen.ts";
import type { Skins } from "./road/skins.ts";

/** Parts of a real road bike */
export interface RoadModel {
  /** Of the paint, when it is not the usual one */
  finish?: Finish;
  /** With its fork */
  frame: (m: Materials, g: BikeGeometry, skins: Skins) => THREE.Object3D;
  seatpost: (
    m: Materials,
    p: GeometryParams,
    g: BikeGeometry,
  ) => THREE.Object3D;
  cockpit: (m: Materials, g: BikeGeometry, gps: GpsScreen) => THREE.Object3D;
  saddle: (m: Materials) => THREE.Object3D;
  saddlePosition: (p: GeometryParams, g: BikeGeometry) => Point;
  /** The front derailleur is on a hanger of the frame, not on a clamp */
  braze?: boolean;
}
