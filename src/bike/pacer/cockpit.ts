import { type StemShape, tapered } from "../metal/stem.ts";
import type { BarShape } from "../road/cockpit.ts";
import { STI_HOOD } from "../road/hoods.ts";
import { splined } from "../shapes.ts";

export const STEM: StemShape = {
  length: 107,
  lean: 5.6,
  base: 13,
  half: 20.5,
  radius: 17.4,
  extension: tapered([16, 15], [15.6, 17], 11),
  face: 21,
  bolts: [21, 14],
  bolt: "polished",
};

export const BAR: BarShape = {
  points: [
    [0, 0, 0],
    [0, 0, 60],
    [0, 0, 120],
    [3, 0, 162],
    [15, 0, 183],
    [33, -2, 196],
    [52, -9, 203],
    [66, -22, 206],
    [74, -38, 208],
    [77, -55, 209],
    [74, -73, 210],
    [60, -94, 212],
    [38, -108, 214],
    [12, -116, 215],
    [-20, -121, 216],
    [-50, -124, 217],
  ],
  lever: [64, -15, 206],
  angle: 0,
  hood: STI_HOOD,
  bare: [
    splined([0, 15.9], [0.42, 15.9], [0.85, 13]),
    splined([0, 15.9], [0.42, 15.9], [0.85, 13]),
  ],
  taped: 0.12,
  radius: splined([0, 15.6], [0.4, 15], [1, 15]),
};
