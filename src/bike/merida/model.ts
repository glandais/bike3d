import { COCKPITS } from "../../cockpit.ts";
import { headTubeTop } from "../../geometry.ts";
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
import { createStemPart, stemPlace } from "../cockpit-parts.ts";
import { rounded } from "../housings.ts";
import type { RoadModel } from "../road-model.ts";
import { barOutlets, createRoadCockpit } from "../road-cockpit.ts";
import { COVER_EXITS, createCoverHoses } from "../road/hoses.ts";
import { barrel, box } from "../sculpt.ts";
import { at } from "../shapes.ts";
import { BRAND, LOGO } from "./artwork.ts";
import { SCULTURA } from "./shape.ts";

const { usual: USUAL } = COCKPITS.scultura;

/** Height of the cover of the headset */
const BASE = 4;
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
  parts,
) => {
  const fit = stemFit(STEM, USUAL, cockpit);
  const on = (x: number, y: number) => barCenter(g, fit([x, y]));
  const own = parts.stem === "scultura";
  const place = stemPlace(g, cockpit, parts.stem, BASE);
  const bar = own ? on(...STEM.bar) : place.bar;
  return createCoverHoses(m, g, control, single, {
    outlets: barOutlets(cockpit, bar, parts, control),
    bar,
    holes: { brake: 0.44, shift: 0.92 },
    reach: 22.6,
    height: 4.2,
    solids: own
      ? [
          rounded([on(20, 33), on(86, 29)], 17.5),
          rounded([barCenter(g, [0, 0]), on(0, 40)], ROUND),
        ]
      : [
          rounded([bar, place.foot], 17.5),
          rounded([barCenter(g, [0, 0]), place.foot], ROUND),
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
  cockpit: (m, g, gps, cockpit, controls, parts) => {
    const stem = fitMoulded(STEM, USUAL, cockpit);
    return createRoadCockpit(m, g, gps, cockpit, {
      parts,
      controls,
      stem: () => {
        const cover = createStemBase(m, g, stem);
        if (parts.stem !== "scultura") {
          const place = { base: BASE, covered: true };
          const other = createStemPart(m, g, cockpit, parts.stem, place);
          return { ...other, stem: other.stem.add(cover) };
        }
        return {
          stem: createMouldedStem(m, g, stem),
          bar: barCenter(g, stem.bar),
        };
      },
      top: at(headTubeTop(g)),
      base: BASE,
      exits: COVER_EXITS,
      cover: () => createStemBase(m, g, stem),
    });
  },
  cables: createHoses,
  braze: (g, height) => seatSection(SCULTURA, g, height),
};
