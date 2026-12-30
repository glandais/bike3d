import * as THREE from "three";
import { type Drawing, artwork, decal } from "../decals.ts";
import type { Materials } from "../materials.ts";
import {
  type Solid,
  barrel,
  box,
  carve,
  corner,
  melt,
  sculpt,
  slab,
} from "../sculpt.ts";
import {
  type Field,
  Part,
  addSocketHead,
  bar,
  blend,
  disc,
  keep,
  rod,
  symmetric,
  v3,
} from "../shapes.ts";
import { plate, polygon } from "../tubes.ts";
import {
  type Pedal,
  type Points,
  heights,
  held,
  rounded,
  spun,
} from "./pedal-parts.ts";

/*
 * Clipless pedal for gravel and mountain bikes, after the XTR PD-M9200: traced
 * on photos of its sides. x: forward, y: above the axle, z: from the middle of
 * the shoe, towards the outside of the bike. Both faces are the same, half a
 * turn apart around the axle: only the upper one is drawn.
 */

const { smoothstep } = THREE.MathUtils;

/** From the face of the crank arm to the middle of the shoe */
export const AXLE = 55;
/** Radius of the housing of the bearings */
const TUBE = 7.9;
/** Pin of the binding of the upper face, behind the axle */
const PIN = { x: -19.2, y: -1.1 };
/** Upper side of the steel plates */
const PLATE = 8.2;

/** Arms which hold the bindings, from the side; the same after half a turn */
const ARM = (() => {
  const half: Points = [
    [12.8, 6.9],
    [14.6, 4.6],
    [19.4, 4.5],
    [22.3, 2.9],
    [22.3, -0.5],
    [19.6, -2.4],
    [14.8, -2.4],
    [12.8, -6.9],
  ];
  return rounded(
    [...half, ...half.map(([x, y]): [number, number] => [-x, -y])],
    0.9,
  );
})();

const body: Solid = carve(
  0.5,
  melt(
    2.4,
    barrel([0, 0, -35], [0, 0, 27], TUBE, 0.4),
    barrel([0, 0, 22.4], [0, 0, 31], 8.7, 0.9),
    slab(ARM, -24.1, -16.6, 0.8),
    slab(ARM, 16.7, 24.2, 0.8),
  ),
  // Around the cap of the axle
  barrel([0, 0, 29.6], [0, 0, 36], 5.8, 0.2),
);

/** Eyes of the steel plate, on the arms: x, z */
const SCREWS: Points = [
  [11.1, -19.7],
  [8.4, 19.4],
  [-9.4, 19.4],
];
const LOOP = rounded(
  symmetric([
    [6, 15.4],
    [13.6, 15.4],
    [18, 13],
    [21.4, 8],
    [22.6, 4.2],
  ]),
  1.6,
);
const LOOP_HOLE = rounded(
  symmetric([
    [2, 11.8],
    [8.6, 11.5],
    [12, 9.6],
    [15.4, 5.8],
    [16.4, 3.2],
  ]),
  1.2,
);
/** Steel plate from above: the hook of the front of the cleat, and its feet */
const SHEET: Field = (() => {
  const [inner, front, rear] = SCREWS;
  const feet = [
    ...SCREWS.map(
      ([ex, ez]): Field =>
        (x, z) =>
          4.5 - Math.hypot(x - ex, z - ez),
    ),
    bar(inner, [9.4, -13.8], 3.4, 2.6),
    // Tab against the housing
    bar([8.8, -13.8], [2.8, -11.6], 2.2, 1.5),
    bar(front, [10, 13.8], 3.4, 2.6),
    bar([8.4, 16.3], [-9.4, 16.3], 2.1),
    bar(rear, [-9.4, 16.3], 4.2, 2.1),
  ];
  return (x, z) => {
    const loop = Math.min(LOOP(x, z), -LOOP_HOLE(x, z));
    return feet.reduce((d, foot) => blend(d, foot(x, z), 1.6), loop);
  };
})();
const hook: Solid = (x, y, z) => {
  const rise =
    (1 - smoothstep(Math.abs(z), 5, 14.4)) * smoothstep(x, 5.4, 12.4);
  // Folded down in front of the cleat
  const edge = LOOP(x, z);
  const top = PLATE + rise * (6.7 - 1.9 * (1 - smoothstep(edge, 0, 2.6)));
  const bottom = top - 1.5 - 3.4 * rise * (1 - smoothstep(edge, 0.6, 3.4));
  const r = 0.55;
  // Steeper than a distance: never more than the real one
  return 0.4 * (corner(r - SHEET(x, z), y - top + r, bottom - y + r) - r);
};

