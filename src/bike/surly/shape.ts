import { type CrownFork, crownFork } from "../metal/forks.ts";
import type { MetalShape } from "../metal/skins.ts";
import { splined } from "../shapes.ts";

/** Fork of the Surly Steamroller: a flat crown, and blades bent at their end */
export const FORK: CrownFork = {
  ahead: 0,
  rake: [
    [0, 0],
    [50, 1],
    [100, 1.6],
    [150, 2.3],
    [200, 3.7],
    [250, 9],
    [300, 20],
    [350, 31],
    [373, 37.5],
  ],
  spread: [38, 53.5],
  fore: [
    [0, 13.5],
    [50, 13.5],
    [100, 13],
    [150, 11.5],
    [200, 9],
    [250, 8],
    [300, 7],
    [350, 7],
  ],
  lateral: [
    [0, 9.6],
    [100, 9.2],
    [200, 7.4],
    [300, 6],
    [350, 5.4],
  ],
  crown: { fore: 10, up: 8, below: 12.5, arch: 0 },
  race: 17.5,
  top: 4,
};

/** Steel frame and fork of the Surly Steamroller of 2018 */
export const STEAMROLLER: MetalShape = {
  head: { width: 18.2, up: 18.2, fillet: 1.8 },
  topTube: { seat: 32, head: 40, width: 14.3, up: 14.3, fillet: 2 },
  downTube: { head: 0.26, width: 15.9, up: 15.9, fillet: 2 },
  seatTube: { width: 14.3, up: 14.3, fillet: 2 },
  shell: 20,
  seatStay: {
    rear: [-2, 21],
    seat: 38,
    top: 11,
    behind: 2,
    width: splined([0, 6.6], [0.2, 7.4], [1, 8]),
    up: splined([0, 6.6], [0.2, 7.4], [1, 8]),
    fillet: 2,
  },
  chainStay: {
    rear: [32, -6],
    tire: 3,
    // Flattened beside the largest chainrings, then beside the tire
    width: splined([0, 6.4], [0.3, 8.2], [0.62, 6.4], [0.78, 6.4], [1, 9]),
    up: splined([0, 6.6], [0.3, 9], [0.62, 12], [0.78, 12.6], [1, 11]),
    fillet: 2,
  },
  trackEnd: {
    open: [14, -15],
    outline: [
      [-6, 17.5],
      [3, 17],
      [10, 13.5],
      [14.5, 7],
      [16, 0],
      [14.5, -7],
      [10, -13],
      [3, -16.8],
      [-4, -17],
    ],
    half: 3.4,
    insert: 0,
    edge: 3,
    fillet: 2,
  },
  fork: (g) => crownFork(g, FORK),
};
