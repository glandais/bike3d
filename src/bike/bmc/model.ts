import { headTubeTop } from "../../geometry.ts";
import { createCarbonFrame } from "../carbon/frame.ts";
import { seatSection } from "../carbon/skins.ts";
import { createStemPart } from "../cockpit-parts.ts";
import { createRoadCockpit } from "../road-cockpit.ts";
import type { RoadModel } from "../road-model.ts";
import { at, turned, v3 } from "../shapes.ts";
import { aligned } from "../tubes.ts";
import { BAND, BRAND, LINE } from "./artwork.ts";
import { STEM } from "./cockpit.ts";
import { EXITS, createHoses } from "./hoses.ts";
import { TEAMMACHINE } from "./shape.ts";

/** BMC Teammachine SLR of 2023, cream with black markings */
export const TEAMMACHINE_MODEL: RoadModel = {
  finish: { metalness: 0.15, roughness: 0.42 },
  frame: (m, g, skins, caliper) =>
    createCarbonFrame(m, g, skins, caliper, {
      shape: TEAMMACHINE,
      bosses: { seat: [200, 264], down: [200, 264] },
      gasket: {
        rear: 10.8,
        front: 16.6,
        width: 13.6,
        height: 0.8,
        tongue: 26,
        raise: -1,
      },
      marks: (frame, fork, { down, head, top, chainStay }) => {
        frame.sides(BRAND, down, [130, 487], 53);
        const up = at(g.steerAxis).negate();
        const middle = head.point(0.52, 0).axis;
        frame.print(BRAND, middle, [up, v3(0, 0, 1)], [15, 0.6 * head.length]);
        const { axis } = top.point(0.55, 0);
        frame.print(
          BAND,
          axis,
          [at(headTubeTop(g)).sub(at(g.j)).normalize(), v3(0, 0, -1)],
          [37.2, 0.7 * top.length],
          // As wide as the tube, wider and wider
          { scale: (x) => 0.86 + (0.4 * x) / top.length },
        );
        frame.sides(LINE, chainStay, [17, 40], 1.6, { above: -4 });
        const tip = at(g.f).addScaledVector(at(g.steerAxis), -21);
        fork.both(LINE, tip, at(g.steerNormal), [1.6, 15]);
      },
      more: (part) => {
        // Cone up to the stem
        const cone = turned(
          [
            [0, -0.5],
            [24, -0.5],
            [23.4, 1],
            [18, 4.6],
            [16.6, 7.2],
            [0, 7.2],
          ],
          { segments: 56, crease: 0.6 },
        );
        part.solid(
          aligned(cone, at(headTubeTop(g)), at(g.steerAxis).negate()),
          m.molded,
        );
      },
    }),
  cockpit: (m, g, gps, cockpit, controls, parts) =>
    createRoadCockpit(m, g, gps, cockpit, {
      parts,
      controls,
      stem: () =>
        createStemPart(m, g, cockpit, parts.stem, { base: STEM.base }),
      top: at(headTubeTop(g)),
      base: STEM.base,
      exits: EXITS,
    }),
  braze: (g, height) => seatSection(TEAMMACHINE, g, height),
  cables: createHoses,
};
