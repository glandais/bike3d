import * as THREE from "three";
import type { Materials } from "../materials.ts";
import {
  type Solid,
  barrel,
  box,
  carve,
  melt,
  polygonField,
  sculpt,
  slab,
} from "../sculpt.ts";
import { Part, addSocketHead, disc, rod, v3 } from "../shapes.ts";
import { common, curved } from "./forging.ts";
import {
  type FrontLook,
  INWARDS,
  RADIUS,
  WIDE,
  addCoil,
  addRivet,
  along,
  bounds,
  ear,
  flared,
  lowered,
  panel,
  rooms,
  text,
} from "./front-parts.ts";
import { TIAGRA } from "./front-shapes.ts";

/* Front derailleur of the cheaper groupsets of Shimano, pulled by a cable */

const { smoothstep } = THREE.MathUtils;

const HIGH = 151.5;
const LOW = 134.5;
/** The inner link is lower */
const DROP = 17;
const LENGTH = HIGH - LOW;
/** Pivots of the inner link, on the body and on the cage */
const INNER_HIGH = HIGH - DROP;
const INNER_LOW = LOW - DROP;
/** Eyes of the inner link, along the pivots */
const EYES = [-7.4, 5.4];
/** Clamp of the cable, from the high pivot */
const CLAMP = { x: -21.4, y: 34, z: -10 };

const pocket = polygonField(TIAGRA.pocket);
const outerFace = (side: number) => (x: number, y: number) =>
  side +
  3.8 -
  1.9 * smoothstep(pocket(x, y), -1.8, 2) -
  // The end of the blade comes back inwards
  0.7 * Math.max(0, 0.87 * (-66 - x) + 0.5 * (89 - y));

/** Inner plate, with a long pressed panel instead of windows */
function innerPlate(side: number): Solid {
  const edge = curved(TIAGRA.inner, 1);
  const raised = polygonField(TIAGRA.panel, 0.5);
  const flare = flared(side, 2.6);
  // Rolled below, and in front
  const rim = (x: number, y: number) =>
    Math.max(smoothstep(x, -4, 6), 1 - smoothstep(Math.hypot(x, y), 95.5, 100));
  return panel(
    edge,
    (x, y) =>
      flare(x, y) -
      1.3 * rim(x, y) * (1 - smoothstep(edge(x, y), 0.4, 3)) +
      smoothstep(raised(x, y), -1, 0.8) +
      // Fold in front of the rivet
      smoothstep(-0.55 * (x + 56) - 0.83 * (y - 80), -1, 1),
    1.6,
  );
}

function createCage(m: Materials, side: number): Part {
  const cage = new Part();
  const face = outerFace(side);
  const back = -side - 1.6;
  const links = rooms(TIAGRA_FRONT, "low");
  // Out of the teeth of the big ring
  const teeth: Solid = (x, y, z) =>
    Math.max(Math.hypot(x, y) - RADIUS + 1.2, 3.4 - side - z);
  const pin = INWARDS + WIDE;
  const outer = melt(
    0.8,
    panel(polygonField(TIAGRA.outer, 0.4), face, 1.7),
    slab(polygonField(TIAGRA.bridge, 0.3), back, side + 3.4, 0.6),
    slab(polygonField(TIAGRA.saddle, 0.3), pin - 5, side + 3.4, 0.6),
    // Second step of the fold
    box([10.4, 114.4, side + 2.4], [2.6, 0.9, 1.2], 0.6),
    carve(
      0.5,
      slab(polygonField(TIAGRA.heel, 0.3), back - 3, side - 1.4, 0.5),
      teeth,
    ),
    // Fork of the outer link
    ...[-14.8, 2.2].map((x) =>
      melt(
        0.8,
        along([x - 0.8, x + 0.8], LOW, pin, 3.7, 0.5),
        box([x, 131, pin], [0.8, 3.6, 3.4], 0.5),
      ),
    ),
  );
  cage.solid(
    sculpt(
      carve(0.6, outer, ...links),
      bounds([...TIAGRA.outer, [0, 138]], back - 3, side + 4),
      0.7,
    ),
    m.chrome,
  );
  const inner = melt(
    1,
    innerPlate(side),
    ear(
      [
        [-side, 125.6],
        [-17, 122],
        [-21.6, 119.6],
        [-21.4, 115],
        [-17.6, 113],
        [-side - 1, 110],
      ],
      8.4,
      10,
    ),
    ear(
      [
        [-side, 125.6],
        [-17, 122],
        [-21.6, 119.6],
        [-21.4, 115],
        [-17.6, 113],
        [-side - 1, 110],
      ],
      -12.4,
      -10.8,
    ),
  );
  cage.solid(
    sculpt(
      carve(0.6, inner, ...links),
      bounds(TIAGRA.inner, -23, 2 - side),
      0.7,
    ),
    m.chrome,
  );
  // Rivet of both plates
  const rivet = { x: -62, y: 77 };
  const top = flared(side, 2.6)(rivet.x, rivet.y);
  cage.solid(
    disc(3.6, top - 1.6, top + 1.7, { chamfer: 0.6 }).translate(
      rivet.x,
      rivet.y,
      0,
    ),
    m.steel,
  );
  addRivet(cage, [-15.6, 3], LOW, pin, m.steel);
  // Pivot of the inner link, with its spring
  const low = INWARDS - WIDE;
  addRivet(cage, [-12.4, 10], INNER_LOW, low, m.steel);
  cage.solid(rod(v3(-5, INNER_LOW, low), v3(3, INNER_LOW, low), 2.5), m.black);
  addCoil(cage, [-4.4, 2.4], INNER_LOW, low, m.steel, { radius: 3.4 });
  cage.solid(
    rod(v3(2.4, INNER_LOW - 3, low), v3(1, 107.6, -side - 1.6), 0.62),
    m.steel,
  );
  cage.add(text([-46, 100.4], 0.52, 4.8, "#6d7176", face));
  return cage;
}

