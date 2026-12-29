import * as THREE from "three";

import { bar, blend, type Field, roundOff } from "../shapes.ts";

/*
 * Shapes of the forged and molded cranks, x along the crank arm, y across it.
 * Proportions measured on photos: Shimano FC-R9200 and FC-R7100, SRAM Force E1.
 */

const { clamp, degToRad, lerp } = THREE.MathUtils;

/** Outer face of the crank arms at the pedals: half of the Q factor */
export const PEDAL_FACE = 74;
/** Outer face of the crank arms at the spindle */
export const HUB_FACE = 66;

/** Main dimensions of the chainrings, mm */
export interface Rings {
  z: number;
  /** Edge of the solid face, under the chain */
  web: number;
  /** Outside of the windows between the arms */
  open: number;
  bolts: number;
}

/** Solid between two heights, for relief() */
export interface Relief {
  inside: Field;
  top: Field;
  bottom: Field;
  bounds: [number, number, number, number];
  step?: number;
  edges: number[];
  ridged?: boolean;
}

/** Angles of the four arms, from the crank arm: pairs, not at right angles */
export const FOUR_ARMS = [57, 128, 233, 307];

/** Length for which the shapes are drawn */
const DRAWN = 172.5;
/** The shapes are the same up to there for all the lengths */
const FIXED = 105;
/** Where the drive arm is cut in two meshes */
const CUT = 100;
/** How far they go into each other, on both sides */
const LAP = 3;

type Knot = [number, number];

/** Smooth curve through points, flat outside of them, without overshoot */
function through(knots: Knot[]): (x: number) => number {
  const slopes = knots.slice(1).map(([x, y], i) => {
    const [px, py] = knots[i];
    return (y - py) / (x - px);
  });
  const tangents = knots.map((_, i) => {
    const [a, b] = [slopes[i - 1], slopes[i]];
    if (a === undefined || b === undefined || a * b <= 0) return 0;
    return (2 * a * b) / (a + b);
  });
  // Coefficients of a cubic by segment
  const cubics = slopes.map((slope, i) => {
    const width = knots[i + 1][0] - knots[i][0];
    const [a, b] = [tangents[i], tangents[i + 1]];
    return [
      knots[i][1],
      a,
      (3 * slope - 2 * a - b) / width,
      (a + b - 2 * slope) / width ** 2,
    ];
  });
  const [first, last] = [knots[0], knots[knots.length - 1]];
  return (x) => {
    if (x <= first[0]) return first[1];
    if (x >= last[0]) return last[1];
    let i = 0;
    while (x > knots[i + 1][0]) i++;
    const t = x - knots[i][0];
    const c = cubics[i];
    return c[0] + t * (c[1] + t * (c[2] + t * c[3]));
  };
}

/** Positive part of t, rounded over w on both sides of 0 */
const soft = (t: number, w: number): number =>
  t <= -w ? 0 : t >= w ? t : (t + w) ** 2 / (4 * w);

const lowest = (a: number, b: number, k: number): number => -blend(-a, -b, k);

/** Same place along the arm of the drawn length */
const drawn = (x: number, length: number): number =>
  x < FIXED ? x : lerp(FIXED, DRAWN, (x - FIXED) / (length - FIXED));

/** Bar along x whose half width follows a curve, with a round end */
const tapered =
  (half: (x: number) => number, length: number): Field =>
  (x, y) => {
    const along = clamp(x, 0, length);
    return half(drawn(along, length)) - Math.hypot(x - along, y);
  };

/** How far the face is outside of the hub: 0, to the pedal: 1 */
const face = (rise: (x: number) => number, x: number): number =>
  lerp(HUB_FACE, PEDAL_FACE, rise(x));

/** Side of an arm of the spider: how far along it, and beside it */
const ARMS = FOUR_ARMS.map((a) => ({
  cos: Math.cos(degToRad(a)),
  sin: Math.sin(degToRad(a)),
}));

/** Height of the arms of the spider: flat narrow ridges between steep sides */
function ridges(
  crest: (r: number) => number,
  flat: (r: number) => number,
  slope: number,
): Field {
  return (x, y) => {
    let [along, beside] = [0, Infinity];
    for (const { cos, sin } of ARMS) {
      const t = x * cos + y * sin;
      const side = Math.abs(y * cos - x * sin);
      if (t > 0 && side < beside) [along, beside] = [t, side];
    }
    return crest(along) - slope * soft(beside - flat(along), 2.2);
  };
}

