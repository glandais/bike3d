import { along } from "../../geometry.ts";
import { addHeadsetCap, createMetalFrame } from "../metal/frame.ts";
import type { TrackModel } from "../metal/model.ts";
import { at, v3 } from "../shapes.ts";
import { createTrackCockpit } from "../track-cockpit.ts";
import { BRAND, DARK_EMBLEM, NAME, PATCHES } from "./artwork.ts";
import { TIPO_PISTA } from "./shape.ts";
import { POST, STEM } from "./parts.ts";

/** Cinelli Tipo Pista of 2018, silver with dark grey markings */
export const TIPO_PISTA_MODEL: TrackModel = {
  finish: { metalness: 0.62, roughness: 0.4 },
  frame: (m, g, skins, travel) =>
    createMetalFrame(m, g, skins, travel, {
      shape: TIPO_PISTA,
      post: POST.radius,
      headset: (group) =>
        addHeadsetCap(
          group,
          g,
          m,
          [
            [20.6, 0],
            [20.4, 4],
            [17.4, 13],
            [16.6, 20],
            [16.6, 24.4],
            [17.6, 25],
            [17.6, 31.4],
          ],
          21.6,
        ),
      bolts: { seat: [175, 240], down: [225, 289], material: "paint" },
      beads: { shape: { size: [3.2, 1.5], pitch: 3.2 }, ends: [3, 3] },
      brakeHole: [15, 22.6],
      marks: (frame, fork, { head, down, top, chainStays, seatStays }) => {
        frame.sides(BRAND, down, [168, 508], 37, { wrap: true });
        frame.sides(BRAND, chainStays[0], [39, 211], 19.6, { wrap: true });
        frame.sides(NAME, top, [70, 172], 6.4, { above: 7 });
        frame.front(DARK_EMBLEM, head, 0.42 * head.length, [24]);
        // All around the stays, a bit thinner at their top
        for (const limit of [undefined, -5]) {
          frame.sides(PATCHES, seatStays[0], [12, 295], 20, {
            limit,
            scale: (x) => 1 - (0.1 * x) / 283,
          });
        }
        const blade = (d: number) =>
          at(
            along(
              along(g.c, g.steerAxis, d),
              g.steerNormal,
              -3 +
                ((g.f.x - g.c.x) * g.steerNormal.x +
                  (g.f.y - g.c.y) * g.steerNormal.y +
                  3) *
                  ((d - 45) / 320),
            ),
          );
        const dir = blade(330).sub(blade(60)).normalize();
        const up = v3(-dir.y, dir.x);
        fork.both(DARK_EMBLEM, blade(66), up, [25]);
        // Inside of the blades, from the crown down
        fork.both(BRAND, blade(200), dir, [32, 262], "upside down", {
          limit: -20,
          scale: (x) => 0.92 - (0.42 * x) / 262,
        });
      },
    }),
  cockpit: (m, g, cockpit, parts) =>
    createTrackCockpit(m, g, cockpit, parts, STEM.base),
};
