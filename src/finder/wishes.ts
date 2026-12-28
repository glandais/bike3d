import type { Order } from "./describe.ts";

export type Range = [min: number, max: number];

/** What the rider asks to the finder, besides the track ends of the bike */
export interface Wishes {
  ratio: Range;
  cog: Range;
  chainring: Range;
  chainLinks: Range;
  /** Of the chain when it is changed, in % */
  wear: number;
  /** Chainrings, at most */
  count: number;
  halfLink: boolean;
  order: Order;
}

export interface FinderState {
  open: boolean;
  wishes: Wishes;
}

export const createFinderState = (): FinderState => ({
  open: false,
  wishes: {
    ratio: [2.6, 3.4],
    cog: [13, 21],
    chainring: [46, 55],
    chainLinks: [80, 130],
    wear: 0.75,
    count: 2,
    halfLink: false,
    order: "best",
  },
});