/** Top of the binding, which holds the rear of the cleat */
const COVER = rounded(
  symmetric([
    [-33.9, 4.6],
    [-31.8, 5],
    [-28, 8.6],
    [-22.8, 16.1],
    [-15.2, 16.1],
  ]),
  0.7,
);
const COVER_TOP = heights([
  [-33.9, 7.6],
  [-32.4, 9],
  [-22.6, 13.6],
  [-16.6, 14.3],
  [-15.2, 13.3],
]);
/** Its sides, around the spring */
const CHEEK = rounded(
  [
    [-15.5, 13],
    [-16.2, 2.4],
    [-15.4, -2],
    [-17.2, -5],
    [-20.4, -5],
    [-22.4, -2.4],
    [-22.6, 3.4],
    [-25.4, 7.6],
    [-24.4, 11.8],
    [-22.2, 13],
  ],
  0.8,
);
const binding: Solid = (() => {
  const cover: Solid = (x, y, z) => {
    const top = COVER_TOP(x);
    const r = 0.5;
    return 0.8 * (corner(r - COVER(x, z), y - top + r, top - 1.7 - y + r) - r);
  };
  const cheeks: Solid = (x, y, z) => {
    const r = 0.4;
    return corner(r - CHEEK(x, y), Math.abs(Math.abs(z) - 15.1) - 0.8 + r) - r;
  };
  // Tongue folded down behind
  const back = bar([-32.8, 7.4], [-28.4, -2.8], 0.8);
  const tongue: Solid = (x, y, z) => {
    const r = 0.4;
    return corner(r - back(x, y), Math.abs(z) - 2.7 - 0.17 * (y + 2.8) + r) - r;
  };
  return melt(1, cover, cheeks, tongue);
})();

/** Tension of the spring, on the slope of the binding */
const TENSION = { x: -27.4, z: 0 };
const slope = (x: number, z: number) => v3(x, COVER_TOP(x) + 0.08, z);

/** Marks around the screw, from - to + */
const DIAL: Drawing = {
  name: "dial of the spd pedal",
  aspect: 2,
  draw(ctx, width, height) {
    ctx.strokeStyle = ctx.fillStyle = "#3b3331";
    ctx.lineWidth = height * 0.05;
    ctx.translate(width / 2, height * 0.95);
    for (let i = 0; i <= 12; i++) {
      const a = Math.PI * (0.15 + (0.7 * i) / 12);
      const [x, y] = [-Math.cos(a), -Math.sin(a)];
      ctx.beginPath();
      ctx.moveTo(0.62 * height * x, 0.62 * height * y);
      ctx.lineTo(0.88 * height * x, 0.88 * height * y);
      ctx.stroke();
    }
    ctx.font = `bold ${0.42 * height}px sans-serif`;
    ctx.textAlign = "center";
    ctx.fillText("−", -0.84 * height, -0.02 * height);
    ctx.fillText("+", 0.84 * height, -0.02 * height);
  },
};

const HEXAGON = polygon(
  Array.from({ length: 6 }, (_, i) => {
    const a = ((i + 0.5) * Math.PI) / 3;
    return [9.6 * Math.cos(a), 9.6 * Math.sin(a)];
  }),
);