/* Shimano: the arm and the spider are forged in one piece, which ends in the
   arms of the big chainring */

/** Radius of the joint between the spider and the chainring */
const JOINT = 47;
/** Height of the ridges at the joint, above the middle of the chainring */
const JOINT_CREST = 10.4;
/** Half of the flat top of the ridges, at the joint */
const JOINT_FLAT = 4.2;
const RIDGE_SLOPE = 1.15;

const WIDE = through([
  [30, 28.4],
  [50, 28],
  [100, 24.6],
  [140, 21.6],
  [DRAWN, 19],
]);
/** Distance from the middle to the two ridges along the arm */
const RIDGE = through([
  [-20, 15.5],
  [0, 18.3],
  [20, 20.3],
  [32, 18.3],
  [45, 16.2],
  [70, 14.8],
  [100, 12.4],
  [130, 10.4],
  [150, 10],
]);
/** Height of these ridges above the face */
const HOLLOW = through([
  [-15, 0],
  [0, 0.5],
  [22, 1.9],
  [45, 1.8],
  [70, 1.4],
  [100, 0.6],
  [145, 0],
]);
/** Slope of the flanks, outside of the ridges */
const FLANK = through([
  [16, 1.8],
  [32, 1.25],
  [45, 1.5],
  [60, 1.35],
  [80, 0.95],
  [100, 0.5],
  [120, 0.22],
  [150, 0],
]);
const RISE = through([
  [0, 0],
  [20, 0.1],
  [40, 0.31],
  [60, 0.5],
  [80, 0.69],
  [100, 0.84],
  [120, 0.94],
  [150, 1],
]);

/** Lower side of the drive arm, which goes over the chainring and the chain */
const underArm = (z: number) =>
  through([
    [34, z + 0.8],
    [48, z + 5.2],
    [62, z + 7],
    // Outside of the cage of the front derailleur
    [91, PEDAL_FACE - 12.5],
  ]);

/** Height of the middle of the face of the drive arm */
export const crankFace = (x: number): number => face(RISE, x);

/**
 * Drive arm and spider, up to the joint with the chainring; root: the part
 * which is the same for all the lengths
 */
export function forgedCrank(
  { z }: Rings,
  length: number,
): { root: Relief; end: Relief } {
  const arm = tapered(WIDE, length);
  const legs = FOUR_ARMS.map((a) =>
    bar(
      [0, 0],
      [60 * Math.cos(degToRad(a)), 60 * Math.sin(degToRad(a))],
      16,
      11,
    ),
  );
  const spider: Field = (x, y) => {
    const r = Math.hypot(x, y);
    return legs.reduce((d, leg) => blend(d, leg(x, y), 20), 27 - r);
  };
  // The arm starts beyond the spindle
  const outline: Field = (x, y) =>
    blend(Math.min(arm(x, y), x + 6), spider(x, y), 7);
  const inside: Field = (x, y) =>
    Math.min(
      outline(x, y),
      // The edges are sharp at the joint
      blend(JOINT - Math.hypot(x, y), x > 0 ? arm(x, y) : -JOINT, 7),
    );
  const legTop = ridges(
    through([
      // Under the face of the arm, which hides where they meet
      [6, HUB_FACE - 6],
      [18, HUB_FACE - 1.4],
      [26, HUB_FACE - 1.7],
      [33, HUB_FACE - 3.3],
      [JOINT, z + JOINT_CREST],
    ]),
    () => JOINT_FLAT,
    RIDGE_SLOPE,
  );
  const under = underArm(z);
  const top: Field = (x, y) => {
    const s = drawn(x, length);
    const beside = Math.abs(y) - RIDGE(s);
    const hollow = 1 - THREE.MathUtils.smoothstep(-beside, 0, 7);
    const body =
      crankFace(s) +
      HOLLOW(s) * hollow -
      FLANK(s) * soft(beside, 2.6) -
      1.7 * soft(-15 - x, 2.5);
    const d = outline(x, y);
    const height = blend(body, legTop(x, y), 5);
    // Thin at the joint, where the chainring goes on
    const thin = lerp(2, 5.6, THREE.MathUtils.smoothstep(x, 34, 60));
    return blend(height, under(s) + thin, 2) - roundOff(d, 2.6);
  };
  const bottom: Field = (x, y) =>
    under(drawn(x, length)) + roundOff(outline(x, y), 2.5);
  const hole: Field = (x, y) => Math.hypot(x - length, y) - 8.4;
  const faces = { top, bottom, ridged: true };
  // Both parts have the same surface where they meet
  return {
    root: {
      ...faces,
      inside: (x, y) => Math.min(inside(x, y), CUT + LAP - x),
      bounds: [-46, -46, CUT + LAP + 2, 46],
      step: 1.25,
      edges: [0.25, 0.9, 1.7, 2.6],
    },
    end: {
      ...faces,
      inside: (x, y) => Math.min(inside(x, y), hole(x, y), x - CUT + LAP),
      bounds: [CUT - LAP - 2, -28, length + 22, 28],
      step: 2.4,
      edges: [0.25, 1.2, 2.6],
    },
  };
}

