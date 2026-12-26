import * as THREE from "three";
import { pitchRadius } from "../sim/chain.ts";
import { polygon } from "./tubes.ts";

/**
 * Outline of a toothed wheel, with a roller seat at angle 0. The tooth i, after
 * the seat i, is shorter when it is lowered.
 */
export function teethShape(
  teeth: number,
  lowered: ReadonlySet<number> = new Set(),
): THREE.Shape {
  const radius = pitchRadius(teeth);
  const deg = Math.PI / 180;
  const step = (2 * Math.PI) / teeth;
  const points: [number, number][] = [];
  const add = (x: number, y: number, a: number) =>
    points.push([
      x * Math.cos(a) - y * Math.sin(a),
      x * Math.sin(a) + y * Math.cos(a),
    ]);
  for (let i = 0; i < teeth; i++) {
    // The roller seat
    for (let b = 240; b >= 120; b -= 20) {
      add(radius + 3.7 * Math.cos(b * deg), 3.7 * Math.sin(b * deg), i * step);
    }
    // The tip of the tooth
    const top = lowered.has(i) ? 0.4 : 2;
    for (let b = -70; b <= 70; b += 28) {
      const x = radius + top + 1.6 * Math.cos(b * deg);
      add(x, 1.6 * Math.sin(b * deg), (i + 0.5) * step);
    }
  }
  return polygon(points);
}