/** What is on each face, but for the names */
function createFace(m: Materials): Part {
  const face = new Part();
  face.solid(sculpt(hook, [-16, 5, -26, 25, 17, 26], 0.4), m.bronzed);
  for (const [x, z] of SCREWS) {
    const head = v3(x, PLATE - 0.05, z);
    addSocketHead(face, head, v3(0, 1), [2.8, 0.25], [m.steel, m.pit]);
  }
  face.solid(sculpt(binding, [-36, -7, -18, -13, 17, 18], 0.45), m.bronzed);
  const lean = v3(-0.42, 1).normalize();
  const seat = slope(TENSION.x, TENSION.z);
  addSocketHead(face, seat, lean, [2.5, 0.3], [m.alloy, m.pit]);
  const nut = seat.clone().addScaledVector(lean, -7);
  // Ends inside of the nut
  const tip = nut.clone().addScaledVector(lean, 1);
  face.solid(rod(seat, tip, 1.5), m.steel);
  face.solid(
    sculpt(
      box([nut.x, nut.y + 1, 0], [2, 1.2, 5], 0.4),
      [nut.x - 3, nut.y - 1, -6, nut.x + 3, nut.y + 3, 6],
      0.5,
    ),
    m.alloy,
  );

  // The spring, and the pin from one arm to the other
  const pin = new THREE.Group();
  pin.position.set(PIN.x, PIN.y, 0);
  face.add(pin);
  const turning = new Part();
  pin.add(turning);
  turning.solid(disc(2.5, -17, 17, { chamfer: 0.2, segments: 24 }), m.steel);
  for (const side of [1, -1])
    for (let i = 0; i < 6; i++) {
      const coil = new THREE.TorusGeometry(3.4, 0.86, 10, 28);
      turning.solid(coil.translate(0, 0, side * (3.4 + 1.8 * i)), m.bronzed);
    }
  const end = v3(0, 0, -24.12);
  addSocketHead(turning, end, v3(0, 0, -1), [2.1, 0.2], [m.alloy, m.pit]);
  return face;
}

function createBody(m: Materials): Part {
  const pedal = new Part();
  pedal.solid(sculpt(body, [-24, -11, -37, 24, 11, 33], 0.6), m.anodized);
  // Nut which closes the housing, and the cap at the other end
  const nut = plate(HEXAGON, -40.4, -34.8, 0.5);
  pedal.solid(nut, m.alloy);
  pedal.solid(disc(5.6, 27, 30.2, { chamfer: 0.4 }), m.brushed);
  const face = createFace(m);
  const under = face.clone();
  under.rotation.z = Math.PI;
  pedal.add(face, under);
  return pedal;
}

/** Screwed in the crank arm, it turns with it */
function createAxle(m: Materials): Part {
  const axle = new Part();
  axle.solid(
    spun(
      [
        [0, -11.6],
        [6.4, -11.6],
        [7.1, -10.9],
        [7.1, 0],
        [0, 0],
      ],
      AXLE,
    ),
    m.steel,
  );
  addSocketHead(
    axle,
    v3(0, 0, -AXLE - 11.6),
    v3(0, 0, -1),
    [6.6, 0.4],
    [m.steel, m.rubber],
  );
  axle.solid(
    spun(
      [
        [0, -0.2],
        [8.5, -0.2],
        [8.8, 0.2],
        [8.7, 1.2],
        [7.7, 2],
        [6.8, 3.2],
        [6.1, 5],
        [5.7, 7.4],
        [5.2, 14.4],
        [0, 14.4],
      ],
      AXLE,
    ),
    m.bronzed,
  );
  return axle;
}

/** Clipless pedal with two faces, its axle is on the z axis */
export function createSpdPedal(m: Materials, side: 1 | -1): Pedal {
  const middle = held(
    keep("spd pedal", () => createBody(m)).clone(),
    side,
    AXLE,
  );
  const axle = new THREE.Group().add(
    held(keep("spd pedal axle", () => createAxle(m)).clone(), side, AXLE),
  );
  // Read from behind, on each face
  for (const turn of [0, Math.PI]) {
    const names = new THREE.Group();
    names.rotation.z = turn;
    names.add(
      decal(
        "BIKE3D",
        (along, up) => v3(up, Math.sqrt(TUBE ** 2 - up ** 2) + 0.1, along),
        { height: 3.6, color: "#e6e7e9", font: "italic 900 $px sans-serif" },
      ),
      artwork(DIAL, (along, up) => slope(TENSION.x + 2.6 + up, along), 5),
    );
    middle.add(names);
  }
  return { view: new THREE.Group().add(middle, axle), axle };
}
