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
  facet,
  flared,
  lowered,
  outline,
  panel,
  rooms,
  text,
} from "./front-parts.ts";
import { DI2 } from "./front-shapes.ts";

/* Electric front derailleur of Shimano, traced on photos of the 105 */

const { smoothstep } = THREE.MathUtils;

const HIGH = 163;
const LOW = 141;
/** The inner link is lower */
const DROP = 19;
const LENGTH = HIGH - LOW;
/** Pivots of the inner link, on the body and on the cage */
const INNER_HIGH = HIGH - DROP;
const INNER_LOW = LOW - DROP;
/** Arms of the inner link, along the pivots */
const ARMS = [-18.6, 6.4];

/** Depth in the pocket of the blade, and at its folded end */
const pocket = polygonField(DI2.pocket);
/** From the fold of the end of the blade, backwards */
const behind = (x: number, y: number) => -0.8 * (x + 77) - 0.6 * (y - 79.7);

const outerFace = (side: number) => (x: number, y: number) =>
  side +
  4 -
  2 * smoothstep(pocket(x, y), -1.9, 2.1) -
  0.62 * Math.max(0, behind(x, y));

/** Inner plate: stamped, with a rolled edge and lips around its windows */
function innerPlate(side: number): Solid {
  const edge = curved(DI2.inner, 1);
  const windows = DI2.windows.map((w) => polygonField(w, 0.5));
  const hole = (x: number, y: number) =>
    Math.max(...windows.map((w) => w(x, y)));
  const flare = flared(side, 3);
  const face = (x: number, y: number) =>
    flare(x, y) -
    1.3 * (1 - smoothstep(edge(x, y), 0.4, 2.6)) -
    0.8 * smoothstep(hole(x, y), -1.6, -0.2) +
    // Fold in front of the last window
    1.1 * smoothstep(-0.44 * (x + 54) - 0.9 * (y - 81), -1.2, 1.2) -
    // Facet of the high end, and its dimple
    1.4 * smoothstep(0.62 * (x + 6) - 0.78 * (y - 100), -1, 5) -
    1.2 * (1 - smoothstep(Math.hypot(x - 17.4, (y - 110) * 0.7), 1.6, 3.6));
  return panel((x, y) => Math.min(edge(x, y), -hole(x, y)), face, 1.6);
}

function createCage(m: Materials, side: number): Part {
  const cage = new Part();
  const face = outerFace(side);
  const back = -side - 1.6;
  const links = rooms(DI2_FRONT, "low");
  // Out of the teeth of the big ring
  const teeth: Solid = (x, y, z) =>
    Math.max(Math.hypot(x, y) - RADIUS + 1.2, 3.4 - side - z);
  const pin = INWARDS + WIDE;
  const blade = melt(
    0.8,
    panel(polygonField(DI2.outer, 0.4), face, 1.7),
    slab(polygonField(DI2.bridge, 0.3), back, side + 3.6, 0.6),
    slab(polygonField(DI2.saddle, 0.3), back, side + 3.6, 0.6),
    // Hook of the arm, in the pocket
    box([4.2, 114.4, side + 2.6], [2.6, 0.9, 1.2], 0.5),
    // Blade closed behind, below the chain
    carve(
      0.5,
      slab(polygonField(DI2.heel, 0.3), back - 3, side - 1.4, 0.5),
      teeth,
    ),
  );
  cage.solid(
    sculpt(
      carve(0.6, blade, ...links),
      bounds(DI2.outer, back - 3, side + 4),
      0.75,
    ),
    m.chrome,
  );
  const inner = melt(
    1,
    innerPlate(side),
    ear(
      [
        [-side, 132],
        [-13, 129.4],
        [-20.6, 125.6],
        [-21.6, 121.4],
        [-19, 118],
        [-side - 2, 106],
      ],
      21.6,
      23.4,
    ),
    ear(
      [
        [-side, 128],
        [-18, 126],
        [-21.6, 122.6],
        [-20, 118.4],
        [-side - 1, 110],
      ],
      -23.4,
      -21.8,
    ),
  );
  cage.solid(
    sculpt(carve(0.6, inner, ...links), bounds(DI2.inner, -23, 2 - side), 0.75),
    m.chrome,
  );
  // Its last part is screwed to the end of the blade
  const tab = flared(side, 3);
  cage.solid(
    sculpt(
      panel(polygonField(DI2.tab, 0.4), (x, y) => tab(x, y) + 0.7, 1.6),
      bounds(DI2.tab, back - 5, 2 - side),
      0.7,
    ),
    m.chrome,
  );
  // Rivet of this part
  const bolt = { x: -70.6, y: 78.8 };
  const top = tab(bolt.x, bolt.y);
  cage.solid(
    disc(2.9, top - 1.4, top + 1.8, { chamfer: 0.5 }).translate(
      bolt.x,
      bolt.y,
      0,
    ),
    m.steel,
  );
  // Fork of the outer link
  const fork = melt(
    0.8,
    ...[-25, -9].map((x) =>
      melt(
        0.8,
        along([x - 0.9, x + 0.9], LOW, pin, 3.6, 0.5),
        box([x, 137.6, pin], [0.9, 3.4, 3.2], 0.5),
      ),
    ),
    box([-17, 135.8, pin - 1], [8.9, 0.9, 3.6], 0.6),
  );
  cage.solid(
    sculpt(carve(0.5, fork, ...links), [-29, 131, -7, -5, 147, 6], 0.7),
    m.black,
  );
  addRivet(cage, [-26, -8], LOW, pin, m.steel);
  // Pivot of the inner link, with its spring
  const low = INWARDS - WIDE;
  addRivet(cage, [-23.4, 23.4], INNER_LOW, low, m.steel);
  cage.solid(
    rod(v3(-1.2, INNER_LOW, low), v3(4.6, INNER_LOW, low), 3.2),
    m.black,
  );
  cage.solid(
    rod(v3(-16.6, INNER_LOW, low), v3(-1.2, INNER_LOW, low), 2.6),
    m.black,
  );
  addCoil(cage, [-10.6, -2.2], INNER_LOW, low, m.steel, {
    radius: 3.4,
    turns: 6,
  });
  cage.solid(
    rod(v3(-2.4, INNER_LOW - 3, low), v3(1.6, 109, -side - 1.6), 0.62),
    m.steel,
  );
  cage.add(text([-52, 97.4], 0.63, 6.4, "#6d7176", face));
  return cage;
}

