import * as THREE from "three";
import { pitchRadius } from "../sim/chain.ts";
import { polygon } from "./tubes.ts";

/** Radius of the seat of a roller of 7.75 mm */
const SEAT = 3.92;

/** Tooth above the pitch circle, mm: height, half width of its flat tip */
const TIPS = {
  /** As high as the standard allows */
  cog: [3.3, 1.65],
  /** Lower, so that the chain leaves them easily */
  chainring: [2.4, 1.8],
} as const;

/** Height of a tooth letting the chain change of sprocket */
const LOWERED = 0.9;

/**
 * Outline of a toothed wheel, with a roller seat at angle 0. The tooth i, after
 * the seat i, is shorter when it is lowered.
 */
export function teethShape(
  teeth: number,
  lowered: ReadonlySet<number> = new Set(),
  kind: keyof typeof TIPS = "cog",
): THREE.Shape {
  const radius = pitchRadius(teeth);
  const step = (2 * Math.PI) / teeth;
  const [height, tip] = TIPS[kind];
  const points: [number, number][] = [];
  const add = (x: number, y: number, a: number) =>
    points.push([
      x * Math.cos(a) - y * Math.sin(a),
      x * Math.sin(a) + y * Math.cos(a),
    ]);
  for (let i = 0; i < teeth; i++) {
    // The roller seat
    for (const degrees of [-66, -40, -14, 14, 40, 66]) {
      const a = (degrees * Math.PI) / 180;
      add(radius - SEAT * Math.cos(a), SEAT * Math.sin(a), i * step);
    }
    // The tooth has hollow flanks, and a flat tip broken on one side
    const top = lowered.has(i) ? LOWERED : height;
    const middle = (i + 0.5) * step;
    add(radius + 0.4, 4.45, i * step);
    add(radius + top - 0.35, -tip, middle);
    add(radius + top, -tip + 0.5, middle);
    add(radius + top - 0.3, tip, middle);
    add(radius + 0.4, -4.45, (i + 1) * step);
  }
  return polygon(points);
}
