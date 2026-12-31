import * as THREE from "three";
import { type Drawing, artwork, decal } from "../decals.ts";
import type { Materials } from "../materials.ts";
import {
  type Solid,
  box,
  carve,
  melt,
  polygonField,
  sculpt,
  slab,
} from "../sculpt.ts";
import { layer, skinOf, trim, turnOver } from "./peel.ts";
import { SOLE } from "./pose.ts";
import { Part, curveThrough, ellipse, sweep, v3 } from "../shapes.ts";
import { heights } from "../road/pedal-parts.ts";

/*
 * Shoes for clipless pedals, after the Shimano S-PHYRE RC910, for the road, and
 * RX910, for gravel: traced on photos of their sides, tops and soles, size 43.
 * Tables: x from the heel, y from the ground, mm. The part has its origin on the
 * ankle, the right foot is drawn, and the left one is its mirror.
 */

/** plain: the one for the road without its cleat, for toe clips */
export type ShoeKind = "road" | "gravel" | "plain";
type Points = [number, number][];

/** From the axle of the pedal to the sole, mm: right on the cage of toe clips */
export const SOLES: Record<ShoeKind, number> = {
  road: SOLE,
  gravel: SOLE,
  plain: 10.2,
};

/** From the back of the heel to the ankle */
const ANKLE = 72;

interface Shape {
  /** The ground under the ankle */
  low: number;
  /** Lowest line of the upper, and the highest one, above the open ankle */
  bottom: Points;
  ridge: Points;
  /** Edge around the ankle */
  collar: Points;
  /** Top edge of the heel cup */
  cup: Points;
  /** Front edge of the panel which closes over the instep: x for each y */
  panel: Points;
  /** Of its edge on the outer side: z */
  flap: number;
  /** Where the dials are, on the outer side */
  dials: Points;
}

const ROAD: Shape = {
  low: 70,
  bottom: [
    ...([
      [0, 24],
      [6, 15],
      [14, 9],
      [25, 6],
      [135, 6],
    ] as Points),
    ...([
      [175, 2],
      [201, 0],
      [222, 4],
      [240, 10],
    ] as Points),
    ...([
      [260, 17],
      [275, 25],
      [281, 30],
    ] as Points),
  ],
  ridge: [
    ...([
      [0, 150],
      [75, 150],
      [90, 134],
      [108, 118],
    ] as Points),
    ...([
      [119, 110],
      [155, 90.6],
      [199, 68],
      [222, 58],
    ] as Points),
    ...([
      [240, 54.5],
      [262, 52],
      [274, 45],
      [281, 36],
    ] as Points),
  ],
  collar: [
    ...([
      [0, 91],
      [14, 93],
      [33, 95],
      [48, 85],
    ] as Points),
    ...([
      [62, 72],
      [75, 68],
      [90, 71],
      [105, 86],
    ] as Points),
    ...([
      [113, 100],
      [119, 112],
      [122, 150],
    ] as Points),
  ],
  cup: [
    [0, 56],
    [40, 46],
    [66, 35],
    [81, 20],
    [87, 6],
    [88, -20],
  ],
  panel: [
    [0, 132],
    [16, 144],
    [35, 152],
    [56, 168],
    [72, 186],
    [120, 186],
  ],
  flap: 15,
  dials: [
    [119, 67],
    [187, 53],
  ],
};

/** Without a cleat, the sole lies flat on both plates of the cage */
const PLAIN: Shape = {
  ...ROAD,
  bottom: [
    ...([
      [0, 24],
      [6, 15],
      [14, 9],
      [25, 6],
    ] as Points),
    ...([
      [130, 6],
      [152, 2],
      [240, 2],
      [256, 10],
    ] as Points),
    ...([
      [268, 18],
      [276, 25],
      [281, 30],
    ] as Points),
  ],
};