function createBody(m: Materials): Part {
  const body = new Part();
  const head = common(
    1.2,
    slab(outline(DI2.head, 0.6), -13, 15, 1.2),
    // Flat outside, then sloping towards the top and the front
    facet({ x: 0, y: 183 }, Math.PI / 2, 0.6, 15),
    facet({ x: 10, y: 170 }, 0.2, 0.5, 15),
  );
  // Its cover is a bit bigger than the part in front of it
  const cover: Solid = (x, y, z) =>
    head(x, y, z) + 0.7 * smoothstep(x - 1 + 0.1 * (y - 180), -1, 1);
  const leg = common(
    1.2,
    slab(outline(DI2.leg, 0.6), -13, 11, 1.2),
    facet({ x: 14, y: 160 }, 0, 0.7, 11),
  );
  const shell = melt(
    0.8,
    cover,
    leg,
    slab(outline(DI2.motor, 1), -13, 3.4, 2.5),
    // Hinge of the outer link
    ...[-27.6, -8.2].map((x) =>
      melt(
        1,
        along([x - 1, x + 1], HIGH, WIDE, 4, 0.6),
        box([x, 168, WIDE - 1], [1, 4, 4.4], 0.6),
      ),
    ),
  );
  const solid = carve(
    0.8,
    shell,
    // Seat of the inner link and of its spring
    box([-4.4, 139.6, -12], [16.2, 10.6, 8.6], 1.5),
    ...rooms(DI2_FRONT, "high"),
  );
  body.solid(
    sculpt(
      solid,
      bounds([...DI2.head, ...DI2.motor, ...DI2.leg], -13, 15),
      0.9,
    ),
    m.molded,
  );
  addRivet(body, [-28.6, -7.2], HIGH, WIDE, m.steel);
  // Inner link: its pivot, held by the leg and by the case, and its spring
  body.solid(
    rod(v3(-22, INNER_HIGH, -WIDE), v3(18, INNER_HIGH, -WIDE), 1.8),
    m.steel,
  );
  addSocketHead(
    body,
    v3(20.3, INNER_HIGH + 2, -4.6),
    v3(1, 0, 0),
    [2.4, 1.2],
    [m.black, m.pit],
  );
  body.solid(
    rod(v3(-16, INNER_HIGH, -WIDE), v3(4, INNER_HIGH, -WIDE), 2.6),
    m.black,
  );
  addCoil(body, [-14.6, -4], INNER_HIGH, -WIDE, m.steel, {
    radius: 4,
    turns: 7.5,
  });
  // Bolt of the frame, on its conical washer
  const [y, z] = [158, -4];
  body.solid(rod(v3(18, y, z), v3(22.4, y, z), 5.4), m.brushed);
  addSocketHead(
    body,
    v3(22.4, y, z),
    v3(1, 0, 0),
    [3.9, 4.6],
    [m.steel, m.pit],
  );
  // Screw which sets the travel
  addSocketHead(
    body,
    v3(12.5, 152.6, 10.4),
    v3(0, 0, 1),
    [1.9, 0.7],
    [m.black, m.pit],
  );
  return body;
}

export const DI2_FRONT: FrontLook = {
  links: [
    melt(
      2,
      // Wide band, bent in front of the motor
      panel(
        polygonField(lowered(DI2.link, HIGH), 0.4),
        (_x, y) => 5 - 0.012 * (y + 9) ** 2,
        2.8,
      ),
      along([-25.6, -10.4], 0, 0, 4),
      along([-22.9, -10.8], -LENGTH, 0, 3.9),
    ),
    melt(
      0.8,
      ...ARMS.map((x) =>
        melt(
          0.8,
          box([x, -LENGTH / 2, 0], [0.9, LENGTH / 2, 2.8], 0.5),
          along([x - 0.9, x + 0.9], 0, 0, 3.6, 0.5),
          along([x - 0.9, x + 0.9], -LENGTH, 0, 3.6, 0.5),
        ),
      ),
      // Plate between both arms
      carve(
        0.5,
        box([-6.1, -LENGTH / 2, 2], [12.6, 4.4, 0.8], 0.5),
        barrel([-3, -LENGTH / 2, -9], [-3, -LENGTH / 2, 9], 1.7, 0.2),
      ),
    ),
  ],
  lean: 0.28,
  toward: 1.72,
  high: HIGH,
  low: LOW,
  drop: DROP,
  spread: WIDE,
  body: createBody,

  link(m, i) {
    const link = new Part();
    const shape = [
      [-26, 5],
      [8, 5],
      [8, -LENGTH - 5],
      [-26, -LENGTH - 5],
    ] as [number, number][];
    link.solid(
      sculpt(this.links[i], bounds(shape, -4, 5), 0.7),
      i ? m.steel : m.black,
    );
    return link;
  },

  cage: createCage,
};
