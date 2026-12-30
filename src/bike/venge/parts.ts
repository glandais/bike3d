import type { AeroPost } from "../carbon/seatpost.ts";
import type { BarShape } from "../road/cockpit.ts";
import { splined } from "../shapes.ts";

export const POST: AeroPost = {
  setback: 21,
  edges: [
    [-500, 39.5, 10.5, 10],
    [-40, 39.5, 10.5, 10],
    [-16, 40, 7, 11.5],
    [8, 41, 2, 13.5],
  ],
  exponent: 2.5,
  top: -3.6,
  clamp: "sides",
  material: "bareCarbon",
};

/** S-Works Aerofly II: wide flat tops, then the usual shallow bend */
export const BAR: BarShape = {
  points: [
    [0, 0, 0],
    [0, 0, 30],
    [-3, 3, 70],
    [-3, 4, 120],
    [2, 4, 165],
    [15, 3, 188],
    [34, 1, 201],
    [54, -2, 206],
    [71, -11, 208],
    [82, -26, 209],
    [87, -46, 210],
    [86, -70, 211],
    [77, -94, 212],
    [60, -114, 213],
    [37, -128, 214],
    [9, -137, 215],
    [-19, -141, 216],
    [-47, -143, 217],
  ],
  lever: [70, -7, 208],
  angle: 0,
  bare: [
    splined([0, 15.9], [0.18, 16], [0.36, 23], [0.86, 22.5], [1, 14.5]),
    splined([0, 15.9], [0.18, 15.6], [0.36, 9.5], [0.86, 9], [1, 11.5]),
  ],
  taped: 0.335,
  radius: splined([0, 13.6], [0.3, 13.2], [1, 12.6]),
};
