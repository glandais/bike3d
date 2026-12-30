import type { AeroPost } from "../carbon/seatpost.ts";
import type { BarShape } from "../road/cockpit.ts";
import { splined } from "../shapes.ts";

export const POST: AeroPost = {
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
