import { decal } from "../decals.ts";
import type { Materials } from "../materials.ts";
import { Part, addSocketHead, rod, v3 } from "../shapes.ts";
import {
  type Solid,
  barrel,
  carve,
  melt,
  pill,
  polygonField,
  sculpt,
  slab,
} from "../sculpt.ts";
import { type Outline, SHAPES } from "./derailleur-shapes.ts";
import {
  type LinkSize,
  above,
  addBolt,
  addLinkPins,
  clevis,
  common,
  outerFace,
  inlay,
  mould,
  within,
  pierced,
  scaled,
  under,
} from "./forging.ts";
import type { RearLook } from "./rear-models.ts";

/* Wireless rear derailleurs of SRAM, traced on photos of the real ones */

const outline = (points: number[][], scale: number, r = 1.5) =>
  polygonField(scaled(points as Outline, scale), r);

/** Slightly bigger, to leave a line between two parts */
const spaced =
  (solid: Solid): Solid =>
  (x, y, z) =>
    solid(x, y, z) - 0.25;

/** The slab follows an arch along the link, whose top is at the height given */
const arched =
  (solid: Solid, length: number, height: number): Solid =>
  (x, y, z) => {
    const t = (2 * x) / length - 1;
    return solid(x, y, z - height * Math.max(0, 1 - t * t));
  };

/** Screws on the outer face of a part */
function addScrews(
  part: Part,
  m: Materials,
  solid: Solid,
  points: [number, number][],
  radius = 2.1,
) {
  for (const [x, y] of points) {
    const p = v3(x, y, outerFace(solid, x, y) - 0.2);
    addSocketHead(part, p, v3(0, 0, 1), [radius, 0.8], [m.steel, m.pit]);
  }
}

