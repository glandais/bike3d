import type { SaddleShape } from "../metal/seat.ts";

/* Saddles of the real road bikes */

/** Power, with its short nose */
export const POWER: SaddleShape = {
  top: [
    [-119, 51],
    [-111, 55],
    [-76, 45.5],
    [-46, 39.5],
    [-10, 37],
    [31, 37],
    [73, 37.5],
    [94, 37],
    [112, 30],
    [121, 18],
  ],
  bottom: [
    [-119, 45],
    [-90, 28],
    [-64, 13],
    [-40, 7],
    [-10, 12],
    [13, 19],
    [55, 24],
    [91, 24],
    [121, 14],
  ],
  width: [
    [-119, 52],
    [-104, 66],
    [-76, 71.5],
    [-45, 64],
    [-10, 42],
    [30, 27],
    [75, 21.5],
    [121, 19],
  ],
  rail: "crank",
};
