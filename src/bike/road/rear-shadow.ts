import { decal } from "../decals.ts";
import type { Materials } from "../materials.ts";
import {
  type Solid,
  barrel,
  carve,
  melt,
  pill,
  sculpt,
  slab,
} from "../sculpt.ts";
import {
  Part,
  addSocketHead,
  at,
  bar,
  capsule,
  curveThrough,
  disc,
  ellipse,
  plate,
  rod,
  sweep,
  v3,
} from "../shapes.ts";
import { type Outline, SHAPES, knuckleSize } from "./derailleur-shapes.ts";
import {
  type Linkage,
  above,
  addBolt,
  addLinkPins,
  clevis,
  common,
  curved,
  forged,
  mould,
  outerFace,
  outlined,
  scaled,
  under,
} from "./forging.ts";
import type { RearLook } from "./rear-models.ts";

/* Current derailleurs of Shimano, with a motor or a cable */

const OUTER: [number, number] = [-12.5, 7.5];
/** The same on the knuckle, away from the small link */
const FAR: [number, number] = [-12.5, 13];
const INNER: [number, number] = [-8.5, 9];
/** Bolt between the small link of the hanger and the body */
const AXLE = [-31, -15];
/** From the axle of the cage to the guide pulley, on the traced cage */
const GUIDE = 12;

const { shimano: SHAPE } = SHAPES;

/** Small link of the hanger, and the arm which hides the end of the links */
function addArm(
  body: Part,
  m: Materials,
  k: Linkage,
  behind: Solid,
  metal = m.crank,
): void {
  const s = k.scale;
  const [x, y] = AXLE.map((c) => c * s);
  body.solid(
    plate(capsule({ x: 0, y: 0 }, { x, y }, 9.5, 11), 77.7, 87, 2),
    m.anodized,
  );
  // Just below the pivots, whatever the size
  const low = -36 - 15.5 / s;
  const arm = common(
    1.5,
    slab(
      curved(
        [
          [-40, -8],
          [-22, -8],
          [-14, -24],
          [-11, low + 5],
          [-15, low],
          [-27, low + 1],
          [-40, low + 14],
          [-52, -24],
        ],
        s,
      ),
      74,
      106,
      2,
    ),
    // Same slope as the outer link, with room for its travel
    k.beyond(0, 0, 9.8),
  );
  const hub = barrel([x, y, 76], [x, y, 100], 13, 1.6);
  const solid = carve(
    1,
    k.hold(melt(2, behind, arm, hub), 0, [
      { angle: 0.3, reach: 13 },
      { angle: -0.1, reach: 13 },
    ]),
    // Around the small link
    slab(bar([x, y], [30, (30 * y) / x], 13, 13), 60, 87.8, 0.4),
  );
  body.solid(mould(solid, [-90 * s, -66 * s, 62, 2, 10, 108], 0.9), metal);
  addBolt(body, m, { x: 0, y: 0 }, 88, 7.5);
  addBolt(body, m, { x, y }, 101, 8.5);
}

