import { decal } from "../decals.ts";
import type { Materials } from "../materials.ts";
import {
  Part,
  addSocketHead,
  bar,
  curveThrough,
  disc,
  ellipse,
  rod,
  sweep,
  v3,
} from "../shapes.ts";
import {
  type Solid,
  barrel,
  box,
  carve,
  melt,
  placed,
  sculpt,
  slab,
} from "../sculpt.ts";
import * as THREE from "three";
import { type Outline, SHAPES } from "./derailleur-shapes.ts";
import {
  above,
  addBolt,
  addLinkPins,
  channel,
  clevis,
  common,
  curved,
  mould,
  outerFace,
  outlined,
  pierced,
  scaled,
  under,
} from "./forging.ts";
import type { RearLook } from "./rear-models.ts";

/* Rear derailleurs of Campagnolo, traced on photos of the real ones */

/** Link holding the battery: a bracket, then the battery below it */
function addHolder(
  link: Part,
  m: Materials,
  { holder, battery }: { holder: number[][]; battery: number[][] },
  f: number,
  l: number,
  pivot: [number, number],
) {
  const bounds = (points: number[][], z: number) => {
    const xs = points.map(([x]) => x * f);
    const ys = points.map(([, y]) => y * f);
    return [
      Math.min(...xs, -6) - 3,
      Math.min(...ys) - 3,
      -z,
      Math.max(...xs) + 9,
      Math.max(...ys, pivot[1]) + 3,
      z,
    ] as [number, number, number, number, number, number];
  };
  const bracket = clevis(slab(outlined(holder, f), -2.6, 3.6, 1.4), l, pivot);
  link.solid(sculpt(bracket, bounds(holder, 8), 0.8), m.forgedCarbon);
  addLinkPins(link, m, l, pivot);
  const xs = battery.map(([x]) => x * f);
  const [x0, x1] = [Math.min(...xs), Math.max(...xs)];
  const pack = carve(
    0.6,
    common(
      1.2,
      slab(outlined(battery, f, 2), -6.5, 6.5, 1.6),
      under(-0.05, -0.45, 1.5 - 0.4 * 8 * f),
    ),
    // Latch, and grips along the lower edge
    box([x0 + 9, -10 * f, 7], [0.5, 8, 1.6], 0.2),
    box([x0 + 13, -10 * f, 7], [0.5, 8, 1.6], 0.2),
  );
  link.solid(sculpt(pack, bounds(battery, 9), 0.8), m.molded);
  // Contacts of the charger, in their recess
  const x = x1 - 15 * f;
  const y = battery.reduce((sum, p) => sum + p[1] * f, 0) / battery.length - 1;
  const z = outerFace(pack, x, y, 12);
  for (const d of [-3.2, 3.2]) {
    link.solid(rod(v3(x + d, y, z - 1), v3(x + d, y, z + 0.15), 0.8), m.brass);
  }
}

/** Marking on the outer face of a solid */
const marking = (
  solid: Solid,
  [x0, y0]: [number, number],
  angle: number,
  height: number,
  color = "#8f9296",
) =>
  decal(
    "BIKE3D",
    (x, y) => {
      const p = v3(x, y).applyAxisAngle(v3(0, 0, 1), angle);
      p.add(v3(x0, y0));
      return p.setZ(outerFace(solid, p.x, p.y) + 0.15);
    },
    { height, color, font: "italic 600 $px sans-serif" },
  );

