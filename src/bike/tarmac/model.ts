import * as THREE from "three";
import type { BikeGeometry } from "../../geometry.ts";
import { createCarbonFrame } from "../carbon/frame.ts";
import { type AeroPost, createAeroPost } from "../carbon/seatpost.ts";
import {
  type MouldedStem,
  barCenter,
  createMouldedStem,
} from "../carbon/stem.ts";
import { brand } from "../langster/artwork.ts";
import { Loom, barSolid, tapeEnd } from "../housings.ts";
import type { Materials } from "../materials.ts";
import { clampPosition, createMetalSaddle } from "../metal/seat.ts";
import type { RoadModel } from "../road-model.ts";
import { type BarShape, createHandlebar } from "../road/cockpit.ts";
import { SRAM_HOOD } from "../road/hoods.ts";
import { POWER } from "../road/saddles.ts";
import { Part, at, splined, v3 } from "../shapes.ts";
import { mergeMeshes } from "../tubes.ts";
import { NAME, headLogo } from "./artwork.ts";
import { TARMAC } from "./shape.ts";

const BLACK = "#0b0b0c";

const POST: AeroPost = {
  height: 700,
  least: 95,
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
  barrel: { radius: 14, y: -2, half: 26.5 },
  bolts: [-17, 19],
  material: "bareCarbon",
};

/** Shallow bend: 75 mm of reach, 125 mm of drop */
const BAR: BarShape = {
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
  lever: [68, -5, 205],
  angle: 0,
  hood: SRAM_HOOD,
  bare: [
    splined([0, 15.9], [0.42, 15.9], [0.85, 12.2]),
    splined([0, 15.9], [0.42, 15.9], [0.85, 12.2]),
  ],
  taped: 0.17,
  radius: splined([0, 14.2], [0.3, 13.2], [1, 12.6]),
};

/** From the tape into the stem, close under the bar */
function createHoses(m: Materials, g: BikeGeometry): THREE.Group {
  const group = new THREE.Group();
  const bar = barCenter(g, STEM.bar);
  const loom = new Loom(group, m, [barSolid(bar, BAR)]);
  for (const side of [1, -1]) {
    const to = {
      point: barCenter(g, [70, 8]).setZ(side * 8),
      direction: at(g.steerNormal)
        .multiplyScalar(-0.62)
        .addScaledVector(at(g.steerAxis), -0.38)
        .add(v3(0, 0, -0.68 * side))
        .normalize(),
    };
    loom.lay({
      from: tapeEnd(bar, BAR, side, 1.9),
      to,
      route: [barCenter(g, [84, -1]).setZ(side * 38)],
    });
  }
  return mergeMeshes(group);
}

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
  frame: (m, g, skins) =>
    createCarbonFrame(m, g, skins, {
      shape: TARMAC,
      bosses: { seat: [186, 250], down: [203, 267, 332] },
      gasket: { rear: 26.8, front: 13, width: 12, height: 4.5, tongue: 24 },
      marks: (frame, fork, { down, head, seat, chainStay, blades }) => {
        frame.sides(brand(BLACK), down, [150, 545], 40, { wrap: true });
        frame.front(headLogo(BLACK), head, 0.55 * head.length, [
          0.6 * head.length,
          32,
        ]);
        const top = seat.length - 8;
        frame.sides(NAME, seat, [top - 30, top - 113], 6.6, {
          above: -11,
          left: "upside down",
        });
        frame.sides(brand(BLACK), chainStay, [62, 205], 12);
        const end = blades.length;
        fork.sides(brand(BLACK), blades, [end - 208, end - 34], 14);
      },
    }),
  seatpost: (m, p, g) => createAeroPost(m, p, g, POST),
  cockpit: (m, g, gps) => {
    const part = new Part();
    const bar = createHandlebar(m, gps, BAR);
    bar.position.copy(barCenter(g, STEM.bar));
    part.add(createMouldedStem(m, g, STEM), bar);
    return part;
  },
  saddle: (m) => createMetalSaddle(m, POWER),
  saddlePosition: (p, g) => clampPosition(p, g, POST),
  braze: true,
  cables: createHoses,
};
