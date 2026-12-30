import * as THREE from "three";
import type { RoadParts } from "../../sim/road/parts.ts";
import { splined } from "../shapes.ts";
import type { Ray } from "./blade.ts";
import type { HoodShape } from "./cockpit.ts";

const smooth = THREE.MathUtils.smoothstep;

/** Side view of the hood, from its mouth on the bar to the tip of the horn */
const HOOD: [number, number][] = [
  [-17, 25],
  [-8, 25],
  [10, 19.5],
  [30, 14.6],
  [50, 12.6],
  [67, 18],
  [81, 30],
  [94, 38],
  [106, 37],
  [117, 27],
  [121, 13],
  [115, 0],
  [105, -12],
  [98, -27],
  [84, -31],
  [58, -28],
  [30, -28],
  [8, -25],
  [-9, -14],
];

/** What is not covered by the rubber: it holds the pivot of the lever */
const BRACKET: [number, number][] = [
  [68, -40],
  [66, -24],
  [74, -9],
  [92, -5],
  [108, 7],
  [130, 14],
  [130, -40],
];
const PIVOT: [number, number] = [82, -18];

/** Values of a slow function, computed only once */
function tabulated(f: (x: number) => number, from: number, to: number) {
  const count = 256;
  const step = (to - from) / count;
  const values = Float64Array.from({ length: count + 1 }, (_, i) =>
    f(from + i * step),
  );
  return (x: number) => {
    const k = Math.min(Math.max((x - from) / step, 0), count);
    const i = Math.min(Math.floor(k), count - 1);
    return values[i] + (values[i + 1] - values[i]) * (k - i);
  };
}

/** Half width of the hood; its horn leans towards the middle of the bar */
const hoodWidth = tabulated(
  splined([-17, 17.6], [15, 17], [45, 14.8], [92, 16.5], [121, 13]),
  -20,
  126,
);
const hoodLean = tabulated(
  splined([-15, 0], [55, 0], [95, -4], [121, -6]),
  -20,
  126,
);

/** Without a brand */
export const CUSTOM_HOOD: HoodShape = {
  palm: [22, 18],
  outline: HOOD,
  mouth: 2,
  bracket: BRACKET,
  pivot: PIVOT,
  pitch: 0.09,
  width: hoodWidth,
  lean: hoodLean,
  // Its rubber goes over the tape, with a thin lip
  edge: tabulated(splined([-17, 6], [30, 11]), -20, 126),
  // Where the palm and the fingers are
  ribs: (x, y) => {
    const u = x * 0.35 + y;
    return y < -1 && u < 4 && u > -22 && x > 2 && x < 60
      ? 0.7 *
          (0.5 + 0.5 * Math.cos((u * 2 * Math.PI) / 5)) ** 2 *
          smooth(x, 2, 14) *
          (1 - smooth(x, 44, 60)) *
          smooth(-y, 1, 4)
      : 0;
  },
  lever: {
    buttons: [
      [86, -48],
      [79, -48],
      [66, -55],
      [57, -64],
      [54, -82],
      [58, -98],
      [65, -101],
      [74, -84],
    ],
    gap: [
      [50, -74.6],
      [90, -60.6],
      [90, -61.5],
      [50, -75.5],
    ],
    // Wraps the fingers, then curls forwards at its end
    blade: [
      [93, -14, -3.5],
      [92.5, -31, -3],
      [88, -48, -1],
      [81, -66, 2],
      [74, -84, 6],
      [68.5, -99, 9.5],
      [66.5, -110, 12],
      [68, -120, 14],
    ],
    text: "BIKE3D",
  },
};

/* Levers of the real bikes, traced on side views from the bar */

/** Between two values, smoothly, from a place to another */
const eased = (v: number, [a, from]: Pair, [b, to]: Pair) =>
  from + (to - from) * smooth(v, a, b);

type Pair = [number, number];

/** Line on the inner side of a hood, whose place is seen from the side */
const onInnerSide = (points: Pair[]): Ray[] =>
  points.map(([x, y]) => ({
    from: new THREE.Vector3(x, y, -32),
    to: new THREE.Vector3(x, y, 0),
  }));