/** Height of the crown above its middle, by distance from its outer edge */
function crownProfile({ web, open }: Rings): (r: number) => number {
  const wide = web - open;
  const crest = Math.min(12, wide / 2);
  const profile = through([
    [0, 4],
    [crest * 0.25, 5],
    [crest * 0.7, 5.2],
    [crest, 5.8],
    [crest + (wide - crest) * 0.18, 5.1],
    [crest + (wide - crest) * 0.55, 3],
    [wide, 1.3],
  ]);
  return (r) => profile(web - r);
}

/** Outer face of the big chainring, hollow between its own four arms */
export function chainringCrown(
  rings: Rings,
  pockets: { from: number; to: number } | null,
): Relief {
  const { z, web, open } = rings;
  const crest = web - Math.min(12, (web - open) / 2);
  const stubs = FOUR_ARMS.map((a) => {
    const [cos, sin] = [Math.cos(degToRad(a)), Math.sin(degToRad(a))];
    return bar([0, 0], [web * cos, web * sin], 13.1, 11.1);
  });
  const outline: Field = (x, y) => {
    const r = Math.hypot(x, y);
    const ring = Math.min(web - r, r - open);
    const d = stubs.reduce((d, stub) => blend(d, stub(x, y), 18), ring);
    return Math.min(d, web - r);
  };
  const profile = crownProfile(rings);
  const stubTop = ridges(
    (r) =>
      z + lerp(JOINT_CREST, 5.4, clamp((r - JOINT) / (crest - JOINT), 0, 1.1)),
    (r) => lerp(JOINT_FLAT, 1.8, clamp((r - JOINT) / (crest - JOINT), 0, 1)),
    RIDGE_SLOPE,
  );
  const arm = tapered(WIDE, DRAWN);
  const under = underArm(z);
  return {
    inside: (x, y) => Math.min(outline(x, y), Math.hypot(x, y) - JOINT - 0.3),
    top: (x, y) => {
      const r = Math.hypot(x, y);
      const height = blend(z + profile(r), stubTop(x, y), 4);
      // Lower under the crank arm
      const over = under(x) - 0.7 + 2.5 * Math.max(0, -arm(x, y) - 0.5);
      return (
        lowest(height, x > 30 ? over : height + 9, 1) -
        roundOff(outline(x, y), 1.2)
      );
    },
    bottom: (x, y) => {
      const r = Math.hypot(x, y);
      if (r < (pockets ? pockets.from - 2.5 : open + 2)) return z - 0.9;
      return pockets && r < pockets.to + 2 ? z + 2 : z + 0.8;
    },
    bounds: [-web - 2, -web - 2, web + 2, web + 2],
    step: 1.4,
    edges: [0.3, 1.2],
    ridged: true,
  };
}
/** Height of its face, away from the arms */
export const crownFace = (rings: Rings) => {
  const profile = crownProfile(rings);
  return (r: number) => rings.z + profile(r);
};

