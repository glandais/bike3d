import type { BikeGeometry } from "../geometry.ts";
import { computeLookSkins } from "./look/skins.ts";
import { type Skins, computeSkins } from "./road/skins.ts";

export type { Skins } from "./road/skins.ts";

/** What the painted surfaces of a carbon bike depend on */
export interface SkinRequest {
  model: "road" | "look-875";
  geometry: BikeGeometry;
  /** Length of the track ends, on a track bike */
  travel: number;
}

export const skinsOf = ({ model, geometry, travel }: SkinRequest): Skins =>
  model === "road"
    ? computeSkins(geometry)
    : computeLookSkins(geometry, travel);

export const sameSkins = (a: SkinRequest, b: SkinRequest): boolean =>
  JSON.stringify(a) === JSON.stringify(b);
