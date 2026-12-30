import { COCKPITS } from "../../cockpit.ts";
import { headTubeTop } from "../../geometry.ts";
import { createCarbonFrame } from "../carbon/frame.ts";
import {
  type MouldedStem,
  barCenter,
  createMouldedStem,
  createStemBase,
  fitMoulded,
  stemFit,
} from "../carbon/stem.ts";
import { rounded } from "../housings.ts";
import {
  type PostShape,
  type SaddleShape,
  clampPosition,
  createMetalSaddle,
  createPost,
} from "../metal/seat.ts";
import type { RoadModel } from "../road-model.ts";
import { barOutlets, createRoadCockpit } from "../road-cockpit.ts";
import type { BarShape } from "../road/cockpit.ts";
import { createCoverHoses } from "../road/hoses.ts";
import { barrel, box } from "../sculpt.ts";
import { at, splined } from "../shapes.ts";
import { BRAND, LOGO } from "./artwork.ts";
import { SCULTURA } from "./shape.ts";

const { usual: USUAL } = COCKPITS.scultura;

const POST: PostShape = {
  radius: 13.6,
  setback: 4,
  head: [
    [-28, -5],
    [-28, -13],
    [-13, -16],
    [-6, -26],
    [18, -30],
    [28, -20],
    [27, -8],
    [20, -4],
  ],
  top: -12,
  bolts: [
    { x: -21, from: 7, to: -16 },
    { x: 15, from: 7, to: -9, hidden: true },
  ],
  hinge: [17, -17],
  material: "bareCarbon",
  bolt: "steel",
};

const SADDLE: SaddleShape = {
  top: [
    [-113, 43],
    [-106, 42],
    [-80, 38.5],
    [-38, 36],
    [10, 38],
    [55, 41],
    [95, 43.5],
    [112, 41],
    [124, 37],
    [128, 34],
  ],
  bottom: [
    [-113, 37],
    [-90, 22],
    [-62, 5],
    [-42, 1],
    [-20, 6],
    [15, 19],
    [50, 26],
    [90, 30],
    [118, 30],
    [128, 31],
  ],
  width: [
    [-113, 34],
    [-100, 57],
    [-76, 71],
    [-45, 66],
    [-10, 45],
    [30, 28],
    [80, 20.5],
    [118, 17],
    [128, 12],
  ],
  rail: "crank",
};

export const BAR: BarShape = {
  points: [
    [0, 0, 0],
    [0, 0, 60],
    [0, 0, 120],
    [4, 0, 165],
    [20, 0, 187],
    [42, -1, 200],
    [61, -6, 205],
    [74, -18, 207],
    [80, -36, 208],
    [80, -54, 209],
    [75, -71, 210],
    [58, -93, 211],
    [29, -112, 213],
    [-4, -123, 214],
    [-35, -127, 215],
    [-64, -127, 216],
  ],
  lever: [68, -11, 206],
  angle: 0,
  bare: [
    splined([0, 15.9], [0.42, 15.9], [0.85, 13]),
    splined([0, 15.9], [0.42, 15.9], [0.85, 13]),
  ],
  taped: 0.14,
  radius: splined([0, 15.4], [0.4, 14.4], [1, 14]),
};

/** Radius of the foot of the stem: the hoses go in the cover ahead of it */
const ROUND = 18.6;

const STEM: MouldedStem = {
  bar: [102, 19],
  pieces: [
    {
      outline: [
        [-28.5, 11],
        [-22, 3.6],
        [24, 3.6],
        [23, 8],
        [29, 14.5],
        [38, 16],
        [74, 13],
        [92, 12],
        [123, 14],
        [127, 28],
        [118, 40],
        [100, 46.5],
        [20, 58],
        [-22, 60],
        [-28.5, 54],
      ],
      round: [2, 4.5],
      width: [
        [-29, 15],
        [-20, 18.5],
        [0, 20.5],
        [24, 18.5],
        [55, 17.5],
        [80, 21],
        [96, 25.5],
        [127, 24],
      ],
      material: "crank",
      holes: [
        // Round in front, under the extension
        (x, y, z) => Math.max(ROUND - Math.hypot(x, z), y - 13.6, 2 - x),
        box([-27, 35.5, 0], [17, 4.4, 60], 4),
        ...[46.5, 25.5].flatMap((y) =>
          [1, -1].map((s) =>
            barrel([-24, y, 11 * s], [-24, y, 60 * s], 2.8, 0.1),
          ),
        ),
      ],
    },
    // Cover of the headset, on the frame
    {
      cover: true,
      outline: [
        [-31, 0.3],
        [27, 0.3],
        [25, 4.6],
        [-27, 4.6],
      ],
      round: [1, 1.2],
      width: [
        [-32, 8],
        [-26, 14],
        [-14, 20],
        [0, 22.6],
        [12, 21],
        [22, 14.5],
        [28, 6],
      ],
      material: "molded",
    },
    // Cap of the steerer
    {
      outline: [
        [-23, 57],
        [13, 56],
        [20, 60],
        [-22, 61.8],
      ],
      round: [0.6, 1],
      width: [
        [-23, 11],
        [0, 14],
        [21, 12.5],
      ],
      material: "molded",
    },
  ],
  spacer: {
    base: 4,
    x: [-30, 18.6],
    width: [
      [-31, 8],
      [-26, 14],
      [-14, 18.4],
      [0, 18.8],
      [9, 16.4],
      [15, 11.2],
      [18, 5.4],
      [19, 1],
    ],
  },
  clamp: {
    radius: 20,
    half: 23,
    tilt: -80,
    bolts: [13, 15],
    material: "crank",
  },
};

/** From the bar to both sides of the foot of the stem, into its cover */
const createHoses: NonNullable<RoadModel["cables"]> = (
  m,
  g,
  control,
  cockpit,
  single,
) => {
  const fit = stemFit(STEM, USUAL, cockpit);
  const on = (x: number, y: number) => barCenter(g, fit([x, y]));
  const bar = on(...STEM.bar);
  return createCoverHoses(m, g, control, single, {
    outlets: barOutlets(cockpit, bar, BAR, USUAL),
    bar,
    holes: { brake: 0.44, shift: 0.92 },
    reach: 22.6,
    height: 4.2,
    solids: [
      rounded([on(20, 33), on(86, 29)], 17.5),
      rounded([barCenter(g, [0, 0]), on(0, 40)], ROUND),
    ],
  });
};

/** Merida Scultura Endurance of 2025, gold with black markings */
export const SCULTURA_MODEL: RoadModel = {
  finish: { metalness: 0.65, roughness: 0.42 },
  frame: (m, g, skins, caliper) =>
    createCarbonFrame(m, g, skins, caliper, {
      shape: SCULTURA,
      bosses: { seat: [182, 246], down: [219, 283] },
      gasket: { rear: 19, front: 15, width: 16.5, height: 2.6, tongue: 14 },
      marks: (frame, _, { down, head }) => {
        frame.sides(BRAND, down, [132, 494], 30.4, { above: -6.5 });
        frame.front(LOGO, head, 0.56 * head.length, [24]);
      },
    }),
  seatpost: (m, rails, g) => createPost(m, rails, g, POST),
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
      base: 4,
      cover: () => createStemBase(m, g, stem),
    });
  },
  saddle: (m) => createMetalSaddle(m, SADDLE),
  saddlePosition: (rails, g) => clampPosition(rails, g, POST),
  cables: createHoses,
  braze: true,
};