const GRAVEL: Shape = {
  // On the pedal body, by the blocks of the sole
  low: 80,
  bottom: [
    ...([
      [0, 26],
      [6, 17],
      [14, 12],
      [25, 10],
      [72, 9],
    ] as Points),
    ...([
      [135, 10],
      [168, 14],
      [200, 16],
      [226, 20],
    ] as Points),
    ...([
      [250, 27],
      [268, 34],
      [281, 41],
    ] as Points),
  ],
  ridge: [
    ...([
      [0, 150],
      [75, 150],
      [90, 134],
      [106, 118],
    ] as Points),
    ...([
      [115, 111],
      [140, 98],
      [168, 84],
      [199, 71],
    ] as Points),
    ...([
      [222, 65],
      [240, 63],
      [262, 62],
      [275, 55],
      [281, 47],
    ] as Points),
  ],
  collar: [
    ...([
      [0, 88],
      [18, 90],
      [33, 91],
      [48, 82],
    ] as Points),
    ...([
      [62, 71],
      [75, 68],
      [88, 71],
      [101, 86],
    ] as Points),
    ...([
      [109, 100],
      [115, 112],
      [118, 150],
    ] as Points),
  ],
  cup: [
    [0, 62],
    [25, 63],
    [44, 59],
    [61, 41],
    [72, 19],
    [74, 6],
    [75, -20],
  ],
  panel: [
    [0, 126],
    [16, 129],
    [42, 151],
    [63, 170],
    [80, 176],
    [120, 176],
  ],
  flap: 20,
  dials: [
    [127, 85],
    [163, 64],
  ],
};

/** Half widths: outer side, then inner one, from a middle line: see DRIFT */
const WIDTHS: [number, number, number][] = [
  ...([
    [0, 0, 0],
    [3, 12, 12],
    [8, 19.5, 19.5],
    [15, 25, 25],
  ] as const),
  ...([
    [35, 32.5, 32.5],
    [70, 33.7, 33.8],
    [100, 36.7, 36.8],
  ] as const),
  ...([
    [130, 41, 41],
    [160, 47, 44],
    [190, 49.5, 47],
  ] as const),
  ...([
    [210, 48.5, 47.5],
    [230, 45, 45.5],
    [250, 38, 39.5],
  ] as const),
  ...([
    [265, 28, 29],
    [275, 17, 17],
    [281, 0, 0],
  ] as const),
].map(([x, a, b]) => [x, a, b]);

/** Of the middle line, from the one through the cleat, towards the bike */
const DRIFT: Points = [
  ...([
    [0, 3],
    [35, 3],
    [70, 2.2],
    [100, 1.7],
    [135, 0],
  ] as Points),
  ...([
    [205, 0],
    [225, 0.8],
    [250, 3.6],
    [281, 8],
  ] as Points),
];
/** How fast the square of the half width grows at both ends: they are round */
const ROUND = 48;

const STEP = 0.5;
const LONG = 281;
/** A table read fast, with its corners smoothed over a few mm */
function smooth(
  line: (x: number) => number,
  by: number,
): (x: number) => number {
  const n = Math.round(LONG / STEP) + 1;
  const reach = Math.round(by / STEP);
  const out = Float32Array.from({ length: n }, (_, i) => {
    let [sum, all] = [0, 0];
    for (let k = -reach; k <= reach; k++) {
      const w = reach + 1 - Math.abs(k);
      sum += w * line((i + k) * STEP);
      all += w;
    }
    return sum / all;
  });
  return (x) => {
    const at = Math.min(Math.max(x / STEP, 0), n - 1.001);
    const i = Math.floor(at);
    return out[i] + (at - i) * (out[i + 1] - out[i]);
  };
}

/** The heel leans forwards from its roundest height */
const LEAN = smooth(
  heights([
    ...([
      [0, 13],
      [12, 9],
      [25, 3.5],
      [42, 0],
      [56, 1.2],
    ] as Points),
    ...([
      [75, 6.5],
      [94, 14],
      [150, 38],
    ] as Points),
  ]),
  3,
);

