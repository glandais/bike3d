import * as THREE from "three";
import { COCKPITS } from "../../cockpit.ts";
import { distance, headTubeTop } from "../../geometry.ts";
import { createCarbonFrame } from "../carbon/frame.ts";
import { type AeroPost, createAeroPost } from "../carbon/seatpost.ts";
import {
  type MouldedStem,
  barCenter,
  createMouldedStem,
  createStemBase,
  fitMoulded,
  stemFit,
} from "../carbon/stem.ts";
import { brand } from "../langster/artwork.ts";
import { clampPosition, createMetalSaddle } from "../metal/seat.ts";
import type { RoadModel } from "../road-model.ts";
import {
  barOutlets,
  createRoadCockpit,
  createStemHoses,
} from "../road-cockpit.ts";
import type { BarShape } from "../road/cockpit.ts";
import { POWER } from "../road/saddles.ts";
import { at, splined } from "../shapes.ts";
import { NAME, headLogo } from "./artwork.ts";
import { TARMAC } from "./shape.ts";

const BLACK = "#0b0b0c";

const { usual: USUAL } = COCKPITS["tarmac-sl8"];

const POST: AeroPost = {
  setback: 20,
  edges: [
    [-500, 26.2, 11, 10.5],
    [-72, 26.2, 11, 10.5],
    [-55, 26.6, 10.8, 10.8],
    [-33, 29, 10.4, 11.5],
    [-8, 39, 9.4, 13],
    [8, 46, 8.6, 13.5],
  ],
  exponent: 2.3,
  top: -3.6,
  clamp: "sides",
  material: "bareCarbon",
};

/** Shallow bend: 75 mm of reach, 125 mm of drop */
export const BAR: BarShape = {
  points: [
    [0, 0, 0],
    [0, 0, 60],
    [0, 0, 120],
    [3, 0, 160],
    [16, 0, 184],
    [34, -2, 197],
    [51, -6, 203],
    [66, -16, 205],
    [76, -31, 206],
    [82, -49, 207],
    [81, -68, 208],
    [73, -87, 209],
    [58, -104, 210],
    [38, -117, 211],
    [14, -126, 212],
    [-13, -132, 213],
    [-40, -137, 214],
  ],
  lever: [62, -13, 205],
  angle: 0,
  bare: [
    splined([0, 15.9], [0.42, 15.9], [0.85, 12.2]),
    splined([0, 15.9], [0.42, 15.9], [0.85, 12.2]),
  ],
  taped: 0.17,
  radius: splined([0, 14.2], [0.3, 13.2], [1, 12.6]),
};

/** Tarmac integrated stem, over the hoses which come from the bar */
const STEM: MouldedStem = {
  bar: [95, 20],
  pieces: [
    {
      outline: [
        [-16, 13],
        [12, 13],
        [19, 19],
        [60, 13.5],
        [88, 4],
        [92, 40],
        [72, 42.5],
        [22, 48],
        [-16, 47],
      ],
      round: [3, 4],
      width: [
        [-16, 18],
        [15, 18],
        [45, 16.5],
        [75, 18],
        [92, 21],
      ],
      material: "crank",
    },
    // Cover of the bolts of the steerer, over the first spacer
    {
      outline: [
        [-31.5, 10.5],
        [-10, 11.6],
        [-8, 43],
        [16, 44.5],
        [20, 49.5],
        [0, 50],
        [-24, 48.5],
      ],
      round: [2, 3.4],
      width: [
        [-32, 13],
        [-22, 17.5],
        [-10, 19.4],
        [20, 18.8],
      ],
      material: "molded",
    },
    {
      cover: true,
      outline: [
        [-32.5, 1],
        [36.5, 1],
        [26, 9.8],
        [12, 12.4],
        [-31.5, 9.8],
      ],
      round: [1, 1.6],
      width: [
        [-33, 14],
        [-20, 21.5],
        [0, 25],
        [14, 21],
        [30, 13],
        [37, 9],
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
    radius: 20.4,
    half: 22,
    tilt: -15,
    bolts: [21.5, 15.5],
    slot: [7, 3],
    material: "crank",
  },
};

/** Specialized Tarmac SL8 Expert of 2024, smoke with black markings */
export const TARMAC_MODEL: RoadModel = {
  finish: { metalness: 0.7, roughness: 0.46 },
  frame: (m, g, skins, caliper) =>
    createCarbonFrame(m, g, skins, caliper, {
      shape: TARMAC,
      bosses: { seat: [186, 250], down: [203, 267, 332] },
      gasket: { rear: 26.8, front: 13, width: 12, height: 4.5, tongue: 24 },
      marks: (
        frame,
        fork,
        { down, head, seat, stayTop, chainStay, blades },
      ) => {
        frame.sides(brand(BLACK), down, [150, 545], 40, { wrap: true });
        frame.front(headLogo(BLACK), head, 0.55 * head.length, [
          0.6 * head.length,
          32,
        ]);
        const top = seat.length - 8;
        // Smaller when the seat stays are close to the top tube
        const room = distance(g.j, stayTop) - 13;
        const size = THREE.MathUtils.clamp((room - 30) / 83, 0.4, 1);
        frame.sides(NAME, seat, [top - 30, top - 30 - 83 * size], 6.6 * size, {
          above: -11,
          left: "upside down",
        });
        frame.sides(brand(BLACK), chainStay, [62, 205], 12);
        const end = blades.length;
        fork.sides(brand(BLACK), blades, [end - 208, end - 34], 14);
      },
    }),
  seatpost: (m, rails, g) => createAeroPost(m, rails, g, POST),
  cockpit: (m, g, gps, cockpit, controls) => {
    const stem = fitMoulded(STEM, USUAL, cockpit);
    return createRoadCockpit(m, g, gps, cockpit, {
      bar: BAR,
      controls,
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
  saddlePosition: (rails, g) => clampPosition(rails, g, POST),
  braze: true,
  cables: (m, g, control, cockpit, single) => {
    const fit = stemFit(STEM, USUAL, cockpit);
    const bar = barCenter(g, fit(STEM.bar));
    return createStemHoses(
      m,
      g,
      barOutlets(cockpit, bar, BAR, USUAL),
      [barCenter(g, fit([59, 13.6])), barCenter(g, fit([50, 14.8]))],
      barCenter(g, fit([78, -1])),
      control,
      single,
    );
  },
};