/** Between points, with others in the middle of them */
const refined = (points: Pair[], parts: number): Pair[] => [
  ...points.slice(1).flatMap(([x1, y1], i) => {
    const [x0, y0] = points[i];
    return Array.from({ length: parts }, (_, k): Pair => {
      const t = k / parts;
      return [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t];
    });
  }),
  points[points.length - 1],
];

/** Parts of parallel lines which are in an outline, on the outer side */
const hatched = (
  outline: Pair[],
  /** Direction of the lines, in degrees, and distance between them */
  angle: number,
  step: number,
): Ray[][] => {
  const a = THREE.MathUtils.degToRad(angle);
  const [c, s] = [Math.cos(a), Math.sin(a)];
  const turned = outline.map(([x, y]): Pair => [x * c + y * s, y * c - x * s]);
  const across = turned.map(([, v]) => v);
  const count = (Math.max(...across) - Math.min(...across)) / step;
  return Array.from({ length: Math.ceil(count) - 1 }, (_, i) => {
    const v = Math.min(...across) + step * (i + 1);
    const ends = turned.flatMap(([u1, v1], k) => {
      const [u0, v0] = turned[(k || turned.length) - 1];
      return v0 < v === v1 < v ? [] : [u0 + ((u1 - u0) * (v - v0)) / (v1 - v0)];
    });
    const line = [Math.min(...ends), Math.max(...ends)].map(
      (u): Pair => [u * c - v * s, u * s + v * c],
    );
    return refined(line, 4).map(([x, y]) => ({
      from: new THREE.Vector3(x, y, 32),
      to: new THREE.Vector3(x, y, -10),
    }));
  });
};

const DI2_PADDLE_LINES = hatched(
  [
    [88.2, -29],
    [85.2, -35.4],
    [84.6, -44],
    [82.8, -64],
    [83.4, -70.5],
    [85.6, -77],
    [89.2, -66],
    [90.6, -52],
    [92, -36],
    [91.4, -31],
  ],
  32,
  1.7,
);

/** Lozenges in the corner under the finger */
const SRAM_PADDLE_LINES = [-58, 14].flatMap((angle) =>
  hatched(
    [
      [68, -34.4],
      [63.6, -39.6],
      [62.2, -45],
      [63.6, -55],
      [65.2, -63.6],
      [68.4, -66],
      [81, -60.2],
      [76, -48],
    ],
    angle,
    angle > 0 ? 4.6 : 3.4,
  ),
);

/** Lines under the palm, in two groups: the second one turns upwards */
const DI2_LINES: Ray[][] = [
  ...Array.from({ length: 9 }, (_, i): Pair[] => [
    [29 + 1.25 * i, -2.2 - 1.05 * i],
    [39.5 + 1.4 * i, 1 - 0.95 * i],
  ]),
  ...Array.from({ length: 10 }, (_, i): Pair[] => [
    [43.5 + 1.4 * i, 1.6 - 0.8 * i],
    [50 + 2.1 * i, 3.2 - 0.75 * i],
    [52 + 2.2 * i, 4.4 - 0.6 * i],
    [54.5 + 2.5 * i, 6.4 - 0.1 * i],
  ]),
].map((line) => onInnerSide(refined(line, 3)));

/** Outer side of the blade of the Di2, downwards from its pivot */
const di2Outside = tabulated(
  splined(
    [-101, 3.5],
    [-95, 4.6],
    [-88, 5.7],
    [-75, 8.3],
    [-62, 9.8],
    [-50, 10.9],
    [-35, 12],
    [-22, 12.3],
  ),
  -112,
  8,
);

const DI2_WIDTH = tabulated(
  splined(
    [-13, 18.5],
    [10, 18.5],
    [30, 18],
    [50, 16.8],
    [70, 16.3],
    [100, 15.3],
    [121, 13.8],
  ),
  -20,
  126,
);