/** The upper, without its opening; in the axes of the part */
function lastOf({ low, bottom, ridge }: Shape): Solid {
  const under = smooth(heights(bottom), 6);
  const over = smooth(heights(ridge), 9);
  // Squares, which go on under zero after both ends
  const [outer, inner] = [1, 2].map((c) => {
    const squares = WIDTHS.map((w): [number, number] => [w[0], w[c] ** 2]);
    squares.unshift([-10, -10 * ROUND]);
    squares.push([LONG + 10, -10 * ROUND]);
    const within = smooth(heights(squares), 3);
    return (x: number) =>
      within(x) + ROUND * (Math.min(x, 0) + Math.min(LONG - x, 0));
  });
  const drift = smooth(heights(DRIFT), 8);
  /** Of a point: its formula, which its neighbours use too for the slope */
  let round = false;
  const form = (px: number, py: number, pz: number, first = false) => {
    const y = py + low;
    const fade = Math.min(Math.max((px + ANKLE) / 75, 0), 1);
    const x = px + ANKLE - LEAN(y) * (1 - fade * fade * (3 - 2 * fade));
    const z = pz + drift(x);
    const [b, t] = [under(x), over(x)];
    const middle = b + 0.29 * (Math.min(t, 100) - b);
    const square = (z > 0 ? outer : inner)(x);
    const up = y > middle;
    const v = up ? (y - middle) / (t - middle) : (middle - y) / (middle - b);
    const q = up ? (x < 110 ? 2.5 : Math.max(2.05, 2.5 - (x - 110) / 160)) : 3;
    // The same surface, but this one is smooth at both ends
    if (first) round = square < 700;
    if (round) {
      const left = 1 - v ** q;
      const share = left > 0 ? left ** (2 / q) : left;
      return (z * z - (square > 0 ? square * share : square)) / 500;
    }
    const u = Math.abs(z) / Math.sqrt(Math.max(square, 1));
    return (u ** q + v ** q) ** (1 / q) - 1;
  };
  const e = 0.4;
  return (x, y, z) => {
    const f = form(x, y, z, true);
    // Far from the surface, a rough distance is enough, never too long
    if (f > 0.6 || f < -0.5) return Math.min(8 * f, 40);
    const slope = Math.hypot(
      form(x + e, y, z) - f,
      form(x, y + e, z) - f,
      form(x, y, z + e) - f,
    );
    return Math.max(-40, Math.min(40, (f * e) / Math.max(slope, 0.002)));
  };
}

/** Of the solid, seen from a side (1: outer) or from above, and its slope */
function touch(solid: Solid) {
  const slope = (p: THREE.Vector3) => {
    const at = solid(p.x, p.y, p.z);
    return v3(
      solid(p.x + 0.5, p.y, p.z) - at,
      solid(p.x, p.y + 0.5, p.z) - at,
      solid(p.x, p.y, p.z + 0.5) - at,
    ).normalize();
  };
  const go = (p: THREE.Vector3, way: THREE.Vector3) => {
    for (let i = 0; i < 60; i++)
      p.addScaledVector(way, 0.7 * solid(p.x, p.y, p.z));
    return p;
  };
  return {
    slope,
    side: (x: number, y: number, s: number) =>
      go(v3(x, y, 70 * s), v3(0, 0, -s)),
    back: (y: number, z: number) => go(v3(-85, y, z), v3(1, 0, 0)),
    top: (x: number, z: number) => go(v3(x, 70, z), v3(0, -1, 0)),
  };
}

