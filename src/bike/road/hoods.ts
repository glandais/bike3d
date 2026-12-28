import { splined } from "../shapes.ts";
import type { HoodShape } from "./cockpit.ts";

/* Levers of the real bikes, traced on side views from the bar */

const ribbed =
  (slope: number, step: number, from: number, to: number) =>
  (x: number, y: number): number => {
    if (x < from || x > to) return 0;
    const u = (y - slope * x) / step;
    const end = Math.min(1, (x - from) / 8, (to - x) / 8);
    return 0.5 * end * (0.5 + 0.5 * Math.cos(2 * Math.PI * u)) ** 2;
  };

/** SRAM eTap AXS, with its battery in a tall horn */
export const SRAM_HOOD: HoodShape = {
  outline: [
    [-29, 21],
    [-18, 22.5],
    [-4, 22.5],
    [17, 29.5],
    [35, 41],
    [44.5, 55],
    [48, 73],
    [56, 78],
    [66, 80],
    [80, 74.5],
    [91, 67],
    [89.5, 60],
    [85, 34],
    [79, 18],
    [57, 12],
    [53, 5],
    [42, -3.5],
    [24, -18.5],
    [9, -12],
    [-12, 2],
  ],
  bracket: [
    [48, -5],
    [58, 12.5],
    [66, 26],
    [86, 63],
    [110, 74],
    [110, -5],
  ],
  pivot: [76, 24],
  width: splined(
    [-29, 16.5],
    [0, 17.5],
    [25, 16],
    [50, 16.5],
    [75, 17],
    [91, 14],
  ),
  lean: splined([-29, 0], [20, 0], [60, -4], [91, -6]),
  ribs: ribbed(0.55, 4.4, 0, 60),
  buttons: [
    [80, -20],
    [73, -25],
    [60, -39],
    [61, -50],
    [66, -63],
    [72, -66],
    [84, -66],
  ],
  blade: [
    [83.5, 30, -3.5],
    [83.6, 16, -3],
    [86, -16, 0],
    [87.5, -43, 5],
    [89.6, -64, 9.5],
    [97, -79, 13],
    [107, -92, 16],
  ],
};
