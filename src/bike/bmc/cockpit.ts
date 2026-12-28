import { type StemShape, tapered } from "../metal/stem.ts";
import type { BarShape } from "../road/cockpit.ts";
import { DI2_HOOD } from "../road/hoods.ts";
import { splined } from "../shapes.ts";

export const STEM: StemShape = {
  length: 101,
  lean: 8,
  base: 7,
  half: 19.5,
  radius: 17,
  extension: tapered([15, 16], [15, 17.5], 7),
  face: 21,
  bolts: [21.5, 13.5],
};

export const BAR: BarShape = {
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
