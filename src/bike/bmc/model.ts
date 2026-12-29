import { COCKPITS } from "../../cockpit.ts";
import { headTubeTop } from "../../geometry.ts";
import { createCarbonFrame } from "../carbon/frame.ts";
import { type AeroPost, createAeroPost } from "../carbon/seatpost.ts";
import {
  type SaddleShape,
  clampPosition,
  createMetalSaddle,
} from "../metal/seat.ts";
import { createStem, fitStem } from "../metal/stem.ts";
import { createRoadCockpit } from "../road-cockpit.ts";
import type { RoadModel } from "../road-model.ts";
import { at, turned, v3 } from "../shapes.ts";
import { aligned } from "../tubes.ts";
import { BAND, BRAND, LINE } from "./artwork.ts";
import { BAR, STEM } from "./cockpit.ts";
import { createHoses } from "./hoses.ts";
import { TEAMMACHINE } from "./shape.ts";

/** D-shaped, with its head behind it */
const POST: AeroPost = {
  setback: 19.5,
  edges: [
    [-500, 10, 15.5, 13],
    [-60, 10, 15.5, 13],
    [0, 10, 15.5, 13],
  ],
  exponent: 2.4,
  head: {
    outline: [
      [-26, -7],
      [-24, -15],
      [12, -29],
      [21, -33],
      [41, -29],
      [42, -18],
      [36, -9],
      [26, -5],
    ],
    half: 12.4,
  },
  top: -7,
  clamp: { barrel: { radius: 9, y: -1, half: 25 }, bolts: [-14, 24] },
  material: "bareCarbon",
};

const SADDLE: SaddleShape = {
  top: [
    [-118, 40],
    [-100, 41.5],
    [-68, 40.5],
    [-20, 41],
    [30, 42],
    [80, 42.5],
    [118, 42],
    [136, 38.5],
    [145, 33],
  ],
  bottom: [
    [-118, 35],
    [-100, 28],
    [-58, 15],
    [-28, 10],
    [2, 17],
    [37, 26],
    [80, 28],
    [112, 25],
    [130, 23.5],
    [145, 27],
  ],
  width: [
    [-118, 36],
    [-105, 60],
    [-78, 71],
    [-45, 66],
    [-5, 46],
    [40, 29],
    [90, 21],
    [132, 17],
    [145, 11],
  ],
  rail: "crank",
};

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
  seatpost: (m, rails, g) => createAeroPost(m, rails, g, POST),
  cockpit: (m, g, gps, cockpit, controls) =>
    createRoadCockpit(m, g, gps, cockpit, {
      bar: BAR,
      controls,
      usual: COCKPITS.teammachine.usual,
      stem: () => createStem(m, g, fitStem(STEM, cockpit)),
      top: at(headTubeTop(g)),
      base: STEM.base,
    }),
  saddle: (m) => createMetalSaddle(m, SADDLE),
  saddlePosition: (rails, g) => clampPosition(rails, g, POST),
  braze: true,
  cables: createHoses,
};