/** Shimano Di2: from photos of the 105 and sections of the Dura-Ace */
export const DI2_HOOD: HoodShape = {
  palm: [30, 22.5],
  outline: [
    [-13, 24],
    [-8, 26],
    [5, 24],
    [22, 22.4],
    [40, 22.2],
    [54, 23.2],
    [63, 26.2],
    [71, 32.5],
    [79, 42],
    [86, 50.5],
    [91, 55],
    [97, 55.8],
    [104, 53],
    [113, 48.3],
    [119, 44.2],
    [121.6, 39.5],
    [121, 34],
    [117, 28],
    [111, 19.5],
    [107.4, 12.5],
    [106.4, 5.6],
    [104, 3.2],
    [99, 0.2],
    [94.5, -2.6],
    [88, -3.4],
    [83, -3.2],
    [79.5, -5.9],
    [75, -6.6],
    [64, -6.6],
    [54, -8],
    [46, -10.8],
    [38, -16],
    [29, -22],
    [18, -21],
    [6, -14],
    [-5, -3],
    [-11, 10],
  ],
  // Under the oblique joint, up to the front of the horn
  mouth: 3,
  bracket: [
    [74.5, -8.5],
    [88.5, 11.5],
    [103.5, 29],
    [105.4, 30.6],
    [108, 31],
    [118, 27],
    [132, 21],
    [132, -14],
    [76, -14],
  ],
  pivot: [90.4, 3.6],
  // Narrower under the palm
  width: (x, y) => {
    const under = Math.max(0, 16 - y);
    return DI2_WIDTH(x) - (0.16 * under ** 2) / (under + 14);
  },
  lean: tabulated(
    splined([-13, -4.5], [10, -4], [30, -2], [50, 0], [95, 0.3], [121, 0]),
    -20,
    126,
  ),
  edge: (x, y) =>
    x > 72
      ? eased(y, [2, 4.5], [22, 11.5])
      : eased(x, [50, 9], [72, eased(y, [2, 4.5], [22, 11.5])]),
  lever: {
    pieces: [
      // Cover in front, over the top of the blade
      [
        [88.5, 11.5],
        [103.5, 29],
        [105.4, 30.6],
        [108, 31],
        [118, 27],
        [132, 21],
        [132, -14],
        [99.6, -14],
        [99.6, 0.2],
        [97.4, 4.6],
        [94, 8.6],
        [91.4, 10.6],
      ],
      // Around the pivot
      [
        [74.5, -8.5],
        [88.5, 11.5],
        [91.4, 10.6],
        [94, 8.6],
        [97.4, 4.6],
        [99.6, 0.2],
        [99.6, -14],
        [76, -14],
      ],
    ],
    slot: {
      outline: [
        [86, -12],
        [86, 1.5],
        [104.9, 6.5],
        [105.4, 0],
        [108, -12],
      ],
      half: 9.8,
    },
    lines: DI2_LINES,
    blade: {
      stations: [
        { front: [101, 10], back: [84, 9], across: [-9, 9], round: 4 },
        { front: [103.9, 3], back: [85, 3], across: [-9, 9], round: 4 },
        { front: [105.9, -4], back: [88.3, -4], across: [-9, 9], round: 4 },
        {
          front: [106.3, -10],
          back: [89.1, -10],
          across: [-8.9, 9.1],
          round: 4,
        },
        {
          front: [105.8, -16],
          back: [89.1, -16],
          across: [-8.6, 10.6],
          round: 4.3,
        },
        {
          front: [104.4, -22],
          back: [89, -22],
          across: [-8.3, 12.2],
          round: 4.6,
        },
        {
          front: [103, -28.5],
          back: [89, -28.5],
          across: [-7.9, 12.3],
          round: 5,
          lips: [0, 3.4],
        },
        {
          front: [101.7, -35],
          back: [89, -35],
          across: [-7.5, 12],
          round: 5,
          lips: [0, 5],
        },
        {
          front: [98.6, -50],
          back: [88.7, -50],
          across: [-6.8, 10.9],
          round: 4.8,
          lips: [0, 3.7],
        },
        {
          front: [96.1, -62],
          back: [88.3, -62],
          across: [-6.6, 9.8],
          round: 4.5,
          lips: [0, 2.9],
        },
        {
          front: [94.2, -74.5],
          back: [87, -75],
          across: [-7, 8.3],
          round: 4.2,
          lips: [0, 2.5],
        },
        {
          front: [93, -84],
          back: [85.4, -85],
          across: [-7.4, 6.4],
          round: 4,
          lips: [0, 0.6],
        },
        {
          front: [93.4, -89.5],
          back: [84.3, -92.5],
          across: [-7.8, 5.4],
          round: 4,
        },
        {
          front: [95, -94.5],
          back: [86.3, -98.2],
          across: [-8.1, 4.7],
          round: 4,
        },
        {
          front: [97.4, -98.8],
          back: [90.3, -103],
          across: [-8.4, 4],
          round: 4,
        },
        {
          front: [99.9, -102.6],
          back: [94.9, -107],
          across: [-8.5, 3.5],
          round: 4,
        },
      ],
      ends: [2, 4.5],
      painted: [0, 0],
      text: { on: "front", at: 0.48, height: 7.5 },
    },
    paddles: [
      // Ribbed one, along the blade
      {
        outline: [
          [89.2, -24.7],
          [87.2, -30],
          [84.3, -34.5],
          [83.6, -44],
          [81.8, -64],
          [82.4, -71],
          [84.8, -78.6],
          [86.4, -80.6],
          [87.6, -78],
          [90.2, -66],
          [91.6, -52],
          [93, -36],
          [92.6, -31],
          [91, -27],
        ],
        outer: (_x, y) => di2Outside(y) + 0.7,
        lines: DI2_PADDLE_LINES,
        thickness: 3.4,
        round: 0.8,
      },
      // Smooth one, behind it: its rear edge is higher
      {
        outline: [
          [82.3, -36.2],
          [70.6, -45.6],
          [68.2, -48.5],
          [67.6, -52.5],
          [69.6, -67.5],
          [72, -75],
          [82.2, -91],
          [83.2, -90.6],
          [85.8, -83],
          [82.4, -74.5],
          [80.7, -66],
          [82.7, -39],
        ],
        outer: (x, y) =>
          di2Outside(y) + eased(x - 0.16 * (y + 52), [68, 1.9], [77, 0.3]),
        thickness: 3.6,
      },
      // Their switches, screwed on the inside of the blade
      {
        outline: [
          [97.5, -30],
          [88.5, -31.5],
          [72.6, -44.5],
          [71.6, -48.5],
          [76.6, -57.5],
          [79, -66],
          [91, -66],
        ],
        outer: (_x, y) => di2Outside(y) - 2.2,
        thickness: 13,
        round: 1.4,
      },
      {
        outline: [
          [95, -33.5],
          [88.3, -34],
          [75.4, -44.8],
          [74.6, -48],
          [79.3, -54.6],
          [92, -56],
        ],
        outer: (_x, y) => di2Outside(y) - 14.4,
        thickness: 1.8,
        round: 0.6,
      },
    ],
    pins: [
      {
        from: [90.4, 3.6, -14.9],
        to: [90.4, 3.6, 15.4],
        radius: 2.9,
        material: "black",
      },
      {
        from: [90.4, 3.6, -15],
        to: [90.4, 3.6, 15.5],
        radius: 1.4,
        material: "pit",
      },
      {
        from: [85.6, -36.2, 0],
        to: [85.6, -36.2, -4.9],
        radius: 1.3,
        material: "black",
      },
      {
        from: [79.2, -52, 0],
        to: [79.2, -52, -5.8],
        radius: 1.3,
        material: "black",
      },
    ],
  },
};

