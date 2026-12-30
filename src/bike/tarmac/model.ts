import * as THREE from "three";
import { COCKPITS } from "../../cockpit.ts";
import { distance, headTubeTop } from "../../geometry.ts";
import { createCarbonFrame } from "../carbon/frame.ts";
import { seatSection } from "../carbon/skins.ts";
import {
  type MouldedStem,
  barCenter,
  createMouldedStem,
  createStemBase,
  fitMoulded,
  stemFit,
} from "../carbon/stem.ts";
import { brand } from "../langster/artwork.ts";
import type { RoadModel } from "../road-model.ts";
import {
  STEM_EXITS,
  barOutlets,
  createRoadCockpit,
  createStemHoses,
} from "../road-cockpit.ts";
import { at } from "../shapes.ts";
import { NAME, headLogo } from "./artwork.ts";
import { TARMAC } from "./shape.ts";

const BLACK = "#0b0b0c";

const { usual: USUAL } = COCKPITS["tarmac-sl8"];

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
  cockpit: (m, g, gps, cockpit, controls, parts) => {
    const stem = fitMoulded(STEM, USUAL, cockpit);
    return createRoadCockpit(m, g, gps, cockpit, {
      parts,
      controls,
      stem: () => ({
        stem: createMouldedStem(m, g, stem),
        bar: barCenter(g, stem.bar),
      }),
      top: at(headTubeTop(g)),
      base: 10,
      exits: STEM_EXITS,
      cover: () => createStemBase(m, g, stem),
    });
  },
  braze: (g, height) => seatSection(TARMAC, g, height),
  cables: (m, g, control, cockpit, single, parts) => {
    const fit = stemFit(STEM, USUAL, cockpit);
    const bar = barCenter(g, fit(STEM.bar));
    return createStemHoses(
      m,
      g,
      barOutlets(cockpit, bar, parts, control),
      [barCenter(g, fit([59, 13.6])), barCenter(g, fit([50, 14.8]))],
      barCenter(g, fit([78, -1])),
      control,
      single,
    );
  },
};
