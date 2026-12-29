import { type CrownFork, crownFork } from "../metal/forks.ts";
import type { MetalShape } from "../metal/skins.ts";
import { splined } from "../shapes.ts";

/** Lugged fork of the All-City Big Block, with straight blades */
export const FORK: CrownFork = {
  ahead: 1,
  spread: [36, 53.5],
  fore: [
    [0, 13.5],
    [50, 13.5],
    [100, 13],
    [200, 10],
    [300, 8],
    [350, 6.5],
  ],
  lateral: [
    [0, 9.5],
    [100, 9],
    [200, 7.6],
    [300, 6.2],
    [350, 5.2],
  ],
  crown: { fore: 11.5, up: 8.5, below: 20, arch: 13 },
  race: 17.5,
};

/** Steel frame and fork of the All-City Big Block of 2021 */
export const BIG_BLOCK: MetalShape = {
  head: { width: 18.2, up: 18.2, fillet: 1.4 },
  topTube: { seat: 22, head: 33, width: 14.3, up: 14.3, fillet: 1.6 },
  downTube: { head: 0.22, width: 15.9, up: 15.9, fillet: 1.6 },
  seatTube: { width: 14.4, up: 14.4, fillet: 1.6 },
  shell: 20,
  seatStay: {
    rear: [14, 52],
    seat: 34,
    top: 10.5,
    behind: 2,
    width: splined([0, 5.6], [0.15, 6.4], [0.5, 7.2], [1, 7]),
    up: splined([0, 5.6], [0.15, 6.4], [0.5, 7.2], [1, 7]),
    fillet: 1.6,
  },
  chainStay: {
    rear: [49, -12],
    tire: 1,
    // Flattened a little beside the largest chainrings
    width: splined([0, 5.2], [0.2, 7], [0.4, 7.6], [0.62, 7.2], [1, 8.6]),
    up: splined([0, 7], [0.2, 8.6], [0.6, 11.4], [1, 11]),
    fillet: 1.6,
  },
  trackEnd: {
    open: [15.5, -15.5],
    outline: [
      [-4, 21],
      [2, 30],
      [8, 47],
      [18, 47],
      [25, 29],
      [29, 8],
      [31, -4],
      [48, -6.5],
      [48, -17.5],
      [30, -18],
    ],
    // Roofs of a city under the seat stay; at least 2 mm between two windows
    windows: [
      [
        [2.3, 19],
        [5.5, 19],
        [5.5, 25],
        [4.9, 25],
      ],
      [
        [9.9, 19],
        [13.1, 19],
        [13.1, 22],
        [9.9, 22],
      ],
      [
        [17.5, 19],
        [22.8, 19],
        [21.7, 25],
        [17.5, 25],
      ],
      [
        [6.7, 29.4],
        [9.9, 29.4],
        [9.9, 26.4],
        [13.1, 26.4],
        [13.1, 29.4],
        [20.3, 29.4],
        [16.8, 39],
        [9.4, 39],
      ],
    ],
    half: 3.6,
    insert: 14,
    edge: 2,
    fillet: 1.8,
  },
  fork: (g) => crownFork(g, FORK),
};
