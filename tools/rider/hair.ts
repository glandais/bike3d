import { polygonField } from "../../src/bike/sculpt.ts";
import type { Surface } from "./surface.ts";

/*
 * Short hair, painted on the skin of the head at rest. The map of Human Lab has
 * a few vertices for it and goes over the ears: the line is drawn here instead.
 */

const HAIR = [0.07, 0.044, 0.028];

/** Seen from the side, mm from the middle of the head: forwards, up */
const LINE = polygonField([
  ...([
    // The forehead, the temple, then the sideburn in front of the ear
    ...[
      [74, 74],
      [60, 46],
      [42, 32],
      [23, 20],
      [17, 4],
      [14, -24],
    ],
    ...[
      [2, -27],
      [-24, -30],
      [-43, -52],
    ],
    // The neck, up to its nape
    ...[
      [-53, -72],
      [-60, -90],
      [-140, -96],
    ],
    ...[
      [-140, 140],
      [74, 140],
    ],
  ] as [number, number][]),
]);
const smooth = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** From the axes of MHR, cm, to the ones of the head, mm */
const onHead = ([, y, z]: number[]) => [10 * z - 36, 10 * y - 1633];

/** Around the ear, and the bare skin behind it: distance, mm */
function ear(x: number, y: number): number {
  const [dx, dy] = [x + 20, y + 34];
  // It leans backwards
  const [u, v] = [(dx + 0.2 * dy) / 22, (dy - 0.2 * dx) / 36];
  const k = Math.hypot(u, v) || 1e-3;
  return (k * (k - 1)) / Math.hypot(u / 22, v / 36);
}

/** Distance to the hairline, positive in the hair, mm */
function inHair(p: number[]): number {
  const [x, y] = onHead(p);
  return y < -115 ? -50 : Math.min(LINE(x, y), ear(x, y));
}

/** The hair is cut shorter and shorter near its line, above all on the neck */
function thickness(p: number[]): number {
  const [, y] = onHead(p);
  return smooth(-1, 6 + 18 * (1 - smooth(-85, -25, y)), inHair(p));
}

/** Where the brows are: the map is good there */
export function isFace(p: number[]): boolean {
  const [x, y] = onHead(p);
  return x > 55 && y < 32;
}

/**
 * The back of the skull is a bone: it does not slide when the neck bends, or
 * the helmet would leave it
 */
export function holdSkull(head: Surface, joint: number): void {
  for (const v of head.vertices) {
    if (v.p[1] < 150 || Math.abs(v.p[0]) > 11) continue;
    const by = smooth(-90, -45, onHead(v.p)[1]);
    const w = new Map([...v.w].map(([j, share]) => [j, share * (1 - by)]));
    w.set(joint, (w.get(joint) ?? 0) + by);
    v.w = new Map([...w].filter(([, share]) => share > 1e-4));
    v.b = v.b.map((x) => x * (1 - by));
  }
}

export function growHair(head: Surface): void {
  const longest = (p: number[]) => {
    const d = p[1] > 150 ? inHair(p) : -50;
    return d > -4 && d < 22 ? 0.28 : 1.6;
  };
  for (let turn = 0; turn < 2; turn++) head.refine(longest);
  for (const v of head.vertices) {
    if (v.p[1] < 150) continue;
    const by = thickness(v.p);
    v.c = v.c.map((c, i) => c * (1 - by) + by * HAIR[i]);
  }
}