/** Top of the grip of the SRAM, from its mouth to its horn */
const SRAM_TOP = new THREE.CatmullRomCurve3(
  [
    [-27, 26.3],
    [-10, 29.8],
    [8, 33],
    [22, 36.3],
    [32, 41],
    [38.5, 47],
    [41.2, 51],
  ].map(([x, y]) => new THREE.Vector3(x, y)),
);

/**
 * Line around the grip of the SRAM. Its places are along its top, in mm, and
 * around its middle from there, in degrees.
 */
const aroundGrip = (places: [along: number, angle: number][]): Ray[] => {
  const length = SRAM_TOP.getLength();
  return places.flatMap(([d, angle]) => {
    if (d < 0 || d > length) return [];
    const top = SRAM_TOP.getPointAt(d / length);
    const { x, y } = SRAM_TOP.getTangentAt(d / length);
    const a = THREE.MathUtils.degToRad(angle);
    const out = new THREE.Vector3(
      -y * Math.cos(a),
      x * Math.cos(a),
      Math.sin(a),
    );
    const middle = top.add(new THREE.Vector3(y, -x).multiplyScalar(14));
    return [{ from: middle.clone().addScaledVector(out, 26), to: middle }];
  });
};

/** Across the top, then crossed by others on the sides: lozenges */
const SRAM_LINES: Ray[][] = [
  ...Array.from({ length: 31 }, (_, i) =>
    aroundGrip(
      Array.from({ length: 21 }, (_, k) => {
        const angle = (k - 10) * 10;
        return [1.5 + 2.7 * i + 6 * (angle / 100) ** 2, angle];
      }),
    ),
  ),
  ...[1, -1].flatMap((side) =>
    Array.from({ length: 31 }, (_, i) =>
      aroundGrip(
        Array.from({ length: 10 }, (_, k) => [
          2 + 2.7 * i + 17 * (1 - k / 9),
          side * (27 + 8.2 * k),
        ]),
      ),
    ),
  ),
];

