import * as THREE from "three";
import { decal } from "../decals.ts";
import type { Materials } from "../materials.ts";
import { Part, addSocketHead, disc, rod, v3 } from "../shapes.ts";
import {
  type Solid,
  barrel,
  carve,
  melt,
  polygonField,
  sculpt,
  slab,
} from "../sculpt.ts";
import { type Outline, SHAPES } from "./derailleur-shapes.ts";
import {
  EYE,
  type LinkSize,
  type Linkage,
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

/** Red spacer of the hanger, seen between both ears */
const RED_SPACER = new THREE.MeshStandardMaterial({
  color: "#c8202b",
  roughness: 0.45,
  metalness: 0.35,
});

/** Spring of the parallelogram */
const SPRING = new THREE.MeshStandardMaterial({
  color: "#6a5232",
  roughness: 0.4,
  metalness: 0.75,
});

/** Outer faces of the eyes of both links, on the body and on the knuckle */
const XPLR_PINS: { pivot: [number, number]; far: [number, number] }[] = [
  { pivot: [-19.5, 25], far: [-18, 16.5] },
  { pivot: [-18, 23], far: [-18, 14] },
];

/** Part of a ring around the wheel axle, open towards the chainstay */
function hook(
  [r0, r1]: [number, number],
  [from, to]: [number, number],
  [z0, z1]: [number, number],
  /** Teeth of a knurled edge */
  knurls = 0,
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const steps = knurls ? 2 * knurls : 48;
  const points = (r: number, depth: number) =>
    Array.from({ length: steps + 1 }, (_, i) => {
      const a = ((from + ((to - from) * i) / steps) * Math.PI) / 180;
      const d = r - (i % 2) * depth;
      return new THREE.Vector2(d * Math.cos(a), d * Math.sin(a));
    });
  shape.setFromPoints([
    ...points(r1, knurls ? 0.7 : 0),
    ...points(r0, 0).reverse(),
  ]);
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: z1 - z0,
    bevelEnabled: false,
  });
  return geometry.translate(0, 0, z0);
}

/** Bores of the pins, and room of the eyes of the links around them */
function bored(solid: Solid, k: Linkage, end: 0 | 1): Solid {
  const cuts = XPLR_PINS.flatMap(({ pivot, far }, link) => {
    const [low, high] = end ? far : pivot;
    const at = (y: number) => k.pivot(link, end, y).toArray();
    return [
      barrel(at(low - 1), at(high + 1), 2.5, 0.1),
      barrel(at(low - 1), at(low + EYE + 0.5), 5.8, 0.2),
      barrel(at(high - EYE - 0.5), at(high + 1), 5.8, 0.2),
    ];
  });
  return carve(0.1, solid, ...cuts);
}

/** Coil around the axis between two points */
function coil(
  a: THREE.Vector3,
  b: THREE.Vector3,
  radius: number,
  turns: number,
): THREE.BufferGeometry {
  const axis = b.clone().sub(a);
  const u = v3(0, 0, 1).cross(axis).normalize();
  const w = axis.clone().cross(u).normalize();
  const n = 10 * turns;
  const path = new THREE.CatmullRomCurve3(
    Array.from({ length: n + 1 }, (_, i) => {
      const t = (2 * Math.PI * i) / 10;
      return a
        .clone()
        .addScaledVector(axis, i / n)
        .addScaledVector(u, radius * Math.cos(t))
        .addScaledVector(w, radius * Math.sin(t));
    }),
  );
  return new THREE.TubeGeometry(path, 2 * n, 0.75, 5);
}

/**
 * Clamped around the axle of the wheel, on both sides of the frame. The links
 * are forks as high as the body: the outer one hides the other one.
 */