/** Super Record with twelve cogs: its body hangs on a small link */
export const RECORD_12: RearLook = {
  links: (f) => [
    {
      gap: -9,
      pivot: [-7, 9],
      far: [-7, 21.5 * f],
      sweep: 6.4,
      rooms: [
        { x: [-6 * f, 15 * f], y: [-10 * f, 21 * f], z: [0, 8.8] },
        { x: [6 * f, 50 * f], y: [-9 * f, 39 * f], z: [0, 8.8] },
        { x: [48 * f, 78 * f], y: [-8 * f, 33 * f], z: [0, 8.8] },
      ],
    },
    {
      gap: 4,
      pivot: [-5, 8],
      sweep: 6.4,
      rooms: [
        { x: [-6 * f, 66 * f], y: [-9 * f, 12 * f], z: [-3.5, 4.5] },
        { x: [30 * f, 93 * f], y: [-30 * f, -6 * f], z: [-7.2, 7.2] },
      ],
    },
  ],

  body(m, k) {
    const s = k.scale;
    const body = new Part();
    const axle = [-34.5 * s, -6.3 * s] as const;
    // Small link, from the bolt on the frame
    const arm = bar([0, 0], [axle[0], axle[1]], 10.5, 11);
    const window = bar(
      [axle[0] * 0.3 + 1, axle[1] * 0.3 + 0.5],
      [axle[0] * 0.56, axle[1] * 0.56],
      3,
      3,
    );
    body.solid(
      sculpt(
        slab((x, y) => Math.min(arm(x, y), -window(x, y)), 77.7, 84, 1.2),
        [axle[0] - 14, axle[1] - 14, 75, 14, 14, 87],
        0.8,
      ),
      m.crank,
    );
    addBolt(body, m, { x: 0, y: 0 }, 85, 7.6, m.black);
    const hub = barrel([...axle, 84.4], [...axle, 101], 13.5, 1.6);
    const shell = common(
      5,
      slab(curved(SHAPES.record12.body, s), 71, 101, 6),
      under(0.42 / s, 0, 136),
      under(0, 0.5 / s, 107),
      under(0, -0.4 / s, 90),
    );
    const solid = carve(
      1,
      k.hold(
        melt(
          4,
          shell,
          hub,
          // Down to the links
          k.yoke(0, [-1.4, 14], 12, 6),
        ),
        0,
        [
          { angle: 0.5, reach: 13 },
          { angle: -0.1, reach: 13 },
        ],
      ),
      // Clearance of the small link
      box([axle[0] / 2, axle[1] / 2, 79], [axle[0] / -2 + 16, 14, 5.2], 1),
    );
    body.solid(
      mould(solid, [-118 * s, -80 * s, 62, axle[0] + 17, 17, 104], 0.8),
      m.forgedCarbon,
    );
    addBolt(body, m, { x: axle[0], y: axle[1] }, 101.8, 9.5, m.black);
    return body;
  },

  link(m, i, l) {
    const link = new Part();
    const shape = SHAPES.record12;
    const f = l / shape.linkReach;
    if (i) {
      addHolder(link, m, shape, f, l, [-5, 8]);
      return link;
    }
    // Cover which hides the mechanism
    const solid = channel(
      outlined(shape.link, f, 2),
      common(1, under(0, 0.3, 7.6), under(0, -0.07, 8.6)),
      { length: l, pivot: [-7, 9], far: [-7, 21.5 * f], z: [0, 5.2, 9] },
    );
    link.solid(
      sculpt(solid, [-9, -14 * f, -7, l + 28 * f, 42 * f, 11], 0.8),
      m.forgedCarbon,
    );
    addLinkPins(link, m, l, [-7, 9], { far: [-7, 21.5 * f] });
    link.add(marking(solid, [50 * f, 19 * f], 0.05, 6, "#c4c7ca"));
    return link;
  },

  knuckle(m, k, z0) {
    const s = k.scale;
    const part = new Part();
    const { knuckle, slot } = SHAPES.record12;
    const shell = common(
      3,
      slab(outlined(knuckle, s, 2.5), z0, z0 + 25, 3),
      under(-0.35 / s, 0, z0 + 21),
      under(0, 0.5 / s, z0 + 26),
    );
    const boss = barrel([0, 0, z0], [0, 0, z0 + 7], 11, 1.5);
    const solid = carve(
      1,
      above(
        z0,
        k.hold(melt(3, shell, boss), 1, [
          { angle: 0.4, reach: 13 },
          { angle: 0.1, reach: 13 },
        ]),
      ),
      slab(outlined(slot, s, 1), z0 + 13, z0 + 40, 0.5),
    );
    part.solid(
      mould(solid, [-66 * s, -28 * s, z0 - 4, 14, 38 * s, z0 + 36], 0.8),
      m.forgedCarbon,
    );
    return part;
  },

  shape: { ...SHAPES.record12, curved: true },
  cage: (m) => ({
    outer: m.forgedCarbon,
    inner: m.crank,
    spider: m.black,
    spokes: 7,
    twist: 0,
    cover: 17,
  }),
};