/** Outer side of the blade of the SRAM, which leans outwards */
const sramOutside = tabulated(
  splined(
    [-94, 22],
    [-75, 21.4],
    [-55, 20.3],
    [-40, 19.8],
    [-22, 19],
    [-12, 17.8],
    [0, 15.6],
    [8, 13.6],
    [20, 11.5],
  ),
  -104,
  40,
);

/** SRAM eTap AXS, with its battery in a tall horn: from photos of the Force */
export const SRAM_HOOD: HoodShape = {
  palm: [2, 32],
  outline: [
    [-31, 23.5],
    [-28.5, 26.4],
    [-20, 28],
    [-5, 30.8],
    [12, 33.8],
    [23, 36.6],
    [32, 41],
    [38.5, 47],
    [43, 54.5],
    [45.6, 63],
    [46.8, 72],
    [47.4, 78],
    [49.4, 81.4],
    [54, 83.2],
    [64, 84.6],
    [76, 84.4],
    [88, 82.4],
    [94.5, 80.6],
    [97.6, 78.6],
    [98.3, 75],
    [96.5, 67.5],
    [92.8, 53],
    [89.4, 39.5],
    [88.2, 36.2],
    [85.5, 34.8],
    [82.8, 33],
    [80.4, 27],
    [77.4, 18.8],
    [74.2, 15.2],
    [67.5, 11.8],
    [61, 8.9],
    [56.6, 8.4],
    [54, 5.6],
    [51, -0.5],
    [48, -2.6],
    [38, -6.2],
    [26, -11],
    [17.5, -15.6],
    [13, -16.6],
    [4, -11.5],
    [-8, -2.5],
    [-20, 9.5],
  ],
  mouth: 2,
  bracket: [
    [54.2, 6],
    [89, 81],
    [92, 90],
    [112, 90],
    [112, -5],
    [52, -5],
  ],
  pivot: [75.9, 25.9],
  pitch: -0.17,
  width: tabulated(
    splined([-31, 16.9], [35, 16.9], [55, 15.6], [75, 15], [98, 14.6]),
    -36,
    103,
  ),
  lean: tabulated(
    splined([-31, 1.9], [30, 1.9], [55, 0.8], [75, 0], [98, 0]),
    -36,
    103,
  ),
  // The horn is round, but not its top nor the edges around the blade
  edge: (x, y) =>
    eased(
      x,
      [44, 11.5],
      [
        64,
        y > 55
          ? eased(y, [62, 13.5], [80, 8])
          : eased(y, [14, 3.5], [48, 13.5]),
      ],
    ),
  lever: {
    pieces: [
      [
        [54.2, 6],
        [89, 81],
        [92, 90],
        [112, 90],
        [112, -5],
        [52, -5],
      ],
    ],
    lines: SRAM_LINES,
    blade: {
      stations: [
        {
          front: [87.1, 33.4],
          back: [78.5, 33.4],
          across: [-9.6, 9.6],
          round: 5,
        },
        {
          front: [86.9, 28],
          back: [72, 28],
          across: [-10.6, 10.6],
          round: 7.5,
        },
        {
          front: [86.3, 20],
          back: [68, 20],
          across: [-10.4, 11.5],
          round: 8.5,
        },
        {
          front: [86.4, 13],
          back: [68, 12.6],
          across: [-9.5, 12.8],
          round: 8.8,
        },
        {
          front: [87.2, 7],
          back: [73.2, 5.6],
          across: [-8.7, 13.9],
          round: 8.8,
        },
        {
          front: [88.6, 0],
          back: [76.7, -1.4],
          across: [-7.4, 15.6],
          round: 8.8,
        },
        {
          front: [91.4, -10.5],
          back: [79.6, -12],
          across: [-5.7, 17.5],
          round: 8.8,
        },
        {
          front: [93.7, -21.5],
          back: [81, -22.4],
          across: [-4.1, 18.9],
          round: 8.8,
          lips: [0, 0],
        },
        {
          front: [94.7, -30.5],
          back: [81.9, -31],
          across: [-2.6, 19.4],
          round: 8.8,
          lips: [-1.5, 0],
        },
        {
          front: [95.1, -36],
          back: [82.4, -36.4],
          across: [-1.7, 19.7],
          round: 8.8,
          lips: [-7.6, 0],
        },
        {
          front: [95.3, -40.6],
          back: [82.8, -41],
          across: [-1, 19.8],
          round: 8.8,
          lips: [-9.6, 0],
        },
        {
          front: [95.5, -45.2],
          back: [83.2, -45.6],
          across: [-0.3, 19.9],
          round: 8.7,
          lips: [-7.6, 0],
        },
        {
          front: [95.7, -51],
          back: [83.7, -51.4],
          across: [0.6, 20.1],
          round: 8.6,
          lips: [-1.5, 0],
        },
        {
          front: [96, -58],
          back: [84.3, -58.5],
          across: [1.7, 20.5],
          round: 8.4,
          lips: [0, 0],
        },
        {
          front: [96.3, -66],
          back: [85.4, -67.4],
          across: [3, 20.9],
          round: 8,
        },
        {
          front: [97.2, -75],
          back: [87.5, -77.6],
          across: [4.5, 21.4],
          round: 7.6,
        },
        {
          front: [99.6, -81.6],
          back: [91.2, -86],
          across: [5.7, 21.7],
          round: 7.2,
        },
        {
          front: [103.2, -86.8],
          back: [96, -92.6],
          across: [6.8, 21.9],
          round: 7,
        },
        {
          front: [107.4, -90.8],
          back: [101.2, -97.4],
          across: [7.6, 22],
          round: 6.8,
        },
        {
          front: [110.4, -93.4],
          back: [104.8, -99.9],
          across: [8, 22],
          round: 6.6,
        },
      ],
      ends: [1.6, 5],
      painted: [0.012, 0.83],
      text: { on: "side", at: 0.52, height: 7, color: "#1b1c1e" },
    },
    paddles: [
      {
        // Hung from the pivot by its curved arm
        outline: [
          [71, 21],
          [66, 13.6],
          [71.2, 7.6],
          [74.7, 1.6],
          [76.8, -5],
          [78, -12.5],
          [78, -19],
          [76.4, -24],
          [72.6, -28.4],
          [64.6, -35.2],
          [61.5, -39.6],
          [60.7, -45],
          [62, -55],
          [63.6, -64],
          [65.6, -67],
          [68.6, -68],
          [71.6, -67],
          [84, -60.4],
          [83, -47],
          [81.6, -32],
          [80.4, -20],
          [79, -12],
          [76, -1.5],
          [72.8, 5],
          [69.5, 10.5],
          [73, 19],
        ],
        outer: (_x, y) => sramOutside(y) - 0.25,
        lines: SRAM_PADDLE_LINES,
        thickness: 4.8,
        under: {
          outline: [
            [71, 21],
            [69, 12],
            [74.5, 2],
            [78, -8],
            [79, -20],
            [80.5, -32],
            [82, -47],
            [83, -59.5],
            [89, -57],
            [87, -30],
            [84, -8],
            [80, 4],
            [77, 18],
          ],
          by: 2.4,
        },
      },
    ],
    pins: [
      // Hole of the pivot, half hidden by the bracket
      {
        from: [76.2, 25.6, -10.9],
        to: [76.2, 25.6, 11.4],
        radius: 4.6,
        material: "pit",
      },
      {
        from: [80, -40.2, 1.5],
        to: [80, -40.6, -1.25],
        radius: 3.5,
        material: "anodized",
      },
      {
        from: [80, -40.2, 1.5],
        to: [80, -40.6, -1.1],
        radius: 4,
        material: "pit",
      },
      {
        from: [66.4, -42.4, 16],
        to: [66.4, -42.4, 14.5],
        radius: 1.4,
        material: "black",
      },
      {
        from: [68.6, -63, 17],
        to: [68.6, -63, 15.5],
        radius: 1.4,
        material: "black",
      },
      {
        from: [71.6, -51.5, 16],
        to: [71.6, -51.5, 13.2],
        radius: 2,
        material: "black",
      },
    ],
  },
};

