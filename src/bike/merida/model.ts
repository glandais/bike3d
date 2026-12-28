import { createCarbonFrame } from "../carbon/frame.ts";
import {
  type MouldedStem,
  barCenter,
  createMouldedStem,
} from "../carbon/stem.ts";
import {
  type PostShape,
  type SaddleShape,
  clampPosition,
  createMetalSaddle,
  createPost,
} from "../metal/seat.ts";
import type { RoadModel } from "../road-model.ts";
import { type BarShape, createHandlebar } from "../road/cockpit.ts";
import { DI2_HOOD } from "../road/hoods.ts";
import { barrel, box } from "../sculpt.ts";
import { Part, splined } from "../shapes.ts";
import { BRAND, LOGO } from "./artwork.ts";
import { SCULTURA } from "./shape.ts";

const POST: PostShape = {
  radius: 13.6,
  height: 700,
  least: 95,
  setback: 4,
  head: [
    [-34, -3],
    [-33, -8],
    [-9, -26],
    [17, -24],
    [32, -9],
    [31, -4],
  ],
  top: -9,
  bolts: [
    { x: -24, from: -19, to: 9 },
    { x: 24, from: -18, to: 9 },
  ],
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

const BAR: BarShape = {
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
  hood: DI2_HOOD,
  bare: [
    splined([0, 15.9], [0.42, 15.9], [0.85, 13]),
    splined([0, 15.9], [0.42, 15.9], [0.85, 13]),
  ],
  taped: 0.14,
  radius: splined([0, 15.4], [0.4, 14.4], [1, 14]),
};

/** The hoses go along the stem, then into the head tube */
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
  clamp: {
    radius: 20,
    half: 23,
    tilt: -80,
    bolts: [13, 15],
    material: "crank",
  },
};

/** Merida Scultura Endurance of 2025, gold with black markings */
export const SCULTURA_MODEL: RoadModel = {
  finish: { metalness: 0.65, roughness: 0.42 },
  frame: (m, g, skins) =>
    createCarbonFrame(m, g, skins, {
      shape: SCULTURA,
      bosses: { seat: [182, 246], down: [219, 283] },
      gasket: { rear: 19, front: 15, width: 16.5, height: 2.6, tongue: 14 },
      marks: (frame, _, { down, head }) => {
        frame.sides(BRAND, down, [132, 494], 30.4, { above: -6.5 });
        frame.front(LOGO, head, 0.56 * head.length, [24]);
      },
    }),
  seatpost: (m, p, g) => createPost(m, p, g, POST),
  cockpit: (m, g, gps) => {
    const part = new Part();
    const bar = createHandlebar(m, gps, BAR);
    bar.position.copy(barCenter(g, STEM.bar));
    part.add(createMouldedStem(m, g, STEM), bar);
    return part;
  },
  saddle: (m) => createMetalSaddle(m, SADDLE),
  saddlePosition: (p, g) => clampPosition(p, g, POST),
  braze: true,
};
