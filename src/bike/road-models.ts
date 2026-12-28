import type { RealRoadBike } from "../state.ts";
import type { RoadModel } from "./road-model.ts";
import { PACER_MODEL } from "./pacer/model.ts";
import { TEAMMACHINE_MODEL } from "./bmc/model.ts";
import { SCULTURA_MODEL } from "./merida/model.ts";
import { VENGE_MODEL } from "./venge/model.ts";
import { TARMAC_MODEL } from "./tarmac/model.ts";

/** Real road bikes, whose frame, seatpost and cockpit are drawn like theirs */
export const ROAD_MODELS: Record<RealRoadBike, RoadModel> = {
  "tarmac-sl8": TARMAC_MODEL,
  venge: VENGE_MODEL,
  scultura: SCULTURA_MODEL,
  teammachine: TEAMMACHINE_MODEL,
  pacer: PACER_MODEL,
};