/** Shimano with cables, whose whole brake lever turns to shift */
export const STI_HOOD: HoodShape = {
  palm: [0, 38],
  outline: [
    [-28, 31],
    [-15, 35],
    [0, 37],
    [15, 41],
    [30, 47],
    [40, 55],
    [45, 67],
    [49, 77],
    [56, 81.5],
    [65, 82.5],
    [77, 79.5],
    [83, 73],
    [86, 66],
    [88, 51],
    [79, 35],
    [70, 25],
    [62, 17],
    [47, 9],
    [38, -1],
    [28, -11],
    [5, -1],
    [-5, 11],
    [-20, 22],
  ],
  mouth: 3,
  bracket: [
    [62, 5],
    [60, 26],
    [65, 48],
    [73, 60],
    [84, 67],
    [112, 67],
    [112, 5],
  ],
  pivot: [64, 25],
  pitch: -0.21,
  width: splined([-28, 16.5], [10, 17], [45, 16.5], [70, 17], [88, 14]),
  lean: splined([-28, 0], [20, 0], [60, -4], [88, -6]),
  lever: {
    buttons: [
      [71, 4],
      [70, -10],
      [64, -29],
      [69, -43],
      [78, -54],
      [90, -61],
      [94, -58],
      [86, -43],
      [82, -26],
      [81, 4],
    ],
    blade: [
      [81, 40, -3.5],
      [83, 22, -3.5],
      [85, 2, -2],
      [85.5, -20, 1],
      [87, -42, 6],
      [94, -57, 10],
      [105, -69, 14],
    ],
  },
};