/** Wide leaning letters, drawn with strokes */
const LETTERS: Record<string, [width: number, ...strokes: Points[]]> = {
  S: [
    1.4,
    [
      [1.4, 1],
      [0.1, 1],
      [0.1, 0.56],
      [1.3, 0.44],
      [1.3, 0],
      [0, 0],
    ],
  ],
  "-": [
    0.45,
    [
      [0, 0.5],
      [0.45, 0.5],
    ],
  ],
  P: [
    1.4,
    [
      [0, 1],
      [1.35, 1],
      [1.35, 0.46],
      [0.3, 0.46],
    ],
    [
      [0.2, 0.62],
      [0.2, 0],
    ],
  ],
  H: [
    1.25,
    [
      [0, 1],
      [0, 0],
    ],
    [
      [1.25, 1],
      [1.25, 0],
    ],
    [
      [0, 0.5],
      [1.25, 0.5],
    ],
  ],
  Y: [
    1.3,
    [
      [0, 1],
      [0.1, 0.46],
      [1.2, 0.46],
      [1.3, 1],
    ],
    [
      [0.65, 0.46],
      [0.65, 0],
    ],
  ],
  R: [
    1.4,
    [
      [0.1, 0],
      [0.1, 0.46],
      [1.35, 0.46],
      [1.35, 1],
      [0, 1],
    ],
    [
      [0.7, 0.46],
      [1.4, 0],
    ],
  ],
  E: [
    1.2,
    [
      [1.3, 1],
      [0, 1],
      [0, 0],
      [1.25, 0],
    ],
    [
      [0, 0.5],
      [1.1, 0.5],
    ],
  ],
};
const wordmark = (color: string): Drawing => ({
  name: `s-phyre ${color}`,
  aspect: 9.2,
  draw(ctx, width, height) {
    // The canvas may be too long to be as wide as it should
    ctx.scale(width / (9.2 * height), 1);
    const k = height * 0.76;
    ctx.strokeStyle = color;
    ctx.lineWidth = 0.25 * k;
    ctx.lineJoin = "miter";
    let x = 0.3;
    for (const letter of "S-PHYRE") {
      const [wide, ...strokes] = LETTERS[letter];
      for (const stroke of strokes) {
        ctx.beginPath();
        stroke.forEach(([a, b], i) => {
          const p = [
            k * (x + a + 0.36 * b),
            height / 2 + k * (0.5 - b),
          ] as const;
          if (i) ctx.lineTo(...p);
          else ctx.moveTo(...p);
        });
        ctx.stroke();
      }
      x += wide + 0.4;
    }
  },
});

const ball = new THREE.SphereGeometry(1, 16, 10);

/** One with a rubber edge which is turned, its cap, and what it stands on */
function addDial(
  part: Part,
  m: Materials,
  at: THREE.Vector3,
  out: THREE.Vector3,
): void {
  const dial = new Part();
  const round = (r0: number, r1: number, high: number, y: number) =>
    new THREE.CylinderGeometry(r0, r1, high, 48).translate(0, y, 0);
  dial.solid(round(13.4, 14.6, 5, 0), m.molded);
  dial.solid(round(11.6, 12.6, 6, 5), m.rubber);
  dial.solid(round(10.7, 11.9, 1.4, 8.6), m.dial);
  // Ribs, for the fingers
  for (let i = 0; i < 30; i++) {
    const a = (i * Math.PI) / 15;
    const rib = dial.solid(new THREE.BoxGeometry(1, 5, 1.3), m.rubber);
    rib.position.set(12.2 * Math.cos(a), 5, 12.2 * Math.sin(a));
    rib.rotation.set(0.35 * Math.sin(a), -a, -0.35 * Math.cos(a));
  }
  dial.position.copy(at);
  dial.quaternion.setFromUnitVectors(v3(0, 1, 0), out);
  part.add(dial);
}

