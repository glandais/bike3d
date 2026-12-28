import * as THREE from "three";
import { decal } from "../decals.ts";
import {
  barrel,
  box,
  carve,
  melt,
  pill,
  polygonField,
  sculpt,
  slab,
} from "../sculpt.ts";
import {
  Part,
  addSocketHead,
  curveThrough,
  disc,
  ellipse,
  rod,
  sweep,
  v3,
} from "../shapes.ts";
import { SHAPES } from "./derailleur-shapes.ts";
import {
  addBolt,
  addLinkPins,
  channel,
  common,
  curved,
  mould,
  outerFace,
  outlined,
  touch,
  under,
} from "./forging.ts";
import type { RearLook } from "./rear-models.ts";

/* Dura-Ace 7800, traced on photos of the real one */

const OUTER: [number, number] = [-11, 12];
const INNER: [number, number] = [-9, 9];

/** End of the cable housing, from the bolt, and where the housing comes from */
const ADJUSTER = { x: -29, y: -58.5, z: 84 };
const BACK = v3(-0.93, 0.36, 0).normalize();

export const DURA: RearLook = {
  links: (scale) => {
    // Its links are longer than the rest, compared to the photo
    const f = 1.08 * scale;
    return [
      {
        gap: -8.5,
        pivot: OUTER,
        sweep: 10,
        rooms: [
          { x: [-4.2, 50 * f], y: [-12 * f, 21 * f], z: [2, 9.4] },
          { x: [16 * f, 30 * f], y: [-30 * f, -5 * f], z: [-4, 9] },
        ],
      },
      {
        gap: 7,
        pivot: INNER,
        sweep: 9,
        rooms: [{ x: [0, 47 * f], y: [-9, 9], z: [-7, 1] }],
      },
    ];
  },

  body(m, k) {
    const s = k.scale;
    const body = new Part();
    const shell = common(
      5,
      slab(curved(SHAPES.dura.body, s), 74, 108, 6),
      // Same slope as the face of the link, then back towards the bottom
      under(-0.39, -0.64, 81.5),
      under(0.1, 0.4, 119),
    );
    const boss = barrel([0, 0, 77.7], [0, 0, 99], 11.4, 2);
    // Holds the barrel adjuster
    const stop = v3(ADJUSTER.x * s, ADJUSTER.y * s, ADJUSTER.z);
    const collar = barrel(
      stop.clone().addScaledVector(BACK, -8).toArray(),
      stop.toArray(),
      5.6,
      1,
    );
    const solid = carve(
      0.8,
      k.hold(melt(4, shell, boss, collar), 0, [
        { angle: 0.65, reach: 12, half: 2.6 },
        { angle: -0.1, reach: 12 },
      ]),
      barrel([0, 0, 97.8], [0, 0, 110], 9.4, 0.4),
    );
    body.solid(
      mould(solid, [-50 * s, -70 * s, 64, 15, 15, 102], 0.75),
      m.polished,
    );
    // Pivot: a dark seal, a collar and the bolt in it
    body.solid(disc(9.2, 96, 98.4, { chamfer: 0.4 }), m.black);
    body.solid(disc(8.2, 96, 99, { chamfer: 0.5 }), m.brushed);
    addBolt(body, m, { x: 0, y: 0 }, 99.2, 5.6, m.steel);
    // Both limit screws, on their dark plate at the back
    const back = v3(-0.9, 0.42, 0).normalize();
    const side = v3(0, 0, 1);
    for (const d of [-4.5, 4.5]) {
      const from = v3(-20 * s, -31 * s, 83)
        .addScaledVector(back, 40)
        .addScaledVector(side, d);
      const p = touch(solid, from, back.clone().negate());
      body.solid(
        rod(
          p.clone().addScaledVector(back, -2),
          p.clone().addScaledVector(back, 0.5),
          3.6,
        ),
        m.black,
      );
      addSocketHead(body, p, back, [2.5, 1.6], [m.steel, m.pit]);
    }
    // Barrel adjuster: a dark knob on its thread
    const on = (d: number) => stop.clone().addScaledVector(BACK, d);
    body.solid(rod(on(-3), on(6), 2.6), m.steel);
    const knob = new THREE.LatheGeometry(
      [
        [0, 0.6],
        [5, 0.6],
        [5.6, 1.6],
        [4.8, 6],
        [5.4, 11],
        [4.4, 13.5],
        [0, 13.5],
      ].map(([r, h]) => new THREE.Vector2(r, h)),
      28,
    );
    knob.applyQuaternion(
      new THREE.Quaternion().setFromUnitVectors(v3(0, 1, 0), BACK),
    );
    body.solid(knob.translate(stop.x, stop.y, stop.z), m.molded);
    // Screw against the stop of the hanger
    body.solid(
      sculpt(
        melt(
          2,
          box([-9.5 * s, -9 * s, 80.5], [3.4, 5, 2.6], 1),
          pill([-9.5 * s, -9 * s, 80.5], [-6 * s, -10 * s, 86], 3),
        ),
        [-22, -24, 74, 6, 4, 92],
        0.7,
      ),
      m.polished,
    );
    return body;
  },

  link(m, i, l) {
    const link = new Part();
    const f = l / SHAPES.dura.linkReach;
    if (i) {
      const bar = channel(
        polygonField(
          [
            [-4, -9],
            [-4, 9],
            [l * 0.3, 6.5],
            [l * 0.7, 6.5],
            [l + 4, 9],
            [l + 4, -9],
            [l * 0.7, -6.5],
            [l * 0.3, -6.5],
          ],
          1,
        ),
        under(0, 0, 20),
        { length: l, pivot: INNER, z: [2, 5, 6.8] },
      );
      // Its face is inwards
      const solid = (x: number, y: number, z: number) => bar(x, y, -z);
      link.solid(sculpt(solid, [-9, -12, -10, l + 9, 12, 8], 0.8), m.crank);
      addLinkPins(link, m, l, INNER);
      // Spring of the parallelogram, seen between both links
      const turns = 11;
      const [from, to] = [10, l - 10];
      const at = (t: number, a: number) =>
        v3(from + (to - from) * t, 4 * Math.cos(a) - 1, 7 + 4 * Math.sin(a));
      const coil = curveThrough(
        Array.from({ length: turns * 10 + 1 }, (_, n) =>
          at(n / (turns * 10), (n * Math.PI) / 5),
        ),
      );
      link.solid(
        sweep(coil, { section: ellipse(0.75), segments: 260, radial: 8 }),
        m.brass,
      );
      for (const [t, x] of [
        [0, 1],
        [1, l - 1],
      ]) {
        link.solid(rod(at(t, 0), v3(x, 7.5, 3.4), 0.75), m.brass);
      }
      return link;
    }
    const face = under(0, 0.1, 8.7);
    const low = under(0, -0.12, 9.6);
    const solid = melt(
      2.5,
      channel(outlined(SHAPES.dura.link, f, 2), common(3, face, low), {
        length: l,
        pivot: OUTER,
        z: [0, 5.4, 9.2],
      }),
      // Arm of the cable clamp
      pill([23 * f, -5 * f, 4.5], [23 * f, -17 * f, 3.4], 4.4),
    );
    link.solid(
      sculpt(solid, [-10, -27 * f, -7, l + 10, 24 * f, 11], 0.8),
      m.polished,
    );
    addLinkPins(link, m, l, OUTER);
    // Clamp of the cable: a washer and its screw, below the arm
    const y = -21.4 * f;
    link.solid(
      rod(v3(23 * f, y - 1.6, 3.4), v3(23 * f, y + 1, 3.4), 4.6),
      m.steel,
    );
    addSocketHead(
      link,
      v3(23 * f, y - 1.6, 3.4),
      v3(0, -1, 0),
      [3.7, 4],
      [m.steel, m.pit],
    );
    link.add(
      decal(
        "BIKE3D",
        (x, y0) => {
          const p = v3(24 * f + x, 8.5 * f + y0);
          return p.setZ(outerFace(solid, p.x, p.y, 20) + 0.12);
        },
        { height: 6, color: "#33363a", font: "italic 700 $px sans-serif" },
      ),
    );
    return link;
  },

  knuckle(m, k, z0) {
    const s = k.scale;
    const part = new Part();
    const top = z0 + 36;
    const helmet = common(
      6,
      slab(curved(SHAPES.dura.knuckle, s), z0 + 9, top, 6),
      // From a ridge, down to the front and to the bottom
      under(-0.75 / s, 0.1 / s, top - 2),
      under(0.1 / s, 0.75 / s, top + 1),
      // Not in front of the link
      under(-0.39, -0.64, z0 + 32.5),
    );
    const tube = barrel([0, 0, z0], [0, 0, z0 + 24], 12.6 * s, 1.5);
    const solid = k.hold(
      melt(5, helmet, tube),
      1,
      [
        { angle: 0.55, reach: 12, half: 2.6 },
        { angle: -0.2, reach: 14 },
      ],
      2,
    );
    part.solid(
      mould(solid, [-32 * s, -20 * s, z0 - 4, 20 * s, 38 * s, top + 5], 0.75),
      m.polished,
    );
    part.solid(disc(13 * s, z0 - 1, z0 + 0.6, { chamfer: 0.3 }), m.black);
    return part;
  },

  shape: { ...SHAPES.dura, curved: true },
  cage: (m) => ({
    outer: m.polished,
    inner: m.crank,
    spider: m.black,
    spokes: 0,
    thickness: 3,
    cell: 0.5,
    flush: true,
    twist: 0,
  }),

  cable: {
    from: v3(ADJUSTER.x, ADJUSTER.y, ADJUSTER.z),
    back: v3(ADJUSTER.x + BACK.x * 13, ADJUSTER.y + BACK.y * 13, ADJUSTER.z),
    to: v3(24.8, -22.4, 3.4),
  },
};