/** Campagnolo has the one of the first bike, for want of photos of its own */
export const HOODS = {
  di2: DI2_HOOD,
  sram: SRAM_HOOD,
  sti: STI_HOOD,
  custom: CUSTOM_HOOD,
} satisfies Record<string, HoodShape>;

export type HoodName = keyof typeof HOODS;

/** The levers come with the groupset, whatever the bike */
/** What the hands use, which comes with the groupset */
export interface Controls {
  /** Levers of a drop bar */
  hood: HoodName;
  /** Of a flat bar */
  shifters: Shifters;
}

export interface Shifters {
  /** With a cable, electric, or the wireless pod of SRAM */
  kind: "trigger" | "switch" | "pod";
  /** Gears written on it, 1 when it shows none, 0: no shifter on this side */
  left: number;
  right: number;
}

export function controlsOf(parts: RoadParts): Controls {
  const { control, style, chainrings, cassette } = parts;
  const hood = hoodOf(parts);
  const double = chainrings.length > 1;
  if (control !== "cable") {
    const kind = style === "sram" ? "pod" : "switch";
    return { hood, shifters: { kind, left: double ? 1 : 0, right: 1 } };
  }
  const left = double ? chainrings.length : 0;
  return { hood, shifters: { kind: "trigger", left, right: cassette.length } };
}

export function hoodOf({
  style,
  control,
}: Pick<RoadParts, "style" | "control">): HoodName {
  if (style === "sram") return "sram";
  if (style === "campagnolo") return "custom";
  return control === "cable" ? "sti" : "di2";
}