/** Force and Rival have a dark arm with a bright stripe, Red a bright arm */
const createSram = (bright: boolean): RearLook => ({
  links: () => [
    {
      gap: -9,
      pivot: [4, 24],
      rooms: [
        { y: [4, 24], z: [-5.4, 5.4] },
        { y: [4, 24], z: [-3, 9.4] },
      ],
    },
    { gap: 4, pivot: [-7.5, 5], rooms: [{ y: [-7.5, 5], z: [-5.4, 5.4] }] },
  ],

  body(m, k) {
    const s = k.scale;
    const body = new Part();
    const { arm, armDark, stripe, housing, battery, bracket } = SHAPES.sram;
    const edge = outline(bright ? arm : armDark, s);
    // Two materials for one forging: the arm, then the housing behind it
    const front = melt(
      3,
      common(
        1.5,
        slab(edge, 79, 93, 1.4),
        under(0.1 / s, 0, 95),
        under(-0.35 / s, 0.1 / s, 82),
      ),
      barrel([0, 0, 77.6], [0, 0, 93.5], 10, 1),
    );
    const armShape = k.fork(front, 0, 2, bright ? [0] : [0, 1]);
    body.solid(
      mould(armShape, [-62 * s, -78 * s, 68, 13, 16, 101], 0.9),
      bright ? m.brushed : m.crank,
    );
    const back = common(
      2,
      slab(outline(housing, s), 71.4, 95, 2),
      under(0.3 / s, 0, 113),
      under(0, 0.35 / s, 101),
    );
    body.solid(
      mould(
        carve(
          1,
          k.fork(back, 0, 3, bright ? [1] : []),
          within([-62 * s, -78 * s, 68, 13, 16, 101], spaced(armShape)),
          common(0.5, slab(edge, 78, 120), (_x, y) => -50 * s - y),
        ),
        [-72 * s, -80 * s, 63, -18 * s, 3, 99],
        1,
      ),
      m.crank,
    );
    const pack = common(
      1.5,
      slab(outline(battery, s, 2), 70.5, 96, 2.5),
      under(1 / s, 0, 164),
      under(0.12 / s, 0, 103),
      under(0, 0.8 / s, 107),
    );
    body.solid(
      sculpt(pack, [-84 * s, -60 * s, 67, -44 * s, -2 * s, 99], 1),
      m.molded,
    );
    // B screw, and the stop of the inner link, on a bracket
    const holder = k.clear(slab(outline(bracket, s, 0.8), 79, 88, 0.8), 0);
    body.solid(
      sculpt(holder, [-58 * s, -75 * s, 76, -43 * s, -44 * s, 91], 0.8),
      m.brushed,
    );
    for (const [y, a, b] of [
      [-52.5, -61, -48.5],
      [-66, -62, -48.5],
    ]) {
      const [from, to] = [v3(a * s, y * s, 83.5), v3(b * s, y * s, 83.5)];
      body.solid(rod(from, to, 1.8), m.steel);
      addSocketHead(body, from, v3(-1, 0, 0), [2.9, 2.5], [m.black, m.pit]);
    }
    addBolt(body, m, { x: 0, y: 0 }, 94, 7.6, bright ? m.steel : m.black);
    k.addPins(body, m, 0);
    const [along, up] = bright
      ? [v3(0.93, 0.37), v3(-0.37, 0.93)]
      : [v3(0.52, 0.85), v3(-0.85, 0.52)];
    const middle = bright ? v3(-19 * s, -1.5 * s) : v3(-31.5 * s, -21 * s);
    const face = (x: number) => Math.min(93, 95 + (0.1 * x) / s);
    if (!bright) {
      body.solid(inlay(scaled(stripe as Outline, s), face), m.polished);
    }
    body.add(
      decal(
        "BIKE3D",
        (x, y) => {
          const p = middle
            .clone()
            .addScaledVector(along, x)
            .addScaledVector(up, y);
          return p.setZ(
            bright ? outerFace(armShape, p.x, p.y) + 0.15 : face(p.x) + 0.5,
          );
        },
        {
          height: (bright ? 5.5 : 6) * s,
          color: "#17181a",
          font: "italic 800 $px sans-serif",
        },
      ),
    );
    return body;
  },

  link(m, i, l) {
    const link = new Part();
    if (i) {
      const face = pierced(
        [
          [-5.2, -7.5],
          [-5.2, 5],
          [5, 5],
          [10, 2.5],
          [l - 10, 2.5],
          [l - 5, 5],
          [l + 5.2, 5],
          [l + 5.2, -7.5],
          [l - 6, -7.5],
          [l - 12, -4.5],
          [10, -7.5],
        ],
        [],
        1,
      );
      const solid = melt(
        2,
        slab(face, -2.3, 2.3, 1),
        barrel([0, -7.4, 0], [0, 4.9, 0], 5, 0.8),
        barrel([l, -7.4, 0], [l, 4.9, 0], 5, 0.8),
      );
      link.solid(sculpt(solid, [-8, -10, -7, l + 8, 11, 7], 0.8), m.crank);
      return link;
    }
    const face = pierced(
      [
        [-5.2, 4],
        [-5.2, 24],
        [l + 5.2, 24],
        [l + 5.2, 4],
        [l - 8, 4],
        [l - 15, 9],
        [10, 9],
        [5, 4],
      ],
      [
        [
          [9, 14.5],
          [l * 0.46, 14.5],
          [l * 0.62, 19.5],
          [9, 19.5],
        ],
      ],
      1,
    );
    const solid = melt(
      2.5,
      arched(slab(face, -2, 2.8, 1.2), l, 4.5),
      barrel([0, 4.1, 0], [0, 23.9, 0], 5, 0.8),
      barrel([l, 4.1, 0], [l, 23.9, 0], 5, 0.8),
    );
    link.solid(
      sculpt(solid, [-8, 1, -7, l + 8, 27, 11], 0.8),
      bright ? m.polished : m.crank,
    );
    return link;
  },

  knuckle(m, k, z0) {
    const s = k.scale;
    const part = new Part();
    const { knuckle, motor } = SHAPES.sram;
    const shell = common(
      2.5,
      slab(outline(knuckle, s, 3), z0, z0 + 26, 3),
      under(-0.55 / s, 0, z0 + 31),
      under(0, -0.45 / s, z0 + 34),
      under(0, 0.5 / s, z0 + 28.5),
    );
    const box = slab(outline(motor, s, 1.5), z0 + 0.6, z0 + 11, 1.5);
    const solid = above(z0, k.fork(melt(1.5, shell, box), 1));
    part.solid(
      mould(solid, [-54 * s, -33 * s, z0 - 4, 28 * s, 41 * s, z0 + 32], 0.9),
      m.crank,
    );
    addScrews(
      part,
      m,
      solid,
      [
        [-46, -21],
        [-23, -26.5],
        [3.5, 9.5],
        [10, -10],
      ].map(([x, y]) => [x * s, y * s]),
    );
    k.addPins(part, m, 1, m.steel);
    return part;
  },

  shape: SHAPES.sram,
  cage: (m) => ({
    outer: m.bareCarbon,
    inner: m.bareCarbon,
    spider: m.polished,
    spokes: 5,
    twist: 0.75,
    pin: [113, -35],
  }),
});

export const SRAM = createSram(false);
export const RED = createSram(true);

