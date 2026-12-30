import type { PostShape, SaddleShape } from "../metal/seat.ts";

/** Bent backwards below its clamp */
export const POST: PostShape = {
  radius: 13.6,
  setback: 21,
  // The tube itself goes backwards, up to the forged end which has the bolt
  head: [
    [-20, -4],
    [-20, -11],
    [-9, -19],
    [9, -19],
    [16, -4],
  ],
  neck: [
    [35.3, -49, 13.65],
    [34, -44.5, 13.65],
    [30, -32, 13.6],
    [23, -22.5, 13],
    [13, -17, 12],
    [2, -15, 10.5],
  ],
  top: -46,
  bolts: [{ x: 0, from: 7, to: -23 }],
  material: "crank",
  bolt: "polished",
};

export const SADDLE: SaddleShape = {
  top: [
    [-124, 42],
    [-112, 48],
    [-90, 47],
    [-62, 46],
    [18, 45.5],
    [88, 47],
    [122, 44.5],
    [143, 37],
    [155, 24],
  ],
  bottom: [
    [-124, 28],
    [-108, 23],
    [-85, 16],
    [-58, 7],
    [-40, 6],
    [-14, 14],
    [8, 20],
    [38, 25],
    [68, 26],
    [106, 21],
    [124, 18],
    [155, 18],
  ],
  width: [
    [-124, 42],
    [-108, 64],
    [-80, 70],
    [-48, 62],
    [-8, 40],
    [40, 26],
    [95, 20],
    [140, 17],
    [155, 12],
  ],
  rail: "polished",
};