function createBody(m: Materials): Part {
  const body = new Part();
  const block = common(
    2,
    box([-0.6, 150.2, -2], [11.6, 10.2, 11], 2.5),
    // Lower in front of the arm
    (_x, y, z) => 0.5 * (y - 158) + 0.87 * (z - 2),
  );
  // Boss of the arm, seen through its opening
  const boss = along([-12.6, -2], HIGH - 1, WIDE - 1, 6, 1.2);
  const legs = [
    box([9, 136, -8.6], [2.2, 7, 4.4], 1.4),
    box([-11.2, 136, -8.6], [1.8, 7, 4.4], 1.4),
  ];
  body.solid(
    sculpt(
      carve(
        0.8,
        melt(2, block, boss, ...legs),
        ...rooms(TIAGRA_FRONT, "high"),
        // Between both legs
        box([-1.2, 134.4, -10], [7.8, 6, 9], 1),
      ),
      [-16, 125, -16, 15, 163, 18],
      0.8,
    ),
    m.black,
  );
  body.solid(rod(v3(-18.4, HIGH, WIDE), v3(3.4, HIGH, WIDE), 1.8), m.steel);
  addRivet(body, [-13, 11.2], INNER_HIGH, -WIDE, m.steel);
  // Screws of both ends of the travel
  for (const x of [-7.4, 0.6]) {
    addSocketHead(
      body,
      v3(x, 160, -5.6),
      v3(0, 1, 0),
      [2.5, 1.2],
      [m.steel, m.pit],
    );
  }
  return body;
}

/** Arm of the cable: hollow, wide at its pivot, with an opening */
function createArm(): Solid {
  const field = polygonField(lowered(TIAGRA.arm, HIGH), 0.4);
  const hole = polygonField(lowered(TIAGRA.opening, HIGH), 0.4);
  // It leans inwards above, and comes back below the pivot
  const face = (_x: number, y: number) =>
    10.4 - 0.42 * Math.max(0, y - 2) - 0.05 * Math.max(0, -4 - y) ** 2;
  const shell = panel((x, y) => Math.min(field(x, y), -hole(x, y)), face, 11);
  const hollow = panel(
    (x, y) => Math.min(field(x, y) - 2.4, 30 - y),
    (x, y) => face(x, y) - 3,
    22,
  );
  return melt(
    1.2,
    common(
      0.8,
      carve(0.8, shell, hollow),
      // Thin below, between the ears of the cage
      (_x, y, z) => -z - 4 - 0.4 * Math.max(0, y),
    ),
    along([-17.6, -13.8], 0, 0, 4.6),
    along([-0.6, 3], 0, 0, 4.6),
    along([-13.4, 0.2], -LENGTH, 0, 3.8),
    barrel([CLAMP.x + 1, CLAMP.y, CLAMP.z], [-14.6, CLAMP.y, CLAMP.z], 5, 1),
  );
}

export const TIAGRA_FRONT: FrontLook = {
  links: [
    createArm(),
    melt(
      1,
      ...EYES.flatMap((x) => [
        along([x - 1.8, x + 1.8], 0, 0, 3.6),
        along([x - 1.8, x + 1.8], -LENGTH, 0, 3.6),
        box([x, -LENGTH / 2, 0], [1.8, LENGTH / 2, 1.6], 0.7),
      ]),
      box([-1, -LENGTH / 2, 0.4], [6, 3.2, 1], 0.7),
    ),
  ],
  lean: 0.28,
  toward: 1.72,
  high: HIGH,
  low: LOW,
  drop: DROP,
  spread: WIDE,
  mount: [10.8, 150, -4],
  clamp: [CLAMP.x - 1, CLAMP.y - 3, CLAMP.z + 2.4],
  exit: [-20, 39, 12],
  body: createBody,

  link(m, i) {
    const link = new Part();
    if (i) {
      link.solid(
        sculpt(this.links[1], [-13, -LENGTH - 7, -7, 11, 7, 7], 0.7),
        m.steel,
      );
      return link;
    }
    link.solid(
      sculpt(this.links[0], bounds(lowered(TIAGRA.arm, HIGH), -17, 12), 0.75),
      m.crank,
    );
    // Clamp of the cable, screwed from behind
    const { x, y, z } = CLAMP;
    link.solid(rod(v3(x - 1.2, y, z), v3(x + 1.4, y, z), 4.4), m.steel);
    addSocketHead(
      link,
      v3(x - 1.2, y, z),
      v3(-1, 0, 0),
      [3.6, 3.4],
      [m.steel, m.pit],
    );
    return link;
  },

  cage: createCage,
};
