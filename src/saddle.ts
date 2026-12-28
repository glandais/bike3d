import { deg2rad, type BikeStyle, type GeometryParams } from "./geometry.ts";
import type { BikeModel } from "./state.ts";

/*
 * Saddle height: from the center of the bottom bracket to the top of the saddle,
 * along the seat tube, mm
 */

interface SaddleRules {
  /** For the rider this size of frame is made for */
  usual: number;
  /** From the rails up to the top, where the axis of the seat tube leaves it */
  above: number;
  /** What the head of the seatpost needs, from the seat tube to the rails */
  least: number;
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
  track: { usual: 722, above: 67.4, least: 60 },
  road: { usual: 741, above: 45.6, least: 60 },
  "look-875": { usual: 728, above: 42.9, least: 110 },
  langster: { usual: 714, above: 45.1, least: 95 },
  "tipo-pista": { usual: 722, above: 46.4, least: 95 },
  "big-block": { usual: 747, above: 50, least: 95 },
  steamroller: { usual: 747, above: 50.2, least: 95 },
  "tarmac-sl8": { usual: 716, above: 37, least: 95 },
  venge: { usual: 716, above: 37, least: 95 },
  scultura: { usual: 739, above: 37.1, least: 95 },
  teammachine: { usual: 730, above: 41.6, least: 95 },
  pacer: { usual: 747, above: 45.5, least: 95 },
};

/** Above the lowest saddle of the longest seat tube */
const HIGHEST = 950;

type Seat = Pick<GeometryParams, "seattubeCT" | "seattubeAngle">;

const saddleRules = (style: BikeStyle, model: BikeModel): SaddleRules =>
  SADDLES[model === "custom" ? style : model];

export const usualSaddleHeight = (style: BikeStyle, model: BikeModel): number =>
  saddleRules(style, model).usual;

/** From the rails to the top of the saddle, along the seat tube */
const saddleRise = (style: BikeStyle, model: BikeModel, p: Seat): number =>
  saddleRules(style, model).above / Math.sin(deg2rad(p.seattubeAngle));

/** The seatpost cannot go further down into the seat tube than its head */
export function saddleLimits(
  style: BikeStyle,
  model: BikeModel,
  p: Seat,
): [min: number, max: number] {
  const { least } = saddleRules(style, model);
  const lowest = p.seattubeCT + least + saddleRise(style, model, p);
  return [Math.ceil(lowest), HIGHEST];
}

/** The closest height to the wanted one which this frame allows */
export function fitSaddle(
  style: BikeStyle,
  model: BikeModel,
  p: Seat,
  wanted: number,
): number {
  const [min, max] = saddleLimits(style, model, p);
  return Math.min(Math.max(wanted, min), max);
}

/** From the bottom bracket to the rails of the saddle, along the seat tube */
export const railHeight = (
  style: BikeStyle,
  model: BikeModel,
  p: Seat,
  wanted: number,
): number => fitSaddle(style, model, p, wanted) - saddleRise(style, model, p);
