import { unibodyFork } from "../metal/forks.ts";
import type { MetalShape } from "../metal/skins.ts";
import { splined } from "../shapes.ts";

/** Aluminium frame and carbon fork of the Cinelli Tipo Pista of 2018 */
export const TIPO_PISTA: MetalShape = {
  head: {
    width: splined([0, 20.2], [0.6, 20.4], [1, 21.4]),
    up: splined([0, 20.2], [0.6, 20.4], [1, 21.4]),
    fillet: 1.6,
  },
  topTube: { seat: 36, head: 37, width: 15.6, up: 15.6, fillet: 1.6 },
  downTube: { head: 0.36, width: 18.5, up: 18.5, fillet: 1.6 },
  seatTube: {
    width: splined([0, 15.8], [0.9, 15.4], [1, 15.8]),
    up: splined([0, 15.8], [0.9, 15.4], [1, 15.8]),
    fillet: 1.6,
  },
  shell: 21,
  seatStay: {
    rear: [13, 28],
    seat: 38,
    top: 11,
    behind: 2,
    width: splined([0, 5], [0.1, 6.4], [0.5, 7.6], [1, 7.6]),
    up: splined([0, 9.8], [0.3, 9.2], [1, 8]),
    exponent: 2.2,
    fillet: 1.6,
  },
  chainStay: {
    rear: [28, 0],
    width: splined([0, 5.4], [0.1, 7.2], [0.4, 8.6], [1, 8.6]),
    up: splined([0, 9.4], [0.3, 9.8], [0.7, 10.6], [1, 11]),
    exponent: 2.3,
    fillet: 1.6,
  },
  trackEnd: {
    open: [19, -15.6],
    outline: [
      [3, 33],
      [21, 27],
      [22, 20],
      [30, 11],
      [30, -14],
      [28, -15.6],
    ],
    half: 3.6,
    insert: 14,
    edge: 2.5,
    fillet: 1.6,
  },
  fork: (g) =>
    unibodyFork(g, {
      ahead: -3,
      fore: (crown, length) => [
        [crown, 12],
        [28, 18.6],
        [50, 20],
        [100, 19],
        [150, 17.3],
        [200, 15.4],
        [250, 13.6],
        [300, 12.5],
        [length, 11.6],
      ],
      lateral: (crown, length) => [
        [crown, 10],
        [50, 9.6],
        [120, 8.4],
        [260, 7],
        [length, 5.4],
      ],
      wider: 2,
      race: [21.4, 21.4],
      raceLength: 24,
      exponent: 2.3,
      fillet: 8,
    }),
};