/** What fills the joint, under the surface of the arms */
export function jointTongues({ z }: Rings): Relief[] {
  return FOUR_ARMS.map((a) => {
    const [cos, sin] = [Math.cos(degToRad(a)), Math.sin(degToRad(a))];
    const inside: Field = (px, py) =>
      Math.min(
        10.6 - Math.abs(py * cos - px * sin),
        3 - Math.abs(px * cos + py * sin - JOINT),
      );
    const [x, y] = [JOINT * cos, JOINT * sin];
    return {
      inside,
      top: (px, py) =>
        z +
        JOINT_CREST -
        1.4 -
        RIDGE_SLOPE * soft(Math.abs(py * cos - px * sin) - JOINT_FLAT, 2.2),
      bottom: () => z + 0.9,
      bounds: [x - 13, y - 13, x + 13, y + 13],
      step: 2,
      edges: [],
    };
  });
}

const LEFT_WIDE = through([
  [0, 22.4],
  [12, 22.6],
  [40, 21.4],
  [100, 19.3],
  [140, 18.6],
  [DRAWN, 18.5],
]);
const LEFT_FLAT = through([
  [0, 14.6],
  [40, 14.4],
  [80, 13.6],
  [120, 13],
]);
const LEFT_FLANK = through([
  [15, 1.4],
  [40, 1.05],
  [60, 0.65],
  [85, 0.25],
  [115, 0],
]);
const LEFT_RISE = through([
  [0, 0],
  [20, 0.03],
  [40, 0.13],
  [60, 0.36],
  [80, 0.57],
  [100, 0.74],
  [120, 0.9],
  [150, 1],
]);
const LEFT_UNDER = through([
  [22, HUB_FACE - 18.5],
  [40, HUB_FACE - 16.8],
  [60, 52.6],
  [80, 56],
  [100, 58.6],
  [125, 60.8],
  [150, PEDAL_FACE - 12.5],
]);

/** Arm without its holes: outline, faces; x from the spindle to the pedal */
export interface ArmShape {
  outline: Field;
  /** Height of the middle of the face */
  face: (x: number) => number;
  /** Heights, at a distance from the outline */
  top: (d: number, x: number, y: number) => number;
  bottom: (d: number, x: number, y: number) => number;
  edges: number[];
  step?: number;
  ridged?: boolean;
}

/** Left arm, whose outline at the spindle is completed by the split end */
export function forgedLeft(length: number): ArmShape {
  const outer = (x: number) => face(LEFT_RISE, drawn(x, length));
  return {
    outline: tapered(LEFT_WIDE, length),
    face: outer,
    top: (d, x, y) => {
      const s = drawn(x, length);
      const beside = Math.abs(y) - LEFT_FLAT(s);
      // The end goes down to the bolts
      return (
        outer(x) -
        LEFT_FLANK(s) * soft(beside, 2) -
        0.7 * soft(-19 - x, 2.5) -
        roundOff(d, 2.4)
      );
    },
    bottom: (d, x) => LEFT_UNDER(drawn(x, length)) + roundOff(d, 2.5),
    edges: [0.3, 0.9, 2.4],
    step: 2.4,
    ridged: true,
  };
}

/* SRAM: molded carbon, wide at the spindle, with a long slender bevel */

const CARBON_WIDE = through([
  [0, 24.4],
  [30, 23.2],
  [70, 21],
  [120, 18.6],
  [DRAWN, 17.8],
]);
const CARBON_BEVEL = through([
  [0, 5.2],
  [40, 5],
  [100, 3.4],
  [DRAWN, 2.2],
]);
const CARBON_RISE = through([
  [15, 0],
  [40, 0.05],
  [60, 0.2],
  [80, 0.47],
  [100, 0.76],
  [120, 0.94],
  [140, 1],
]);
const CARBON_UNDER = through([
  [25, HUB_FACE - 15],
  [54, 53.4],
  // Outside of the cage of the front derailleur
  [90, PEDAL_FACE - 12.5],
]);

export function moldedArm(length: number): ArmShape {
  const outer = (x: number) => face(CARBON_RISE, drawn(x, length));
  return {
    outline: tapered(CARBON_WIDE, length),
    face: outer,
    top: (d, x) => {
      const bevel = CARBON_BEVEL(drawn(x, length));
      return outer(x) - 0.75 * soft(bevel - d, 1.2) - roundOff(d, 1.6);
    },
    bottom: (d, x) => CARBON_UNDER(drawn(x, length)) + roundOff(d, 3),
    edges: [0.8, 1.6, 3.4, 5.4],
    step: 2.6,
  };
}
