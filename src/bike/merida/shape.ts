import { BLADE_Z, CHAIN_STAY_Z, type CarbonShape } from "../carbon/skins.ts";

/** Merida Scultura Endurance, measured on a side view of a size M */
export const SCULTURA: CarbonShape = {
  // A collar over the lower part of the head tube
  head: {
    edges: [
      [-0.05, 23.5, 20, 23],
      [0.02, 24.5, 21, 23.5],
      [0.16, 28.5, 27, 24.5],
      [0.245, 31, 32, 26],
      [0.31, 29.5, 34, 25.4],
      [0.39, 25.5, 34, 23.5],
      [0.6, 24.5, 33, 23],
      [0.85, 24.5, 30, 24],
      [1.06, 24.5, 28.5, 25],
    ],
    exponent: 2.2,
    fillet: 26,
  },
  down: {
    edges: [
      [0, 31, 30, 27],
      [0.17, 42, 16, 24],
      [0.33, 51.5, 8.5, 23],
      [0.5, 59.5, 0, 22.5],
      [0.67, 65.5, -8, 22],
      [0.83, 72, -16, 21.5],
      [0.93, 76, -20, 20],
      [1.04, 78, -27, 16],
    ],
    exponent: 2.8,
    fillet: 26,
  },
  // Becomes a wide gusset in front of the seat tube
  top: {
    edges: [
      [-0.02, 0, 68, 21],
      [0.04, 0, 57, 21],
      [0.1, 0.5, 33, 20],
      [0.15, 1.5, 25, 19],
      [0.21, 3.5, 22, 18],
      [0.4, 5, 21.5, 17.5],
      [0.74, 7, 21.5, 19],
      [0.83, 5, 27, 20.5],
      // Down to the flat top of the head tube, under the stem
      [0.92, 0, 36, 22],
      [1, -7, 46, 21],
    ],
    exponent: 3,
    fillet: 12,
  },
  seat: {
    edges: [
      [0, 26, 27, 28],
      [0.2, 16, 16, 19],
      [0.35, 14, 14, 15.5],
      [0.47, 19, 14, 14.5],
      [1.04, 18.5, 14, 15],
    ],
    exponent: 2.1,
    fillet: 10,
  },
  shell: { radius: 27, fillet: 22 },
  chainStays: {
    edges: [
      [0, 9, 12, 4],
      [0.06, 10, 14, 5],
      [0.15, 9, 12.5, 6.5],
      [0.25, 11, 12, 7.5],
      [0.5, 13, 12, 8],
      [0.7, 14, 18, 9],
      [0.99, 16, 25, 10],
    ],
    exponent: 2.8,
    fillet: 18,
    z: CHAIN_STAY_Z,
  },
  // Flat blades along the seat tube, up to the sides of the top tube
  seatStays: {
    joint: [0.878, 0],
    edges: [
      [0, 9, 9, 4],
      [0.1, 7.5, 7.5, 5.5],
      [0.3, 6, 6, 7],
      [0.7, 5.5, 5.5, 8],
      [0.95, 7, 7, 7.5],
      [1.0, 7.5, 6, 6.5],
      [1.07, 10, 1, 5.5],
    ],
    exponent: 2.8,
    fillet: 9,
    z: (length) => [
      [11, 75],
      [35, 74],
      [110, 71],
      [230, 46],
      [length - 90, 28],
      [length - 25, 18.5],
      [length + 40, 15],
    ],
  },
  fork: {
    edges: [
      [0, 25.5, 29, 10],
      [0.13, 24, 22, 9],
      [0.28, 20, 19.5, 8.5],
      [0.52, 15, 17, 7.5],
      [0.78, 12, 17, 7],
      [1, 11, 15, 6],
    ],
    exponent: 2.5,
    fillet: 16,
    z: BLADE_Z,
    arch: 17,
    race: {
      edges: [
        [-0.05, 24.5, 28.5, 25],
        [0.2, 24, 26, 25],
      ],
      exponent: 2.2,
      fillet: 24,
    },
  },
};
