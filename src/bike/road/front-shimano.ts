import * as THREE from "three";
import { barrel, box, carve, melt, pill, sculpt, slab } from "../sculpt.ts";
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
import type { Outline } from "./derailleur-shapes.ts";
import { addBolt, common, curved } from "./forging.ts";
import {
  type FrontLook,
  INWARDS,
  RADIUS,
  SPREAD,
  addPin,
  along,
  bounds,
  flared,
  lowered,
  rooms,
  sheet,
  text,
} from "./front-parts.ts";

/* Front derailleur of the Dura-Ace 7800, traced on photos of the real one */

const { smoothstep } = THREE.MathUtils;

const OUTER: Outline = [
  [-76.5, 96.8],
  [-70, 99.4],
  [-58.3, 102.7],
  [-49, 104.1],
  [-39.7, 106.2],
  [-30.4, 108.8],
  [-23.9, 111.4],
  [-20.7, 113.9],
  [-19.1, 116.7],
  [-18.3, 122],
  [-16.5, 122.5],
  [-7.6, 120.9],
  [-7.2, 118.5],
  [-2.5, 117],
  [2.1, 115.7],
  [12.4, 113.6],
  [13.3, 111.4],
  [10, 106.9],
  [5.9, 105.3],
  [-2.5, 105],
  [-11.8, 105.8],
  [-21.1, 104.4],
  [-30.4, 101.3],
  [-39.7, 99.1],
  [-49, 97.2],
  [-58.3, 95.5],
  [-65.3, 91.7],
  [-71.4, 92.3],
  [-76.2, 94.1],
];
const INNER: Outline = [
  [-68.1, 90.5],
  [-66.7, 85.5],
  [-61.1, 82.5],
  [-56, 83.3],
  [-49, 83.9],
  [-39.7, 86.5],
  [-30.4, 90.2],
  [-21.1, 93.7],
  [-11.8, 95.4],
  [-2.5, 95.9],
  [3.1, 97.1],
  [7.7, 101.3],
  [10.5, 105.5],
  [12.8, 111.6],
  [9.6, 113.9],
  [2.1, 114.8],
  [-11.8, 114.4],
  [-19.3, 111.6],
  [-24.8, 107.8],
  [-32.3, 103.2],
  [-39.7, 100.6],
  [-49, 98.3],
  [-58.3, 94.1],
  [-64.9, 91.6],
];
/** Wide link which hides the others */
const LINK: Outline = [
  [-18.3, 146],
  [-16, 147.1],
  [-10, 147.7],
  [-5.8, 146.9],
  [-4.6, 144.6],
  [-4.7, 137.6],
  [-6.4, 133.9],
  [-7.6, 130.2],
  [-7.6, 123.7],
  [-11.8, 123.1],
  [-18.1, 123.7],
  [-17.7, 129.2],
  [-17.4, 133.9],
  [-18.8, 138.5],
  [-19.1, 143.2],
];
/** The outer plate is folded over the chain, below the links */
const FOLD: Outline = [
  [-18.3, 122],
  [-7.6, 120.8],
  [-7.2, 118],
  [-17.6, 119.4],
];
/** Both plates meet in front */
const NOSE: Outline = [
  [2.5, 115.6],
  [12.4, 113.6],
  [13, 111.4],
  [5, 112.6],
];

const HIGH = 141.3;
const LOW = 125;
/** The inner link is lower */
const DROP = 9;
const LENGTH = HIGH - LOW;
/** Rivet which holds both plates behind, below the chain */
const TAIL = { x: -63, y: 87.4 };
/** Clamp of the cable, from the high pivot */
const CLAMP = { x: -20.4, y: 7, z: -5 };

