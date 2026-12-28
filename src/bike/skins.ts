import type { BikeGeometry } from "../geometry.ts";
import type { BikeModel } from "../state.ts";
import { BIG_BLOCK } from "./allcity/shape.ts";
import { TIPO_PISTA } from "./cinelli/shape.ts";
import { LANGSTER } from "./langster/shape.ts";
import { computeLookSkins } from "./look/skins.ts";
import { type MetalShape, computeMetalSkins } from "./metal/skins.ts";
import { type Skins, computeSkins } from "./road/skins.ts";
import { STEAMROLLER } from "./surly/shape.ts";

export type { Skins } from "./road/skins.ts";

/** What the painted surfaces of a bike depend on */
export interface SkinRequest {
  model: "road" | Exclude<BikeModel, "custom">;
  geometry: BikeGeometry;
  /** Length of the track ends, on a track bike */
  travel: number;
}

const METAL: Record<
  Exclude<SkinRequest["model"], "road" | "look-875">,
  MetalShape
> = {
  langster: LANGSTER,
  "tipo-pista": TIPO_PISTA,
  "big-block": BIG_BLOCK,
  steamroller: STEAMROLLER,
};

export function skinsOf({ model, geometry, travel }: SkinRequest): Skins {
  if (model === "road") return computeSkins(geometry);
  if (model === "look-875") return computeLookSkins(geometry, travel);
  return computeMetalSkins(METAL[model], geometry, travel);
}

export const sameSkins = (a: SkinRequest, b: SkinRequest): boolean =>
  JSON.stringify(a) === JSON.stringify(b);