export const XPLR: RearLook = {
  links: (f): LinkSize[] => [
    {
      gap: -9,
      ...XPLR_PINS[0],
      sweep: 6.2,
      rooms: [
        { y: [9, 26], z: [-3.6, 5.6] },
        { y: [-21.3, -10.5], z: [-3.6, 5.6] },
        { x: [5.8, 47 * f], y: [-14, 14], z: [-3, 5.6] },
      ],
    },
    {
      gap: 9,
      ...XPLR_PINS[1],
      sweep: 7.3,
      rooms: [
        { y: [6, 23.5], z: [-3.6, 3.6] },
        { y: [-19.3, -11], z: [-3.6, 3.6] },
        { x: [21, 41 * f], y: [-13, 10], z: [-3.6, 3.6] },
      ],
    },
  ],

  body(m, k) {
    const s = k.scale;
    const body = new Part();
    const { arm, housing, battery, pocket } = SHAPES.xplr;
    const front = melt(
      1.5,
      common(
        1,
        slab(outline(arm, s, 1), 84.2, 94, 1.2),
        under(-0.1 / s, 0, 93.6),
      ),
      barrel([0, 0, 84.2], [0, 0, 94], 14.4, 1.2),
    );
    // Hollow behind, around the end of the wheel axle
    const arm0 = carve(
      0.4,
      k.clear(front, 0),
      barrel([0, 0, 80], [0, 0, 92], 10.4, 0.4),
    );
    // Nothing stands in front of the arm
    const over = spaced(slab(outline(arm, s, 1), 82.5, 130, 0));
    body.solid(
      mould(arm0, [-20 * s, -71 * s, 80, 22 * s, 18, 97], 0.9),
      m.brushed,
    );
    const box = common(
      1.5,
      slab(outline(housing, s), 70, 95, 1.5),
      under(0, 0.5 / s, 119),
      under(-0.35 / s, 0, 103),
    );
    // Deep at the top, then its bottom comes up to the front face
    const hollow = common(
      1,
      slab(outline(pocket, s, 1), 60, 120, 0),
      (_x, y, z) => 77 - z + Math.max(0, -y / s - 35) * 0.95,
    );
    const held = k.hold(box, 0, [
      { angle: 0.35, reach: 8 },
      { angle: 0, reach: 14 },
    ]);
    // Flat faces around the outer pivot, between the eyes of the link
    const [foot, head] = [k.pivot(0, 0, -14.8), k.pivot(0, 0, 17.6)];
    const hinge = head.clone().sub(foot).normalize();
    const inwards = k
      .pivot(1, 0, 0)
      .sub(k.pivot(0, 0, 0))
      .normalize();
    const along = inwards.clone().cross(hinge);
    const pillar = common(
      0.2,
      barrel(foot.toArray(), head.toArray(), 6, 0.2),
      (x, y, z) => {
        const p = v3(x, y, z).sub(foot);
        const [a, b] = [Math.abs(p.dot(along)), Math.abs(p.dot(inwards))];
        return Math.max(a - 3.6, b - 4.7);
      },
    );
    // Room of a dropout which goes down, inside the body
    const room: Outline = [
      [-22, 0],
      [8.8, 0],
      [8.8, -46.5],
      [-22, -46.5],
    ];
    const slot = (z0: number): Solid =>
      slab(polygonField(room, 1), z0, 78.4, 0.5);
    // Holds the inner ear, behind the dropout
    const neck = slab(
      outline(
        [
          [-12, -16.6],
          [9, -16.6],
          [10, -54],
          [-10, -54],
          [-17, -24],
        ],
        1,
        1,
      ),
      66.9,
      70.3,
      0.5,
    );
    body.solid(
      mould(
        bored(
          melt(
            1,
            carve(1, melt(1, held, pillar), hollow, over, slot(60)),
            neck,
          ),
          k,
          0,
        ),
        [-22 * s, -79 * s, 64, 33 * s, -14, 98],
        1.15,
      ),
      m.crank,
    );
    // The ears hold the dropout: the inner one is open around the stays
    body.solid(hook([14.6, 17.8], [112, 308], [66.9, 68.8]), m.crank);
    body.solid(hook([15.4, 17.6], [160, 246], [68.8, 69.8], 32), m.steel);
    body.solid(hook([15.4, 16.8], [160, 246], [69.8, 71]), RED_SPACER);
    const pack = common(
      0.7,
      slab(outline(battery, s), 69, 96, 2),
      under(0.45 / s, 0, 111),
      under(0, -0.5 / s, 78.5),
      under(0, 0.6 / s, 130),
    );
    body.solid(
      sculpt(
        carve(0.6, pack, over, slot(70.4)),
        [-45 * s, -77 * s, 66, -2 * s, -16 * s, 99],
        1.25,
      ),
      m.molded,
    );
    const face = (x: number, y: number) => outerFace(pack, x, y);
    const lamp: Outline = [
      [-17.5, -45.6],
      [-14, -46],
      [-12.4, -52.2],
      [-17.1, -51.6],
    ];
    const button: Outline = [
      [-34.8, -43.7],
      [-26.8, -44.7],
      [-27.1, -50.9],
      [-35, -50],
    ];
    body.solid(inlay(scaled(lamp, s), face, 0.4), m.screen);
    body.solid(inlay(scaled(button, s), face, 0.9), m.rubber);
    addBolt(body, m, { x: 0, y: 0 }, 94.6, 11, m.black);
    return body;
  },

  link(m, i, l) {
    const link = new Part();
    const shapes = SHAPES.xplr;
    const f = l / shapes.linkReach;
    const wide = (points: number[][]): Outline =>
      points.map(([x, y]) => [x * f, y]);
    const { pivot: pins, far } = XPLR_PINS[i];
    const bounds = [-10, -24, -8, l + 10, 30, 8] as const;
    if (i) {
      const solid = clevis(
        slab(polygonField(wide(shapes.back), 1), -2.6, 2.6, 1),
        l,
        pins,
        { far },
      );
      link.solid(mould(solid, [...bounds], 0.85), m.crank);
      const mark: Outline = [
        [10, 22],
        [24, 20.5],
        [33, 16],
        [20.5, 16.5],
        [10, 17],
      ];
      link.solid(
        inlay(wide(mark), () => 2.6),
        m.polished,
      );
      addLinkPins(link, m, l, pins, { far, metal: m.black });
      return link;
    }
    const plate = slab(
      pierced(wide(shapes.link), shapes.linkHoles.map(wide)),
      -1.2,
      5,
      1,
    );
    link.solid(
      mould(clevis(plate, l, pins, { far }), [...bounds], 0.9),
      m.crank,
    );
    addLinkPins(link, m, l, pins, { far, metal: m.black });
    for (const shape of [shapes.linkStripe, shapes.linkFacet]) {
      link.solid(
        inlay(wide(shape), () => 5),
        m.brushed,
      );
    }
    link.add(
      decal("BIKE3D", (x, y) => v3(23 * f + x, 17.8 - 0.09 * x + y, 5.5), {
        height: 6.2,
        color: "#17181a",
        font: "italic 800 $px sans-serif",
      }),
    );
    return link;
  },

  knuckle(m, k, z0) {
    const s = k.scale;
    const part = new Part();
    const { knuckle, knucklePocket } = SHAPES.xplr;
    const shell = common(
      0.8,
      slab(outline(knuckle, s, 2), z0 + 5, z0 + 32, 1.5),
      under(0, 0.35 / s, z0 + 29),
      under(-0.6 / s, 0, z0 + 35),
      under(0, -0.5 / s, z0 + 34),
      // Ridge along the links
      under(0.43 / s, -0.25 / s, z0 + 32.3),
    );
    // Housing of the spring of the cage, down to it, with a thin groove
    const drum = barrel([0, 0, z0], [0, 0, z0 + 24], 17 * s, 1);
    const groove: Solid = (x, y, z) =>
      Math.hypot(Math.hypot(x, y) - 17.2 * s, z - z0 - 8) - 0.8;
    const lock = [-15 * s, -20 * s];
    const seat = barrel(
      [lock[0], lock[1], z0],
      [lock[0], lock[1], z0 + 12],
      6.4,
      0.8,
    );
    const pocket = slab(outline(knucklePocket, s, 1), z0 + 22, z0 + 60, 0.5);
    const solid = carve(
      0.8,
      k.hold(melt(2, shell, carve(0.3, drum, groove), seat), 1, [
        { angle: 0.2, reach: 14 },
        { angle: 0, reach: 14 },
      ]),
      pocket,
      // Room of the spring around the inner pivot
      barrel(k.pivot(1, 1, -8).toArray(), k.pivot(1, 1, 6).toArray(), 7.4, 0.5),
    );
    part.solid(
      mould(
        above(z0, bored(solid, k, 1)),
        [-28 * s, -29 * s, z0 - 3, 21 * s, 24 * s, z0 + 36],
        1,
      ),
      m.crank,
    );
    part.solid(coil(k.pivot(1, 1, -8.4), k.pivot(1, 1, 6.4), 5.4, 8), SPRING);
    // Bright edge of the drum, and the button which locks the cage
    part.solid(disc(17.5 * s, z0 + 0.2, z0 + 1.5, { chamfer: 0.3 }), m.steel);
    const top = v3(lock[0], lock[1], z0 + 12);
    part.solid(rod(top, v3(top.x, top.y, z0 + 14), 4), m.spoke);
    return part;
  },

  shape: SHAPES.xplr,
  cage: (m) => ({
    outer: m.crank,
    inner: m.crank,
    spider: m.black,
    spokes: 6,
    twist: 0,
    windows: 6,
    // Thin: the chain comes in at an angle from the chainring
    teeth: 1.5,
    cell: 0.8,
    innerCell: 1.25,
    crown: { drop: 1.4, width: 4 },
  }),
};