/** Super Record with thirteen cogs: its body has a window */
export const RECORD_13: RearLook = {
  links: (f) => [
    {
      gap: -9,
      pivot: [-6, 6],
      far: [-6, 19.5 * f],
      sweep: 6.4,
      rooms: [
        { x: [-4 * f, 45 * f], y: [-9 * f, 14 * f], z: [0, 8] },
        { x: [44 * f, 72 * f], y: [-7 * f, 31 * f], z: [0, 8] },
      ],
    },
    {
      gap: 4,
      pivot: [-5, 9],
      sweep: 6.4,
      rooms: [
        { x: [-7 * f, 65 * f], y: [-13 * f, 15 * f], z: [-3.5, 4.5] },
        { x: [22 * f, 79 * f], y: [-33 * f, -7 * f], z: [-7.2, 7.2] },
      ],
    },
  ],

  body(m, k) {
    const s = k.scale;
    const body = new Part();
    const { body: wing, bodyHole } = SHAPES.record13;
    const inside = pierced(scaled(wing as Outline, s), [
      scaled(bodyHole as Outline, s),
    ]);
    const shell = common(
      3,
      slab(inside, 77.7, 99, 2),
      // Thicker towards the motor
      under(-0.18 / s, 0, 91.5),
      under(0.5 / s, 0, 129),
      under(0, 0.35 / s, 102),
    );
    const motor = common(
      2,
      slab(outlined(wing, s, 2), 71, 90, 2),
      (x) => x + 40 * s,
    );
    const ribs = [0, 1, 2, 3, 4].map((i) =>
      placed(
        new THREE.Matrix4()
          .makeRotationZ(-0.5)
          .setPosition((-52 - 1.5 * i) * s, (5 - 5 * i) * s, 98 - i * 0.6),
        box([0, 0, 0], [8 * s, 1.1, 2.2], 0.5),
      ),
    );
    const solid = carve(
      0.6,
      k.hold(
        melt(
          3,
          shell,
          motor,
          barrel([0, 0, 77.7], [0, 0, 92], 12.5, 1.2),
          // Down to the links
          k.yoke(0, [-1.6, 20], 11, 5),
        ),
        0,
        [
          { angle: 0.3, reach: 12 },
          { angle: -0.1, reach: 12 },
        ],
      ),
      ...ribs,
    );
    body.solid(
      mould(solid, [-92 * s, -72 * s, 58, 17, 27 * s, 102], 0.8),
      m.forgedCarbon,
    );
    addBolt(body, m, { x: 0, y: 0 }, 92.8, 8.4, m.black);
    const screw = v3(-34 * s, 21 * s, 87);
    body.solid(rod(screw, screw.clone().add(v3(0, 5.5 * s, 0)), 4.6), m.black);
    return body;
  },

  link(m, i, l) {
    const link = new Part();
    const shape = SHAPES.record13;
    const f = l / shape.linkReach;
    if (i) {
      addHolder(link, m, shape, f, l, [-5, 9]);
      return link;
    }
    const solid = channel(
      outlined(shape.link, f, 1.5),
      common(1, under(0, 0.12, 7.6), under(0, -0.08, 8)),
      { length: l, pivot: [-6, 6], far: [-6, 19.5 * f], z: [0, 5, 8] },
    );
    link.solid(
      sculpt(solid, [-9, -13 * f, -7, l + 28 * f, 34 * f, 10], 0.75),
      m.anodized,
    );
    addLinkPins(link, m, l, [-6, 6], { far: [-6, 19.5 * f] });
    link.add(marking(solid, [29 * f, -0.5 * f], 0.17, 4.6));
    return link;
  },

  knuckle(m, k, z0) {
    const s = k.scale;
    const part = new Part();
    const shell = common(
      3,
      slab(outlined(SHAPES.record13.knuckle, s, 2.5), z0, z0 + 26, 3),
      under(-0.4 / s, 0, z0 + 21),
      under(0, 0.35 / s, z0 + 26.5),
    );
    const boss = barrel([0, 0, z0], [0, 0, z0 + 8], 12, 1.5);
    part.solid(
      mould(
        above(
          z0,
          k.hold(melt(3, shell, boss), 1, [
            { angle: 0.4, reach: 13 },
            { angle: 0.1, reach: 13 },
          ]),
        ),
        [-54 * s, -26 * s, z0 - 4, 15, 46 * s, z0 + 36],
        0.8,
      ),
      m.forgedCarbon,
    );
    return part;
  },

  shape: SHAPES.record13,
  cage: (m) => ({
    outer: m.forgedCarbon,
    inner: m.forgedCarbon,
    spider: m.black,
    spokes: 6,
    twist: 0.5,
    pin: [118, -31],
  }),
};

