import type { Insets } from "../ui/panel.ts";

/** A part of the page, px */
export interface Rect {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** Of a photo or of a video, pixels */
export interface Size {
  width: number;
  height: number;
}

/** Width and height of what can be taken */
export const FORMATS = {
  "16:9": [16, 9],
  "3:2": [3, 2],
  "1:1": [1, 1],
  "4:5": [4, 5],
  "9:16": [9, 16],
} as const satisfies Record<string, readonly [number, number]>;

export type Format = keyof typeof FORMATS;

/**
 * Left empty on each side of the bike, part of the image: what is closer to the
 * camera than the middle of the bike looks larger, above all during a turn.
 */
const ROOM = 0.08;

/** Between the image and what is around it, px */
const MARGIN = 12;

/** The largest image of a format between what is over the scene */
export function frameIn(page: Size, insets: Insets, format: Format): Rect {
  const [w, h] = FORMATS[format];
  const width = page.width - insets.left - insets.right - 2 * MARGIN;
  const height = page.height - insets.top - insets.bottom - 2 * MARGIN;
  // Something is left on the smallest pages
  const scale = Math.max(Math.min(width / w, height / h), 1);
  const size = { width: scale * w, height: scale * h };
  return {
    left: insets.left + MARGIN + (width - size.width) / 2,
    top: insets.top + MARGIN + (height - size.height) / 2,
    ...size,
  };
}

/** What the bike has to stay out of, to be in the middle of the image */
export const around = (page: Size, frame: Rect): Insets => ({
  left: frame.left + ROOM * frame.width,
  right: page.width - frame.left - (1 - ROOM) * frame.width,
  top: frame.top + ROOM * frame.height,
  bottom: page.height - frame.top - (1 - ROOM) * frame.height,
});

/** short: smallest side, pixels. The sides are even, as videos need it */
export function imageSize(format: Format, short: number): Size {
  const [w, h] = FORMATS[format];
  const side = (part: number) =>
    2 * Math.round((short * part) / Math.min(w, h) / 2);
  return { width: side(w), height: side(h) };
}
