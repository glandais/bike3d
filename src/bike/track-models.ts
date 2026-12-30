import type { RealTrackBike } from "../state.ts";
import { BIG_BLOCK_MODEL } from "./allcity/model.ts";
import { TIPO_PISTA_MODEL } from "./cinelli/model.ts";
import { LANGSTER_MODEL } from "./langster/model.ts";
import { BASE } from "./look/cockpit.ts";
import { createLookFrame } from "./look/frame.ts";
import { lookGeometry } from "./look/skins.ts";
import type { TrackModel } from "./metal/model.ts";
import { STEAMROLLER_MODEL } from "./surly/model.ts";
import { createTrackCockpit } from "./track-cockpit.ts";

/** Real track bikes, whose frame, seatpost and cockpit are drawn like theirs */
export const TRACK_MODELS: Record<RealTrackBike, TrackModel> = {
  "look-875": {
    geometry: lookGeometry,
    frame: createLookFrame,
    cockpit: (m, g, cockpit, parts) =>
      createTrackCockpit(m, g, cockpit, parts, BASE),
  },
  langster: LANGSTER_MODEL,
  "tipo-pista": TIPO_PISTA_MODEL,
  "big-block": BIG_BLOCK_MODEL,
  steamroller: STEAMROLLER_MODEL,
};
