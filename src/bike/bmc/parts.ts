import type { AeroPost } from "../carbon/seatpost.ts";
import type { SaddleShape } from "../metal/seat.ts";

/** D-shaped, with its head behind it */
export const POST: AeroPost = {
  setback: 19.5,
  edges: [
    [-500, 10, 15.5, 13],
    [-60, 10, 15.5, 13],
    [0, 10, 15.5, 13],
  ],
  exponent: 2.4,
  head: {
    outline: [
      [-26, -7],
      [-24, -15],
      [12, -29],
      [21, -33],
      [41, -29],
      [42, -18],
      [36, -9],
      [26, -5],
    ],
    half: 12.4,
  },
  top: -7,
  clamp: { barrel: { radius: 9, y: -1, half: 25 }, bolts: [-14, 24] },
  material: "bareCarbon",
};

export const SADDLE: SaddleShape = {
  top: [
    [-118, 40],
    [-100, 41.5],
    [-68, 40.5],
    [-20, 41],
    [30, 42],
    [80, 42.5],
    [118, 42],
    [136, 38.5],
    [145, 33],
  ],
  bottom: [
    [-118, 35],
    [-100, 28],
    [-58, 15],
    [-28, 10],
    [2, 17],
    [37, 26],
    [80, 28],
    [112, 25],
    [130, 23.5],
    [145, 27],
  ],
  width: [
    [-118, 36],
    [-105, 60],
    [-78, 71],
    [-45, 66],
    [-5, 46],
    [40, 29],
    [90, 21],
    [132, 17],
    [145, 11],
  ],
  rail: "crank",
};
