import { deg2rad, type BikeStyle, type GeometryParams } from "./geometry.ts";
import type { Parts } from "./parts.ts";
import type { BikeModel } from "./state.ts";

/*
 * Saddle height: from the center of the bottom bracket to the top of the saddle,
 * along the seat tube, mm
 */

/** The seatpost and the saddle: the ones of the frame unless they are given */
export type SeatParts = Pick<Parts, "seatpost" | "saddle">;

interface SaddleRules {
  /** Of the frame, for the rider this size is made for */
  usual: number;
  /**
   * Of the saddle, from the rails up to the top, where the axis of the seat
   * tube leaves it with the seatpost of the same bike
   */
  above: number;
  /** Of the seatpost: what its head needs, from the seat tube to the rails */
  least: number;
  /** Of the seatpost: from the axis of the seat tube backwards to its clamp */
  setback: number;
  /** Of the seatpost: from the end of that height up to the rails */
  raise?: number;
  /**
   * Of the frame: how much lower the rails are, as its seat tube is drawn
   * slacker than its angle
   */
  sunk?: number;
  /** Top of the saddle around its clamp, from the rails; flat without it */
  top?: [x: number, y: number][];
}

/**
 * The rails and the seatposts are from photos. The usual heights are not: the
 * saddle of a bike in a photo is set for nobody. They are 0.883 × the inseam,
 * itself 0.47 × the height of the rider, in the middle of the ones which the
 * maker or shops advise for this size.
 */
export const SADDLES: Record<
  Exclude<BikeModel, "custom"> | BikeStyle,
  SaddleRules
> = {
  track: {
    usual: 722,
    above: 63.4,
    least: 60,
    setback: 0,
    raise: 4,
    top: [
      [-18, 63.4],
      [2, 62.4],
      [12, 62.1],
    ],
  },
  road: { usual: 741, above: 45.6, least: 60, setback: 0 },
  "look-875": {
    usual: 728,
    above: 46.2,
    least: 110,
    setback: 20,
    sunk: 3.3,
    top: [
      [-14, 46.4],
      [6, 46.2],
      [16, 45.9],
    ],
  },
  langster: {
    usual: 714,
    above: 45.1,
    least: 95,
    setback: 20,
    top: [
      [-60, 45],
      [0, 45],
      [50, 47],
    ],
  },
  "tipo-pista": {
    usual: 722,
    above: 46.4,
    least: 95,
    setback: 30,
    top: [
      [-45, 50],
      [25, 46],
      [75, 44],
    ],
  },
  "big-block": {
    usual: 747,
    above: 50,
    least: 95,
    setback: 0,
    top: [
      [-70, 53],
      [-20, 50],
      [60, 52],
    ],
  },
  steamroller: {
    usual: 747,
    above: 50.2,
    least: 95,
    setback: 2,
    top: [
      [-50, 52],
      [0, 50],
      [80, 52],
    ],
  },
  "tarmac-sl8": {
    usual: 716,
    above: 37,
    least: 95,
    setback: 20,
    top: [
      [-46, 39.5],
      [-10, 37],
      [31, 37],
      [73, 37.5],
    ],
  },
  venge: {
    usual: 716,
    above: 37,
    least: 95,
    setback: 21,
    top: [
      [-46, 39.5],
      [-10, 37],
      [31, 37],
      [73, 37.5],
    ],
  },
  scultura: {
    usual: 739,
    above: 37.1,
    least: 95,
    setback: 4,
    top: [
      [-38, 36],
      [10, 38],
      [55, 41],
    ],
  },
  teammachine: {
    usual: 730,
    above: 41.6,
    least: 95,
    setback: 19.5,
    top: [
      [-20, 41],
      [30, 42],
      [80, 42.5],
    ],
  },
  pacer: {
    usual: 747,
    above: 45.5,
    least: 95,
    setback: 21,
    top: [
      [-62, 46],
      [18, 45.5],
      [88, 47],
    ],
  },
};

/** Above the lowest saddle of the longest seat tube */
const HIGHEST = 950;

type Seat = Pick<GeometryParams, "seattubeCT" | "seattubeAngle">;

const saddleRules = (style: BikeStyle, model: BikeModel): SaddleRules =>
  SADDLES[model === "custom" ? style : model];

export const usualSaddleHeight = (style: BikeStyle, model: BikeModel): number =>
  saddleRules(style, model).usual;

function topAt({ top }: SaddleRules, x: number): number {
  if (!top) return 0;
  const i = Math.max(
    1,
    top.findIndex(([end], i) => i > 0 && (x <= end || i === top.length - 1)),
  );
  const [[x0, y0], [x1, y1]] = [top[i - 1], top[i]];
  return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
}

const seatOf = (
  style: BikeStyle,
  model: BikeModel,
  parts?: SeatParts,
): [post: SaddleRules, saddle: SaddleRules] => {
  const own = saddleRules(style, model);
  return parts ? [SADDLES[parts.seatpost], SADDLES[parts.saddle]] : [own, own];
};

/** From the rails to the top of the saddle, along the seat tube */
function saddleRise(
  style: BikeStyle,
  model: BikeModel,
  p: Seat,
  parts?: SeatParts,
): number {
  const [post, saddle] = seatOf(style, model, parts);
  const { above, setback } = saddle;
  const { raise = 0 } = post;
  const { sunk = 0 } = saddleRules(style, model);
  const angle = deg2rad(p.seattubeAngle);
  // The axis of the seat tube goes backwards up to there
  const back = above / Math.tan(angle);
  const other =
    topAt(saddle, post.setback - back) - topAt(saddle, setback - back);
  return (above + raise - sunk + other) / Math.sin(angle);
}

/** The seatpost cannot go further down into the seat tube than its head */
export function saddleLimits(
  style: BikeStyle,
  model: BikeModel,
  p: Seat,
  parts?: SeatParts,
): [min: number, max: number] {
  const [{ least }] = seatOf(style, model, parts);
  const lowest = p.seattubeCT + least + saddleRise(style, model, p, parts);
  return [Math.ceil(lowest), HIGHEST];
}

/** The closest height to the wanted one which this frame allows */
export function fitSaddle(
  style: BikeStyle,
  model: BikeModel,
  p: Seat,
  wanted: number,
  parts?: SeatParts,
): number {
  const [min, max] = saddleLimits(style, model, p, parts);
  return Math.min(Math.max(wanted, min), max);
}

/** From the bottom bracket to the rails of the saddle, along the seat tube */
export const railHeight = (
  style: BikeStyle,
  model: BikeModel,
  p: Seat,
  wanted: number,
  parts?: SeatParts,
): number =>
  fitSaddle(style, model, p, wanted, parts) -
  saddleRise(style, model, p, parts);