export const DURA_FRONT: FrontLook = {
  links: [
    melt(
      1.5,
      carve(
        1,
        common(
          2.5,
          slab(curved(lowered(LINK, HIGH), 1), -5, 9, 1.5),
          // Rounded face, which comes back inwards below
          barrel([-12, -40, -5.5], [-12, 40, -5.5], 13, 1),
          pill([-12, -30, -52], [-12, 14, -52], 60),
        ),
        // Forged: hollow behind, with a cheek on each side
        box([-12, -5, -8], [4.6, 7.6, 11.4], 1),
      ),
      along([-18.4, -15.6], 0, 0, 4),
      along([-8.4, -5.4], 0, 0, 4),
      along([-17.6, -7.9], -LENGTH, 0, 3.4),
      // Arm pulled by the cable
      pill([-14.5, 4, -1], [-15.6, CLAMP.y, CLAMP.z], 3),
      along([CLAMP.x + 1.6, -13], CLAMP.y, CLAMP.z, 4, 1),
    ),
    melt(
      2,
      along([-10, -3.6], 0, 0, 3.4),
      box([-8.9, -LENGTH / 2, 0], [2.8, LENGTH / 2, 2], 0.8),
      along([-15, -7], -LENGTH, 0, 3.6),
    ),
  ],
  lean: 0.29,
  toward: 1.69,
  high: HIGH,
  low: LOW,
  drop: DROP,
  mount: { x: 2.4, y: 132.6 },
  clamp: [CLAMP.x, CLAMP.y - 2, CLAMP.z + 3],

  body(m) {
    const body = new Part();
    // Block screwed on the frame, with a groove along it
    const block = carve(
      1.5,
      box([2.4, 132.7, -4.5], [5.2, 9.2, 7.5], 1.8),
      barrel([3.8, 110, 6.6], [3.8, 160, 6.6], 4.6, 0.3),
    );
    const tongue = box([-12, 141, 0], [4.1, 5, 9], 1.5);
    const bridge = box([-7.5, 139.5, -7], [9, 6.6, 4.6], 1.8);
    const fork = box([-6.8, 132, -7], [6, 6, 4], 1.5);
    const solid = carve(
      0.8,
      melt(1.5, block, tongue, bridge, fork),
      ...rooms(this, "high"),
    );
    body.solid(sculpt(solid, [-20, 121, -15, 10, 149, 12], 0.7), m.polished);
    // Bolt in the block, from the front
    addSocketHead(
      body,
      v3(7.5, 131, -5),
      v3(1, 0, 0),
      [2.6, 0.4],
      [m.steel, m.pit],
    );
    // Screws of both ends of the travel
    for (const x of [-9, -2.5]) {
      body.solid(rod(v3(x, 143, -8.6), v3(x, 147.4, -8.6), 1.5), m.steel);
      addSocketHead(
        body,
        v3(x, 147.4, -8.6),
        v3(0, 1, 0),
        [2.3, 1.4],
        [m.steel, m.pit],
      );
    }
    body.solid(
      rod(v3(-18.8, HIGH, SPREAD), v3(-5, HIGH, SPREAD), 1.8),
      m.steel,
    );
    body.solid(
      rod(v3(-13, HIGH - DROP, -SPREAD), v3(-0.8, HIGH - DROP, -SPREAD), 1.6),
      m.steel,
    );
    return body;
  },

  link(m, i) {
    const link = new Part();
    if (i) {
      link.solid(
        sculpt(this.links[1], [-18, -LENGTH - 6, -6, 0, 6, 6], 0.7),
        m.polished,
      );
      return link;
    }
    link.solid(
      sculpt(this.links[0], [-22, -LENGTH - 6, -11, -2, 14, 10], 0.6),
      m.polished,
    );
    // Clamp of the cable, screwed from behind
    const { x, y, z } = CLAMP;
    link.solid(rod(v3(x - 0.4, y, z), v3(x + 2, y, z), 4.2), m.steel);
    addSocketHead(
      link,
      v3(x - 0.4, y, z),
      v3(-1, 0, 0),
      [3.2, 4.2],
      [m.steel, m.pit],
    );
    return link;
  },

  cage(m, side) {
    const cage = new Part();
    const face = (x: number, y: number) => {
      const h = Math.hypot(x, y) - RADIUS;
      return side + 1.9 + 1.5 * smoothstep(h, -1, 8);
    };
    const links = rooms(this, "low");
    const ears = [-19.3, -6].map((x) =>
      melt(
        0.8,
        box([x, 122.4, INWARDS + SPREAD], [0.9, 4, 3.6], 0.7),
        along([x - 0.9, x + 0.9], LOW, INWARDS + SPREAD, 3.6, 0.5),
      ),
    );
    const outer = melt(
      1.2,
      sheet(OUTER, face, 1.8),
      slab(curved(FOLD, 1), INWARDS - 3, side + 3, 0.8),
      slab(curved(NOSE, 1), -side - 1.6, side + 2.6, 0.8),
      ...ears,
      box([-12.6, 119.8, INWARDS + SPREAD], [7.4, 1.1, 5], 0.8),
    );
    const metal = m.darkChrome;
    cage.solid(
      sculpt(
        carve(0.6, outer, ...links),
        bounds([...OUTER, [0, 130]], INWARDS - 6, side + 4),
        0.6,
      ),
      metal,
    );
    // Inner plate, with a rim all around its lower channel
    const back = flared(side, 3);
    const edge = curved(INNER, 1);
    const pressed = (x: number, y: number) =>
      back(x, y) + 0.9 * smoothstep(edge(x, y), 1.6, 3.4);
    const low = LOW - DROP;
    const z = INWARDS - SPREAD;
    const lugs = [-16.6, -5.4].map((x) =>
      melt(
        0.8,
        box(
          [x, low - 2, (z - side) / 2 - 0.6],
          [0.9, 3, (-z - side) / 2 + 1.6],
          0.7,
        ),
        along([x - 0.9, x + 0.9], low, z, 3.2, 0.5),
      ),
    );
    const inner = melt(
      1.2,
      sheet(INNER, pressed, 1.7),
      slab(curved(FOLD, 1), INWARDS - 3, -side + 1, 0.8),
      box([-12.4, 117, -side - 1], [6, 4, 0.9], 0.6),
      ...lugs,
    );
    cage.solid(
      sculpt(
        carve(0.6, inner, ...links),
        bounds([...INNER, [0, 124]], z - 4, -side + 3),
        0.6,
      ),
      metal,
    );
    addPin(cage, [-20.6, -4.8], LOW, INWARDS + SPREAD, m.steel, m.pit);
    // Spring around the lower pivot of the inner link
    cage.solid(rod(v3(-18, low, z), v3(5, low, z), 1.6), m.steel);
    cage.solid(rod(v3(4.4, low, z), v3(5.4, low, z), 4), m.steel);
    const turns = 6;
    const coil = curveThrough(
      Array.from({ length: turns * 12 + 1 }, (_, n) => {
        const a = (n * Math.PI) / 6;
        return v3(
          -3.6 + (7.4 * n) / (turns * 12),
          low + 3.7 * Math.cos(a),
          z + 3.7 * Math.sin(a),
        );
      }),
    );
    cage.solid(
      sweep(coil, { section: ellipse(0.62), segments: 200, radial: 8 }),
      m.steel,
    );
    cage.solid(
      rod(v3(3.6, low - 2, z + 3.2), v3(3.2, low - 9, -side - 1), 0.62),
      m.steel,
    );
    // Rivet behind, below the chain
    cage.solid(
      disc(3, -side - 4.6, side + 2, { chamfer: 0.3 }).translate(
        TAIL.x,
        TAIL.y,
        0,
      ),
      metal,
    );
    cage.solid(
      sculpt(
        pill(
          [TAIL.x, TAIL.y, side + 1.2],
          [TAIL.x - 4, TAIL.y + 6, side + 1],
          2,
        ),
        [TAIL.x - 8, TAIL.y - 4, side - 3, TAIL.x + 4, TAIL.y + 10, side + 5],
        0.6,
      ),
      metal,
    );
    addBolt(cage, m, TAIL, side + 3, 3.6, m.steel);
    cage.add(text([-3.6, 112.6], -0.2, 4.6, "#eceded", face));
    return cage;
  },
};