/** side: 1 for the right foot. Around the ankle, x: towards the toes */
export function createShoe(m: Materials, kind: ShoeKind, side: 1 | -1): Part {
  const shoe = new Part();
  /** Mirrored for the left foot, but for what is written */
  const part = new Part();
  part.scale.z = side;
  shoe.add(part);
  const gravel = kind === "gravel";
  const shape = { road: ROAD, gravel: GRAVEL, plain: PLAIN }[kind];
  const { low, dials } = shape;
  const last = lastOf(shape);
  const skin = touch(last);
  const lines = {
    collar: smooth(heights(shape.collar), 5),
    cup: smooth(heights(shape.cup), 3),
    bottom: smooth(heights(shape.bottom), 6),
    panel: heights(shape.panel),
  };
  /** Outside of the shoe, above its collar */
  const open: Solid = (x, y) => 0.7 * (lines.collar(x + ANKLE) - low - y);
  const whole = trim(
    skinOf(sculpt(last, [-76, -low - 3, -53, LONG - ANKLE + 4, 82, 53], 2.3)),
    open,
  );
  /** On the upper: how thick, and what cuts it */
  const cover = (thick: number, material: THREE.Material, ...cuts: Solid[]) =>
    part.solid(layer(cuts.reduce(trim, whole), thick, -0.4), material);
  part.solid(layer(whole, 0, -3), gravel ? m.gravelShoe : m.roadShoe);
  // Its lining, seen around the ankle
  const inside = trim(whole, (x) => 75 - x);
  part.solid(layer(turnOver(inside), 3, 3), m.foam);
  cover(1.1, m.heelCup, (x, y) => 0.8 * (lines.cup(x + ANKLE) - low - y));
  // It comes from the inner side, and closes over the instep
  cover(
    1,
    m.shoePanel,
    (x, y) => 0.8 * (lines.panel(y + low) - ANKLE - x),
    (_x, _y, z) => shape.flap - z,
    (x) => x + 32,
  );
  // Sole: carbon under the road one, a rubber edge around the other one
  const edge = heights(
    gravel
      ? [
          [70, 5],
          [80, 11],
          [135, 13],
          [160, 16],
          [175, 21],
          [218, 23],
          [254, 33],
          [281, 49],
        ]
      : [
          [0, 0],
          [82, 5],
          [90, 9.5],
          [200, 5],
          [240, 14.5],
          [262, 23],
          [281, 36],
        ],
  );
  cover(
    gravel ? 1.8 : 0.7,
    gravel ? m.rubber : m.bareCarbon,
    (x, y) => 0.9 * (edge(x + ANKLE) - low - y),
  );
  if (gravel) {
    // Rough coat, from the arch to the toes
    const coat = heights([
      ...([
        [56, 10],
        [66, 37],
        [84, 30],
        [120, 25],
        [157, 22],
      ] as Points),
      ...([
        [199, 31],
        [240, 46],
        [262, 60],
        [270, 70],
      ] as Points),
    ]);
    cover(0.5, m.shoeCoat, (x, y) => 0.8 * (coat(x + ANKLE) - low - y));
  }

  // The heel in its sock: the leg of the body goes straight down
  const heelIn = part.solid(ball, m.riderSock);
  heelIn.position.set(43 - ANKLE, 50 - low, -3);
  heelIn.scale.set(25, 35, 25);

  // Padded edge around the ankle
  const back = LEAN(lines.collar(14));
  const [from, to] = [back + 5, shape.collar.at(-2)![0] - 3];
  const heel = skin.back(lines.collar(back) - low - 0.5, -3).add(v3(1.4));
  const ways = Array.from(
    { length: 13 },
    (_, i) => from + ((to - from) * i) / 12,
  );
  const around = [1, -1].flatMap((s) => {
    const line = ways.map((x) => {
      const y = lines.collar(x) - low;
      const p = skin.side(x - ANKLE, y - 0.5, s);
      return p.addScaledVector(skin.slope(p), -1.4);
    });
    // Both ends meet on the heel and on the tongue
    const kept = line.filter((p) => Math.abs(p.z) < 45 && p.z * s > 3);
    return s > 0 ? [heel, ...kept] : kept.reverse();
  });
  part.solid(
    sweep(new THREE.CatmullRomCurve3(around, true, "centripetal"), {
      section: ellipse(2.7),
      segments: 120,
      radial: 14,
    }),
    m.foam,
  );

  // The gap over the toes, under the laces
  const [x0, x1] = gravel ? [184, 236] : [188, 240];
  const vent = polygonField([
    ...([
      [x0, 17],
      [x0, 1],
      [x0 + 24, -3],
      [x1, -1],
    ] as Points),
    ...([
      [x1, 5],
      [x0 + 26, 13],
    ] as Points),
  ]);
  cover(
    0.45,
    m.foam,
    (x, _y, z) => vent(x + ANKLE, z),
    (_x, y) => y + low - 40,
  );

  const outs = dials.map(([x, y]) => {
    const p = skin.side(x - ANKLE, y - low, 1);
    return { p, out: skin.slope(p) };
  });
  const lace = (points: THREE.Vector3[]) => {
    // Over the skin between its guides
    const line = curveThrough(points)
      .getSpacedPoints(points.length * 6)
      .map((p) => {
        const by = 1.1 - last(p.x, p.y, p.z);
        return by > 0 ? p.addScaledVector(skin.slope(p), by) : p;
      });
    part.solid(
      sweep(curveThrough(line), {
        section: ellipse(0.65),
        segments: line.length * 2,
        radial: 7,
      }),
      m.black,
    );
  };
  const guide = (p: THREE.Vector3, along: THREE.Vector3, size = 1) => {
    const out = skin.slope(p);
    const tab = part.solid(ball, m.molded);
    const x = along.clone().addScaledVector(out, -along.dot(out)).normalize();
    tab.quaternion.setFromRotationMatrix(
      new THREE.Matrix4().makeBasis(x, out, x.clone().cross(out)),
    );
    tab.position.copy(p);
    tab.scale.set(4.6 * size, 1.9, 2.6 * size);
  };
  const [first, second] = outs;
  /** Next to a dial, where the lace goes out */
  const beside = ({ p, out }: typeof first, towards: THREE.Vector3) => {
    const way = towards.clone().sub(p);
    way.addScaledVector(out, -way.dot(out)).normalize();
    return p.clone().addScaledVector(way, 13).addScaledVector(out, 1.2);
  };
  // Over the toes, from a side to the other
  const cross = (
    gravel
      ? [
          [178, 2],
          [193, 18],
          [199, -3],
          [210, 17],
          [214, -4],
          [224, 13],
          [230, -3],
        ]
      : [
          [184, -5],
          [201, 18],
          [199, -5],
          [217, 20],
          [220, -5],
        ]
  ).map(([x, z]) => skin.top(x - ANKLE, z));
  lace([beside(second, cross[0]), ...cross]);
  lace([beside(second, cross[1]), cross[1]]);
  cross.forEach((p) => guide(p, v3(1, 0, 0.15), 0.85));
  // The first dial closes the panel
  if (gravel) {
    const loop = [94, 106].map((x, i) =>
      skin.side(x - ANKLE, 48 - 4 * i - low, 1),
    );
    for (const p of loop) lace([beside(first, p), p]);
    const buckle = loop[0].clone().lerp(loop[1], 0.5);
    guide(buckle, loop[1].clone().sub(loop[0]), 2);
  } else {
    const loops = [
      [135, 17],
      [149, 30],
      [154, 12],
      [163, 27],
    ].map(([x, z]) => skin.top(x - ANKLE, z));
    lace([beside(first, loops[0]), loops[0], loops[1]]);
    lace([beside(first, loops[1]), loops[2], loops[3]]);
    guide(loops[0], v3(1, 0, 0), 1.6);
    loops.slice(1).forEach((p) => guide(p, v3(1, 0, 0.3)));
  }

  /* Under the sole */
  const solid = (
    material: THREE.Material,
    cell: number,
    r: Triple6,
    s: Solid,
  ) => part.solid(sculpt(s, r, cell), material);
  const X = (x: number) => x - ANKLE;
  if (gravel) {
    // Blocks of rubber, whose tops are in the sole
    const block = (x: number, z: number, y: number, a: number, c: number) =>
      box([X(x), y - low + 10, z], [a, 10, c], 2.2);
    const toes = [
      ...[block(259, 14, 19, 7, 6.5), block(258, -27, 19, 7, 6.5)],
      ...[block(219, 33, 3, 8, 7.5), block(219, -35, 3, 8, 7.5)],
      block(155, 32, 0, 9, 7.5),
    ];
    // Both sides of the cleat stand on the body of the pedal
    const stands = [25, -27].map((z) => block(190, z, 2.5, 13, 7));
    const heel = [18, -21].flatMap((z) => [
      block(20, 0.75 * z, 0, 8, 7),
      block(40, z, 0, 9, 6),
    ]);
    const all = [...toes, ...stands, ...heel];
    solid(
      m.rubber,
      1.7,
      [-70, -low - 3, -48, 206, -low + 46, 48],
      carve(1, melt(0, ...all), (x, y, z) => last(x, y, z) + 7),
    );
    solid(
      m.nickel,
      1.2,
      [X(176), -low - 1, -12, X(216), -low + 17, 12],
      melt(
        2,
        box([X(197), 9 - low, 0], [8, 6, 7], 1.5),
        slab(
          (x, y) => 9 - Math.hypot(x - X(197), 2.4 * (y - 5 + low)),
          -6.5,
          6.5,
          1,
        ),
      ),
    );
  } else {
    solid(
      m.rubber,
      1.6,
      [X(10), -low - 3, -20, X(66), -low + 14, 16],
      box([X(37), 5.5 - low, -2], [22, 5.5, 14], 3),
    );
    if (kind === "road") {
      // The cleat: narrow in front, where it is hooked, and wide behind
      const outline = polygonField(
        [
          ...([
            [234, 9],
            [234, -9],
            [222, -14],
            [208, -27],
            [186, -30],
          ] as Points),
          ...([
            [176, -22],
            [170, -21],
            [170, 21],
            [176, 22],
          ] as Points),
          ...([
            [186, 30],
            [208, 27],
            [222, 14],
          ] as Points),
        ].map(([x, z]) => [X(x), z]),
        1.5,
      );
      const cleat: Solid = (x, y, z) =>
        Math.max(-outline(x, z), Math.abs(y + low + 2.2) - 6.4);
      const room: Triple6 = [X(166), -low - 11, -34, X(238), -low + 8, 34];
      // Yellow pads on both sides, which stand on the ground
      const pads: Solid = (x, _y, z) =>
        Math.max(19 - Math.abs(z), Math.abs(x - X(194)) - 15);
      solid(m.molded, 1.4, room, carve(1, cleat, pads));
      solid(
        m.cleat,
        1.4,
        room,
        carve(1, cleat, (x, y, z) => -0.8 - pads(x, y, z)),
      );
    }
  }

  /* What is written: from the left to the right on both feet */
  dials.forEach((_, i) => {
    const { p, out } = outs[i];
    addDial(part, m, p, out);
    const o = out.clone().setZ(side * out.z);
    const right = v3(side)
      .addScaledVector(o, -side * o.x)
      .normalize();
    const up = o.clone().cross(right);
    const face = p
      .clone()
      .setZ(side * p.z)
      .addScaledVector(o, 9.5);
    shoe.add(
      decal(
        "BOA",
        (along, above) =>
          face.clone().addScaledVector(right, along).addScaledVector(up, above),
        { height: 5.5, color: "#c9cacc", font: "$px sans-serif" },
      ),
    );
  });
  const [middle, tilt, high] = gravel
    ? [[37, 44.5], -0.47, 6.4]
    : [[67, 45.5], -0.29, 11];
  const [cos, sin] = [Math.cos(tilt as number), Math.sin(tilt as number)];
  const [mx, my] = middle as [number, number];
  shoe.add(
    artwork(
      wordmark(gravel ? "#d8b04a" : "#e8e8e6"),
      (a, b) => {
        const s = side * a;
        // Its letters lean the other way on the left foot, as on the real one
        const x = mx + s * cos - b * sin;
        const y = my + s * sin + b * cos;
        const p = skin.side(X(x), y - low, 1);
        p.addScaledVector(skin.slope(p), 1.35);
        return p.setZ(side * p.z);
      },
      high as number,
    ),
  );
  return shoe;
}

type Triple6 = [number, number, number, number, number, number];
