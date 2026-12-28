import type { BikeGeometry } from "../geometry.ts";
import type { RealRoadBike, RealTrackBike } from "../state.ts";
import { BIG_BLOCK } from "./allcity/shape.ts";
import { TEAMMACHINE } from "./bmc/shape.ts";
import { type CarbonShape, computeCarbonSkins } from "./carbon/skins.ts";
import { TIPO_PISTA } from "./cinelli/shape.ts";
import { LANGSTER } from "./langster/shape.ts";
import { computeLookSkins } from "./look/skins.ts";
import { SCULTURA } from "./merida/shape.ts";
import { type MetalShape, computeMetalSkins } from "./metal/skins.ts";
import { type Skins, computeSkins } from "./road/skins.ts";
import { PACER } from "./pacer/shape.ts";
import { STEAMROLLER } from "./surly/shape.ts";
import { TARMAC } from "./tarmac/shape.ts";
import { VENGE } from "./venge/shape.ts";

export type { Skins } from "./road/skins.ts";

/** What the painted surfaces of a bike depend on */
export interface SkinRequest {
  model: "road" | RealTrackBike | RealRoadBike;
  geometry: BikeGeometry;
  /** Length of the track ends, on a track bike */
  travel: number;
}

const METAL: Record<Exclude<RealTrackBike, "look-875"> | "pacer", MetalShape> =
  {
    langster: LANGSTER,
    "tipo-pista": TIPO_PISTA,
    "big-block": BIG_BLOCK,
    steamroller: STEAMROLLER,
    pacer: PACER,
  };

const CARBON: Record<Exclude<RealRoadBike, "pacer">, CarbonShape> = {
  "tarmac-sl8": TARMAC,
  venge: VENGE,
  scultura: SCULTURA,
  teammachine: TEAMMACHINE,
};

export function skinsOf({ model, geometry, travel }: SkinRequest): Skins {
  if (model === "road") return computeSkins(geometry);
  if (model === "look-875") return computeLookSkins(geometry, travel);
  if (model in CARBON) {
    return computeCarbonSkins(CARBON[model as keyof typeof CARBON], geometry);
  }
  return computeMetalSkins(
    METAL[model as keyof typeof METAL],
    geometry,
    travel,
  );
}

export const sameSkins = (a: SkinRequest, b: SkinRequest): boolean =>
  JSON.stringify(a) === JSON.stringify(b);