/** What does not depend on the control */
const COMMON: Omit<RearLook, "body"> = {
  links: (s) => [
    {
      gap: -7.2,
      pivot: OUTER,
      far: FAR,
      sweep: 6.2,
      rooms: [
        { x: [-6, 14 * s], y: [-14, 9.5], z: [-2, 4.8] },
        { x: [12 * s, 59.5 * s + 6], y: [-14, 15], z: [-2, 4.8] },
      ],
    },
    {
      gap: 4.2,
      pivot: INNER,
      sweep: 6.2,
      rooms: [
        { y: [-9, 9], z: [-3.6, 3.6] },
        // Its spring
        { x: [9, 59.5 * s - 8], y: [-16.5, -7.5], z: [0, 9] },
      ],
    },
  ],

  link(m, i, l) {
    const link = new Part();
    if (i) {
      const [frame, slot] = [
        bar([0, 0], [l, 0], 8, 8),
        bar([13, 0], [l - 13, 0], 3.6, 3.6),
      ];
      // Two thin bars, one on each side of an opening
      const solid = clevis(
        slab((x, y) => Math.min(frame(x, y), -slot(x, y)), -2, 2, 0.8),
        l,
        INNER,
      );
      link.solid(sculpt(solid, [-9, -13, -8, l + 9, 13, 8], 0.7), m.black);
      addLinkPins(link, m, l, INNER);
      // Spring of the parallelogram, seen below the outer link
      const turns = 9;
      const [from, to] = [15, l - 14];
      const on = (t: number, a: number) =>
        v3(
          from + (to - from) * t,
          3.1 * Math.cos(a) - 12.4,
          5.2 + 3.1 * Math.sin(a),
        );
      const coil = curveThrough(
        Array.from({ length: turns * 10 + 1 }, (_, n) =>
          on(n / (turns * 10), (n * Math.PI) / 5),
        ),
      );
      link.solid(
        sweep(coil, { section: ellipse(0.75), segments: 220, radial: 8 }),
        m.steel,
      );
      for (const t of [0, 1]) {
        const end = on(t, 0);
        link.solid(rod(end, v3(end.x, -6.5, 0.5), 0.75), m.steel);
      }
      return link;
    }
    // Wide forged link which hides the other one
    const face = slab(
      outlined(
        [
          [-5, -11],
          [-5, 6.5],
          [6, 8],
          [l * 0.26, 13],
          [l * 0.42, 15],
          [l - 2, 14],
          [l + 4.6, 11],
          [l + 4.6, -10.5],
          [l - 1, -13.5],
          [l * 0.45, -10.5],
          [0, -13],
        ],
        1,
        2.5,
      ),
      -1.6,
      4.6,
      2,
    );
    const solid = clevis(
      // Hollow along its upper edge
      carve(3, face, pill([-6, 15, 17], [l + 8, 9.5, 16.4], 13.2)),
      l,
      OUTER,
      { far: FAR, half: 2.4 },
    );
    link.solid(sculpt(solid, [-9, -17, -8, l + 9, 19, 9], 0.8), m.crank);
    addLinkPins(link, m, l, OUTER, { far: FAR });
    const half = l / 2 + 2;
    link.add(
      decal(
        "BIKE3D",
        (x, y) => {
          const p = v3(half + x, y - 5.2);
          return p.setZ(outerFace(solid, p.x, p.y, 20) + 0.12);
        },
        { height: 6.5, color: "#a9acb0", font: "italic 800 $px sans-serif" },
      ),
    );
    return link;
  },

  knuckle(m, k, z0) {
    const part = new Part();
    const size = knuckleSize("shimano", k.scale);
    // Over both ends of the pivots of the outer link
    const top = Math.max(z0 + 20, ...FAR.map((y) => k.pivot(0, 1, y).z + 7.6));
    // Flat facets around a dome
    const dome = common(
      2.5,
      slab(outlined(SHAPE.knuckle, size), z0, top, 2.5),
      under(-0.55 / size, 0, top + 4.5),
      under(0, 0.5 / size, top + 5.5),
      under(-0.25 / size, -0.5 / size, top + 6.5),
    );
    const solid = above(
      z0,
      k.hold(dome, 1, [
        { angle: 0.1, reach: 13 },
        { angle: 0.1, reach: 13 },
      ]),
    );
    part.solid(
      mould(
        solid,
        [-34 * size, -28 * size, z0 - 3, 27 * size, 28 * size, top + 3],
        0.9,
      ),
      m.crank,
    );
    return part;
  },

  shape: {
    curved: true,
    reach: SHAPE.reach - GUIDE,
    cage: SHAPE.cage.map(([x, y]) => [x - GUIDE, y]),
    holes: SHAPE.holes.map((hole) => hole.map(([x, y]) => [x - GUIDE, y])),
  },
  cage: (m) => ({
    outer: m.molded,
    inner: m.black,
    spider: m.black,
    spokes: 6,
    thickness: 3.2,
    twist: 0,
  }),
};

/** Di2: faceted housing of the motor */
export const MOTOR: RearLook = {
  ...COMMON,
  body(m, k) {
    const s = k.scale;
    const body = new Part();
    const housing = common(
      2,
      slab(outlined(SHAPE.bodyWire, s), 71, 93, 2.5),
      // Facets towards the rear, the bottom and the top
      under(0.42 / s, 0, 119),
      under(0, 0.5 / s, 115.5),
      under(0, -0.45 / s, 80),
    );
    addArm(body, m, k, housing);
    // Inner side: screws of the cover, and the housing of the gears
    for (const [x, y] of [
      [-64, -26],
      [-52, -50],
      [-48, -18],
    ]) {
      addSocketHead(
        body,
        v3(x * s, y * s, 71.1),
        v3(0, 0, -1),
        [2.3, 1.1],
        [m.steel, m.black],
      );
    }
    body.solid(
      disc(8.5, 69.4, 72, { chamfer: 0.8 }).translate(-54 * s, -35 * s, 0),
      m.crank,
    );
    body.solid(
      forged(scaled(SHAPE.panel as Outline, s), 88, 91.2, {
        bevel: 0.8,
        radius: 2,
      }),
      m.molded,
    );
    // Screws of the stops, one above the other
    for (const [x, y] of [
      [-50, -53],
      [-42, -54],
    ]) {
      const p = { x: x * s, y: y * s };
      body.solid(rod(at(p, 84), at(p, 93), 1.7), m.steel);
      addBolt(body, m, p, 95, 2.7, m.black);
    }
    return body;
  },
  // Connector in the top of the motor, behind its pivot
  plug: { end: v3(-58, -19, 80), out: v3(-0.34, 0.94, 0).normalize() },
};

/** Arm which leads the cable from the housing */
export const CABLE: RearLook = {
  ...COMMON,
  body(m, k) {
    const s = k.scale;
    const body = new Part();
    const arm = slab(curved(SHAPE.bodyCable, s), 74, 93, 4);
    addArm(body, m, k, arm, m.anodized);
    return body;
  },
  cable: {
    from: v3(-66.4, -8.2, 84),
    back: v3(-76, -1, 84),
    to: v3(9, -4, 1),
  },
};