/** Clamped around the axle of the wheel, on both sides of the frame */
export const XPLR: RearLook = {
  links: (f): LinkSize[] => [
    {
      gap: -7,
      pivot: [-9, 17],
      far: [2, 16],
      sweep: 6.2,
      rooms: [
        { x: [-4 * f, 63 * f], y: [-15 * f, 28 * f], z: [-3, 4.4] },
        { x: [46 * f, 59 * f + 6], y: [2, 18 * f], z: [-3.6, 4.4] },
      ],
    },
    {
      gap: 7,
      pivot: [-18, -4],
      sweep: 6.2,
      rooms: [{ y: [-18, -4], z: [-3.6, 3.6] }],
    },
  ],

  body(m, k) {
    const s = k.scale;
    const body = new Part();
    const { arm, housing, battery } = SHAPES.xplr;
    const front = melt(
      2,
      common(
        1,
        slab(outline(arm, s, 1), 83.8, 94, 1.2),
        under(-0.12 / s, 0, 94),
      ),
      barrel([0, 0, 83.8], [0, 0, 94], 15, 1.2),
    );
    const arm0 = k.clear(front, 0);
    body.solid(
      mould(arm0, [-24 * s, -78 * s, 72, 24 * s, 19, 97], 0.9),
      m.brushed,
    );
    const box = common(
      2,
      slab(outline(housing, s), 71, 95, 2),
      under(0, 0.5 / s, 107),
      under(-0.5 / s, 0, 98),
    );
    const recessed = carve(
      1.5,
      box,
      // Deep recess inside the arm
      pill([2 * s, -34 * s, 98], [12 * s, -52 * s, 97], 9 * s),
    );
    body.solid(
      mould(
        carve(
          1,
          k.hold(recessed, 0, [
            { angle: 0.5, reach: 14 },
            { angle: 0, reach: 14 },
          ]),
          spaced(arm0),
        ),
        [-24 * s, -88 * s, 67, 37 * s, -12 * s, 99],
        1,
      ),
      m.crank,
    );
    const pack = common(
      2,
      slab(outline(battery, s), 71, 95, 2),
      under(0.45 / s, 0, 107),
      under(0, 0.5 / s, 107),
    );
    body.solid(
      sculpt(pack, [-50 * s, -80 * s, 67, -17 * s, -16 * s, 99], 1),
      m.molded,
    );
    const button: Outline = [
      [-41, -48],
      [-34, -48],
      [-34, -53.5],
      [-41, -53.5],
    ];
    body.solid(
      inlay(scaled(button, s), (x, y) => outerFace(pack, x, y), 0.5),
      m.rubber,
    );
    addBolt(body, m, { x: 0, y: 0 }, 94.6, 11, m.black);
    return body;
  },

  link(m, i, l) {
    const link = new Part();
    const f = l / SHAPES.xplr.linkReach;
    if (i) {
      const face = pierced(
        [
          [-5.2, -18],
          [-5.2, -4],
          [l + 5.2, -4],
          [l + 5.2, -18],
          [l - 8, -18],
          [l * 0.5, -14],
          [8, -18],
        ],
        [],
        1,
      );
      const pins: [number, number] = [-18, -4];
      const solid = clevis(slab(face, -2.3, 2.3, 1), l, pins);
      link.solid(sculpt(solid, [-8, -21, -7, l + 8, -1, 7], 0.8), m.crank);
      addLinkPins(link, m, l, pins, { metal: m.black });
      return link;
    }
    const { link: shape, linkHoles, linkStripe } = SHAPES.xplr;
    const pins: [number, number] = [-9, 17];
    const far: [number, number] = [2, 16];
    const solid = clevis(
      slab(
        pierced(
          scaled(shape as Outline, f),
          linkHoles.map((h) => scaled(h as Outline, f)),
        ),
        -1.8,
        3.2,
        1,
      ),
      l,
      pins,
      { far },
    );
    addLinkPins(link, m, l, pins, { far, metal: m.black });
    const bounds = [-9, -18, -7, l + 9, 30, 7] as const;
    link.solid(mould(solid, [...bounds], 0.8), m.crank);
    link.solid(
      inlay(scaled(linkStripe as Outline, f), () => 3.2),
      m.brushed,
    );
    link.add(
      decal("BIKE3D", (x, y) => v3(27 * f + x, 20.7 * f - 0.13 * x + y, 3.75), {
        height: 4.6,
        color: "#17181a",
        font: "italic 800 $px sans-serif",
      }),
    );
    return link;
  },

  knuckle(m, k, z0) {
    const s = k.scale;
    const part = new Part();
    const shell = common(
      2.5,
      slab(outline(SHAPES.xplr.knuckle, s, 3), z0, z0 + 27, 2.5),
      under(0, 0.4 / s, z0 + 27.5),
      under(0, -0.5 / s, z0 + 33),
    );
    // Housing of the spring, around the axle of the cage
    const spring = barrel([0, 0, z0], [0, 0, z0 + 25], 15.5 * s, 2);
    part.solid(
      mould(
        above(
          z0,
          k.hold(melt(3, shell, spring), 1, [
            { angle: 0.2, reach: 14 },
            { angle: 0, reach: 14 },
          ]),
        ),
        [-32 * s, -28 * s, z0 - 3, 22 * s, 32 * s, z0 + 33],
        1,
      ),
      m.crank,
    );
    return part;
  },

  shape: SHAPES.xplr,
  cage: (m) => ({
    outer: m.crank,
    inner: m.crank,
    spider: m.black,
    spokes: 5,
    twist: 0.75,
    pin: [84, -49],
  }),
};
