import * as THREE from "three";
import { COCKPITS } from "../../cockpit.ts";
import { barFit } from "../bar-fit.ts";
import { type HalfBar, addBar, addTape } from "../metal/bars.ts";
import { addHeadsetCap, createMetalFrame } from "../metal/frame.ts";
import type { TrackModel } from "../metal/model.ts";
import {
  type PostShape,
  type SaddleShape,
  clampPosition,
  createMetalSaddle,
  createPost,
} from "../metal/seat.ts";
import { type StemShape, tapered } from "../metal/stem.ts";
import { createTrackCockpit } from "../track-cockpit.ts";
import { mergeMeshes } from "../tubes.ts";
import { BRAND, LOGO, NAME } from "./artwork.ts";
import { LANGSTER } from "./shape.ts";

const POST: PostShape = {
  radius: 13.6,
  setback: 20,
  head: [
    [-22, -4],
    [-20, -10],
    [-4, -14],
    [10, -26],
    [38, -30],
    [36, -8],
    [24, -5],
    [16, -4],
  ],
  top: -16,
  bolts: [
    { x: -16, from: 7, to: -14 },
    { x: 14, from: 7, to: -9, hidden: true },
  ],
  hinge: [25, -17],
  material: "crank",
  bolt: "black",
};

const SADDLE: SaddleShape = {
  top: [
    [-122, 40],
    [-114, 47],
    [-60, 45],
    [0, 45],
    [50, 47],
    [90, 48.5],
    [120, 45],
    [140, 40],
    [153, 35],
  ],
  bottom: [
    [-122, 36],
    [-100, 25],
    [-75, 17],
    [-55, 8.5],
    [-35, 8.5],
    [0, 17],
    [50, 27],
    [90, 28],
    [120, 24],
    [153, 23],
  ],
  width: [
    [-122, 52],
    [-100, 67],
    [-72, 71],
    [-40, 56],
    [-5, 34],
    [50, 23],
    [110, 20],
    [153, 17],
  ],
  rail: "polished",
};

const STEM: StemShape = {
  length: 98,
  lean: 8,
  base: 26.5,
  half: 21,
  radius: 18,
  extension: tapered([17, 17.5], [15.5, 15.5], 11),
  face: 21,
  bolts: [21.5, 14],
};

const { usual: USUAL } = COCKPITS.langster;
const BAR: HalfBar = [
  [0, 0, 0],
  [0, 0, 60],
  [0, 0, 135],
  [4, 0, 166],
  [20, 0, 190],
  [50, -3, 203],
  [70, -12, 206],
  [85, -30, 208],
  [93, -54, 209],
  [87, -76, 210],
  [70, -100, 211],
  [45, -122, 212],
  [10, -140, 213],
  [-20, -150, 213],
  [-52, -156, 213],
];

/** Specialized Langster of 2016, red with white markings */
export const LANGSTER_MODEL: TrackModel = {
  modern: true,
  frame: (m, g, skins, travel) =>
    createMetalFrame(m, g, skins, travel, {
      shape: LANGSTER,
      post: POST.radius,
      headset: (group) =>
        addHeadsetCap(group, g, m, [
          [21.2, 0],
          [21, 3],
          [18.6, 10],
          [17.4, 17],
          [17.2, 23.6],
          [16.9, 24],
          [16.9, 24.6],
          [17.4, 25],
          [17.4, 26.5],
        ]),
      bolts: { seat: [165, 230], down: [218, 282], material: "black" },
      marks: (frame, _fork, { down, head, seat }) => {
        frame.sides(BRAND, down, [118, 547], 45.5, {
          above: -3,
          wrap: true,
        });
        frame.front(LOGO, head, 38, [27, 18]);
        const top = seat.length;
        frame.sides(NAME, seat, [top - 88, top - 232], 11.8);
      },
    }),
  seatpost: (m, rails, g) => createPost(m, rails, g, POST),
  cockpit: (m, g, cockpit) =>
    createTrackCockpit(m, g, cockpit, STEM, (group, bar) => {
      const half = BAR.map(barFit(BAR, USUAL, cockpit));
      const parts = new THREE.Group();
      addBar(parts, m, bar, {
        half,
        radius: 11.9,
        taper: [42, 90],
        bare: "crank",
      });
      addTape(parts, m, bar, half, {
        // On the drops only
        from:
          356 +
          (cockpit.barWidth - USUAL.barWidth) / 2 +
          cockpit.barReach -
          USUAL.barReach,
        radius: 13.6,
        turns: 13,
        relief: 0.4,
        material: "whiteTape",
        plug: "whiteTape",
      });
      group.add(mergeMeshes(parts));
    }),
  saddle: (m) => createMetalSaddle(m, SADDLE),
  saddlePosition: (rails, g) => clampPosition(rails, g, POST),
};
