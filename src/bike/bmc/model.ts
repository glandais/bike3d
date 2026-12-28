import { headTubeTop } from "../../geometry.ts";
import { createCarbonFrame } from "../carbon/frame.ts";
import { addHoses, addTie } from "../carbon/hoses.ts";
import { type AeroPost, createAeroPost } from "../carbon/seatpost.ts";
import {
  type SaddleShape,
  clampPosition,
  createMetalSaddle,
} from "../metal/seat.ts";
import { type StemShape, createStem, tapered } from "../metal/stem.ts";
import type { RoadModel } from "../road-model.ts";
import { type BarShape, createHandlebar } from "../road/cockpit.ts";
import { DI2_HOOD } from "../road/hoods.ts";
import { Part, at, splined, turned, v3 } from "../shapes.ts";
import { aligned } from "../tubes.ts";
import { BAND, BRAND, LINE } from "./artwork.ts";
import { TEAMMACHINE } from "./shape.ts";

/** D-shaped, with its head behind it */
const POST: AeroPost = {
  height: 700,
  least: 95,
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
  barrel: { radius: 9, y: -1, half: 25 },
  bolts: [-14, 24],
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

const BAR: BarShape = {
  points: [
    [0, 0, 0],
    [0, 0, 60],
    [0, 0, 120],
    [4, 0, 165],
    [20, 0, 187],
    [44, -1, 200],
    [64, -7, 205],
    [78, -20, 207],
    [84, -38, 208],
    [83, -58, 209],
    [76, -78, 210],
    [57, -102, 211],
    [32, -119, 213],
    [4, -128, 214],
    [-16, -131, 215],
    [-36, -133, 216],
  ],
  lever: [71, -13, 206],
  angle: 0.13,
  hood: DI2_HOOD,
  bare: [
    splined([0, 15.9], [0.42, 15.9], [0.85, 13]),
    splined([0, 15.9], [0.42, 15.9], [0.85, 13]),
  ],
  taped: 0.16,
  radius: splined([0, 14.8], [0.4, 14.4], [1, 14.4]),
};

const STEM: StemShape = {
  length: 101,
  lean: 8,
  base: 7,
  half: 19.5,
  radius: 17,
  extension: tapered([15, 16], [15, 17.5], 7),
  face: 21,
  bolts: [21.5, 13.5],
};

/** BMC Teammachine SLR of 2023, cream with black markings */
export const TEAMMACHINE_MODEL: RoadModel = {
  finish: { metalness: 0.15, roughness: 0.42 },
  frame: (m, g, skins) =>
    createCarbonFrame(m, g, skins, {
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
        // Of the rear brake and the derailleurs, then of the front brake
        addHoses(part, m, g, [
          [
            [92, -6, 40],
            [80, -10, 34],
            [52, -18, 27],
            [20, -28, 28],
            [-18, -46, 29],
            [-48, -76, 27],
            [-72, -106, 17],
            [-82, -120, 6],
          ],
          [
            [98, -8, 50],
            [84, -15, 40],
            [54, -23, 32],
            [20, -33, 32],
            [-15, -51, 33],
            [-42, -80, 31],
            [-64, -110, 21],
            [-76, -126, 9],
          ],
          [
            [95, -8, -34],
            [84, -24, -31],
            [58, -58, -29],
            [40, -92, -29],
            [30, -128, -28],
            [22, -156, -26],
            [16, -170, -14],
          ],
        ]);
        addTie(part, m, g, [20, -30.5, 30], [-18, -48]);
      },
    }),
  seatpost: (m, p, g) => createAeroPost(m, p, g, POST),
  cockpit: (m, g, gps) => {
    const part = new Part();
    const { stem, bar: center } = createStem(m, g, STEM);
    const bar = createHandlebar(m, gps, BAR);
    bar.position.copy(center);
    part.add(stem, bar);
    return part;
  },
  saddle: (m) => createMetalSaddle(m, SADDLE),
  saddlePosition: (p, g) => clampPosition(p, g, POST),
  braze: true,
};
