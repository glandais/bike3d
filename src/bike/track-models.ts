import type { RealTrackBike } from "../state.ts";
import { BIG_BLOCK_MODEL } from "./allcity/model.ts";
import { TIPO_PISTA_MODEL } from "./cinelli/model.ts";
import { LANGSTER_MODEL } from "./langster/model.ts";
import { createLookCockpit } from "./look/cockpit.ts";
import { createLookFrame } from "./look/frame.ts";
import {
  createLookSaddle,
  createLookSeatpost,
  lookSaddlePosition,
} from "./look/seat.ts";
import { lookGeometry } from "./look/skins.ts";
import type { TrackModel } from "./metal/model.ts";
import { STEAMROLLER_MODEL } from "./surly/model.ts";

/** Real track bikes, whose frame, seatpost and cockpit are drawn like theirs */
export const TRACK_MODELS: Record<RealTrackBike, TrackModel> = {
  "look-875": {
    modern: true,
    geometry: lookGeometry,
    frame: createLookFrame,
    seatpost: createLookSeatpost,
    cockpit: createLookCockpit,
    saddle: createLookSaddle,
    saddlePosition: lookSaddlePosition,
  },
  langster: LANGSTER_MODEL,
  "tipo-pista": TIPO_PISTA_MODEL,
  "big-block": BIG_BLOCK_MODEL,
  steamroller: STEAMROLLER_MODEL,
};