/** Where the housing of the cable ends, from the bolt */
const STOP = { from: [-55, -35.5], to: [-77, -25] };

/** Ekar: pulled by a cable, with the guide pulley away from the axle */
export const EKAR: RearLook = {
  links: (scale) => {
    // Its links are longer than the rest, compared to the photo
    const f = 1.08 * scale;
    return [
      {
        gap: -7,
        pivot: [-4, 9],
        far: [-4, 32 * f],
        sweep: 6.4,
        rooms: [
          { x: [-3 * f, 64 * f], y: [-3 * f, 37 * f], z: [0, 7.4] },
          { x: [15 * f, 30 * f], y: [-12 * f, 2 * f], z: [-1, 12] },
        ],
      },
      {
        gap: 7,
        pivot: [-9, 4],
        sweep: 6.4,
        rooms: [{ x: [-6 * f, 54 * f], y: [-12 * f, 4], z: [-3.6, 3.6] }],
      },
    ];
  },

  body(m, k) {
    const s = k.scale;
    const body = new Part();
    const { body: arm, recess, stop } = SHAPES.ekar;
    const z = 85.5;
    const shell = common(
      2.5,
      slab(curved(arm, s), 77.7, 95, 3),
      under(0.25 / s, 0, 101),
      under(0, 0.3 / s, 102),
    );
    const { from, to } = STOP;
    const solid = carve(
      1.2,
      melt(
        3,
        k.hold(
          melt(
            2.5,
            shell,
            slab(outlined(stop, s), z - 4.5, z + 4.5, 2),
            barrel([0, 0, 77.7], [0, 0, 92], 11.8, 1.6),
            // Down to the links
            k.yoke(0, [-4.6, 9]),
          ),
          0,
          [
            { angle: 0.3, reach: 11 },
            { angle: 0, reach: 11 },
          ],
        ),
      ),
      slab(outlined(recess, s, 1.5), 90.5, 110, 0.6),
      // Seat of the bolt
      barrel([0, 0, 92.2], [0, 0, 110], 9, 0.4),
    );
    body.solid(mould(solid, [-64 * s, -76 * s, 62, 15, 15, 99], 0.8), m.crank);
    addBolt(body, m, { x: 0, y: 0 }, 93.4, 7.8, m.black);
    // Barrel adjuster on its spring
    const [a, b] = [from, to].map(([x, y]) => v3(x * s, y * s, z));
    const axis = b.clone().sub(a).normalize();
    const on = (d: number) => a.clone().addScaledVector(axis, d * s);
    body.solid(rod(on(-3), on(20), 2.3), m.steel);
    const right = v3(0, 0, 1);
    const up = right.clone().cross(axis);
    const coil = curveThrough(
      Array.from({ length: 41 }, (_, i) =>
        on(5 + (i / 40) * 9)
          .addScaledVector(right, 3.3 * Math.cos((i * Math.PI) / 5))
          .addScaledVector(up, 3.3 * Math.sin((i * Math.PI) / 5)),
      ),
    );
    body.solid(
      sweep(coil, { section: ellipse(0.7), segments: 160, radial: 8 }),
      m.steel,
    );
    const knob = disc(6.2, 0, 9 * s, { chamfer: 1.6, segments: 8 });
    knob.applyQuaternion(
      new THREE.Quaternion().setFromUnitVectors(v3(0, 0, 1), axis),
    );
    const seat = on(14.5);
    body.solid(knob.translate(seat.x, seat.y, seat.z), m.black);
    return body;
  },

  link(m, i, l) {
    const link = new Part();
    const shape = SHAPES.ekar;
    const f = l / shape.linkReach;
    if (i) {
      const solid = clevis(
        slab(outlined(shape.lower, f, 1), -2.8, 2.8, 1),
        l,
        [-9, 4],
        { half: 2.8 },
      );
      link.solid(sculpt(solid, [-8, -15, -7, l + 8, 7, 7], 0.75), m.crank);
      addLinkPins(link, m, l, [-9, 4]);
      return link;
    }
    const [plate, upper] = [shape.link, shape.linkUpper].map((o) =>
      outlined(o, f, 1),
    );
    const solid = melt(
      1.5,
      channel(
        (x, y) => Math.max(plate(x, y), upper(x, y)),
        under(0, -0.03, 7.2),
        {
          length: l,
          pivot: [-4, 9],
          far: [-4, 32 * f],
          wall: 2,
          z: [0.5, 4.6, 7.2],
        },
      ),
      // Seat of the clamp
      barrel([23 * f, -4 * f, 0], [23 * f, -4 * f, 6.4], 6, 0.8),
    );
    link.solid(
      sculpt(solid, [-9, -14 * f, -7, l + 14 * f, 38 * f, 9], 0.75),
      m.anodized,
    );
    addLinkPins(link, m, l, [-4, 9], { far: [-4, 32 * f] });
    link.solid(
      disc(5, 6, 7.8, { chamfer: 0.3 }).translate(23 * f, -4 * f, 0),
      m.steel,
    );
    addSocketHead(
      link,
      v3(23 * f, -4 * f, 8),
      v3(0, 0, 1),
      [4, 4],
      [m.steel, m.pit],
    );
    link.add(marking(solid, [29 * f, 19.5 * f], -0.63, 4.4, "#c4c7ca"));
    return link;
  },

  knuckle(m, k, z0) {
    const s = k.scale;
    const part = new Part();
    const shell = common(
      3,
      slab(curved(SHAPES.ekar.knuckle, s), z0, z0 + 25, 4),
      under(0, 0.35 / s, z0 + 27),
    );
    const drum = barrel([0, 0, z0], [0, 0, z0 + 25], 17.7 * s, 1.6);
    part.solid(
      mould(
        above(
          z0,
          k.hold(melt(3, shell, drum), 1, [
            { angle: 0.3, reach: 12 },
            { angle: 0, reach: 12 },
          ]),
        ),
        [-42 * s, -24 * s, z0 - 3, 23 * s, 44 * s, z0 + 34],
        1,
      ),
      m.crank,
    );
    // Cap of the spring
    const cap = z0 + 25;
    part.solid(disc(15.6 * s, cap - 1, cap + 1, { chamfer: 0.8 }), m.molded);
    part.add(
      decal("B3D", (x, y) => v3(x, y, cap + 1.1), {
        height: 13 * s,
        color: "#4a4d51",
        font: "800 $px sans-serif",
      }),
    );
    return part;
  },

  shape: SHAPES.ekar,
  cage: (m) => ({
    outer: m.crank,
    inner: m.crank,
    spider: m.black,
    spokes: 11,
    twist: 0,
    pin: [124, -24],
  }),

  cable: {
    from: v3(STOP.from[0] + 4, STOP.from[1] - 2, 85.5),
    back: v3(-79, -24, 85.5),
    to: v3(23, -4, 6.8),
  },
};
