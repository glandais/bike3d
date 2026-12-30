import { addHeadsetCap, createMetalFrame } from "../metal/frame.ts";
import type { TrackModel } from "../metal/model.ts";
import { createTrackCockpit } from "../track-cockpit.ts";
import { BRAND, LOGO, NAME } from "./artwork.ts";
import { LANGSTER } from "./shape.ts";
import { POST, STEM } from "./parts.ts";

/** Specialized Langster of 2016, red with white markings */
export const LANGSTER_MODEL: TrackModel = {
  frame: (m, g, skins, travel) =>
    createMetalFrame(m, g, skins, travel, {
      shape: LANGSTER,
      post: POST.radius,
      headset: (group) =>
        addHeadsetCap(group, g, m, [
          [21.2, 0],
          [21, 3],
          [18.6, 10],
          [17.4, 17],
          [17.2, 23.6],
          [16.9, 24],
          [16.9, 24.6],
          [17.4, 25],
          [17.4, 26.5],
        ]),
      bolts: { seat: [165, 230], down: [218, 282], material: "black" },
      marks: (frame, _fork, { down, head, seat }) => {
        frame.sides(BRAND, down, [118, 547], 45.5, {
          above: -3,
          wrap: true,
        });
        frame.front(LOGO, head, 38, [27, 18]);
        const top = seat.length;
        frame.sides(NAME, seat, [top - 88, top - 232], 11.8);
      },
    }),
  cockpit: (m, g, cockpit, parts) =>
    createTrackCockpit(m, g, cockpit, parts, STEM.base),
};
