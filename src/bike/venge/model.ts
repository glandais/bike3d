import { COCKPITS } from "../../cockpit.ts";
import { along, headTubeTop } from "../../geometry.ts";
import { createCarbonFrame } from "../carbon/frame.ts";
import { type AeroPost, createAeroPost } from "../carbon/seatpost.ts";
import {
  type MouldedStem,
  barCenter,
  createMouldedStem,
  createStemBase,
  fitMoulded,
} from "../carbon/stem.ts";
import { brand } from "../langster/artwork.ts";
import { clampPosition, createMetalSaddle } from "../metal/seat.ts";
import type { RoadModel } from "../road-model.ts";
import { createRoadCockpit } from "../road-cockpit.ts";
import type { BarShape } from "../road/cockpit.ts";
import { SRAM_HOOD } from "../road/hoods.ts";
import { POWER } from "../road/saddles.ts";
import { addSocketHead, at, splined, v3 } from "../shapes.ts";
import { headLogo } from "../tarmac/artwork.ts";
import { BRAND, NAME } from "./artwork.ts";
import { VENGE } from "./shape.ts";

const BLACK = "#101114";

const { usual: USUAL } = COCKPITS.venge;

const POST: AeroPost = {
  height: 700,
  least: 95,
  setback: 21,
  edges: [
    [-500, 39.5, 10.5, 10],
    [-40, 39.5, 10.5, 10],
    [-16, 40, 7, 11.5],
    [8, 41, 2, 13.5],
  ],
  exponent: 2.5,
  top: -3.6,
  barrel: { radius: 15, y: -3, half: 26.5 },
  bolts: [-17, 19],
  material: "bareCarbon",
};

/** S-Works Aerofly II: wide flat tops, then the usual shallow bend */
const BAR: BarShape = {
  points: [
    [0, 0, 0],
    [0, 0, 30],
    [-3, 3, 70],
    [-3, 4, 120],
    [2, 4, 165],
    [15, 3, 188],
    [34, 1, 201],
    [54, -2, 206],
    [71, -11, 208],
    [82, -26, 209],
    [87, -46, 210],
    [86, -70, 211],
    [77, -94, 212],
    [60, -114, 213],
    [37, -128, 214],
    [9, -137, 215],
    [-19, -141, 216],
    [-47, -143, 217],
  ],
  lever: [70, -7, 208],
  angle: 0,
  hood: SRAM_HOOD,
  bare: [
    splined([0, 15.9], [0.18, 16], [0.36, 23], [0.86, 22.5], [1, 14.5]),
    splined([0, 15.9], [0.18, 15.6], [0.36, 9.5], [0.86, 9], [1, 11.5]),
  ],
  taped: 0.335,
  radius: splined([0, 13.6], [0.3, 13.2], [1, 12.6]),
};

/** Venge stem, flush with the bar which it holds from below */
const STEM: MouldedStem = {
  bar: [106, 34],
  pieces: [
    {
      outline: [
        [1, 9],
        [36, 9],
        [43, 13],
        [70, 14],
        [92, 21],
        [122, 23],
        [124, 47],
        [108, 51],
        [20, 53],
        [1, 41],
      ],
      round: [3, 3.2],
      width: [
        [0, 21],
        [20, 20.5],
        [50, 18.5],
        [78, 22],
        [92, 26],
        [124, 26],
      ],
      material: "crank",
    },
    // Cover of the steerer
    {
      outline: [
        [-30, 9],
        [0.7, 9],
        [0.7, 41],
        [18, 52.6],
        [-16, 52.6],
        [-30, 40],
      ],
      round: [2, 2.4],
      width: [
        [-31, 14],
        [-18, 18],
        [0, 21],
        [20, 20.4],
      ],
      material: "molded",
    },
    {
      cover: true,
      outline: [
        [-32.5, 1],
        [39, 1],
        [33, 10],
        [-31, 10],
      ],
      round: [1, 1.6],
      width: [
        [-33, 5],
        [-30, 12],
        [-24, 17.5],
        [-12, 22.5],
        [4, 24],
        [18, 22],
        [28, 17.5],
        [35, 11],
        [40, 3],
      ],
      material: "molded",
    },
    // Fairings behind the bar
    {
      outline: [
        [72, 25],
        [94, 25],
        [94, 45],
        [72, 45],
      ],
      round: [3, 3],
      width: [
        [72, 21],
        [92, 46],
      ],
      material: "molded",
    },
  ],
  spacer: {
    base: 8.6,
    x: [-30, 23],
    width: [
      [-31, 8],
      [-26, 14],
      [-14, 19],
      [0, 20],
      [12, 18],
      [20, 12],
      [24, 5],
    ],
  },
  clamp: {
    radius: 21,
    half: 25,
    tilt: -86,
    bolts: [13.5, 16],
    material: "crank",
  },
};

/** S-Works Venge of 2020, silver white with black markings */
export const VENGE_MODEL: RoadModel = {
  finish: { metalness: 0.5, roughness: 0.42 },
  frame: (m, g, skins) =>
    createCarbonFrame(m, g, skins, {
      shape: VENGE,
      bosses: { seat: [190, 254], down: [203, 266, 330] },
      gasket: {
        rear: 40.6,
        front: 11.6,
        width: 11.2,
        height: 0.8,
        tongue: 34,
        raise: 1.6,
      },
      more: (part, { top }) => {
        const { axis, out } = top.point(31 / top.length, Math.PI / 2);
        const place = axis.addScaledVector(out, 1 + 1.2 / out.length());
        addSocketHead(part, place, out, [4.6, 2.4], [m.black, m.pit]);
      },
      marks: (frame, fork, { down, head, top, chainStay }) => {
        frame.sides(BRAND, down, [120, 520], 43);
        frame.front(headLogo(BLACK), head, 0.55 * head.length, [
          0.6 * head.length,
          30,
        ]);
        const { axis, out } = top.point(112 / top.length, Math.PI / 2);
        frame.print(
          NAME,
          axis.add(out),
          [at(headTubeTop(g)).sub(at(g.j)).normalize(), v3(0, 0, -1)],
          [13, 78],
        );
        frame.sides(brand(BLACK), chainStay, [66, 262], 14);
        const place = along(along(g.c, g.steerAxis, 58), g.steerNormal, 4);
        fork.both(headLogo(BLACK), at(place), at(g.steerNormal), [32]);
      },
    }),
  seatpost: (m, p, g) => createAeroPost(m, p, g, POST),
  cockpit: (m, g, gps, cockpit) => {
    const stem = fitMoulded(STEM, USUAL, cockpit);
    return createRoadCockpit(m, g, gps, cockpit, {
      bar: BAR,
      usual: USUAL,
      stem: () => ({
        stem: createMouldedStem(m, g, stem),
        bar: barCenter(g, stem.bar),
      }),
      top: at(headTubeTop(g)),
      base: 10,
      cover: () => createStemBase(m, g, stem),
    });
  },
  saddle: (m) => createMetalSaddle(m, POWER),
  saddlePosition: (p, g) => clampPosition(p, g, POST),
  braze: true,
};
