import * as THREE from "three";
import { type Drawing, artwork, decal } from "../decals.ts";
import type { Materials } from "../materials.ts";
import {
  type Solid,
  barrel,
  carve,
  corner,
  melt,
  pill,
  polygonField,
  sculpt,
} from "../sculpt.ts";
import {
  type Field,
  Part,
  addSocketHead,
  disc,
  keep,
  relief,
  roundOff,
  symmetric,
  turned,
  v3,
} from "../shapes.ts";
import { PEDAL_FACE } from "./crank-shapes.ts";

/*
 * Clipless pedal, after the Dura-Ace PD-R9100: traced on photos of its three
 * sides. x: forward, y: above the axle, z: from the middle of the shoe, towards
 * the outside of the bike
 */

const { lerp, smoothstep } = THREE.MathUtils;

type Points = [number, number][];

/** A pedal, on the z axis; its axle turns with the crank arm, not with the shoe */
export interface Pedal {
  view: THREE.Object3D;
  /** Inside of the view */
  axle: THREE.Object3D;
}

/** From the face of the crank arm to the middle of the shoe */
export const AXLE = 52;
/** Top of the steel plates */
const TOP = 10;

/** Outline with its corners rounded inside of it */
function rounded(points: Points, r: number): Field {
  const next = (i: number) => points[(i + 1) % points.length];
  const area = points.reduce((s, [ax, ay], i) => {
    const [bx, by] = next(i);
    return s + ax * by - bx * ay;
  }, 0);
  // Each side moved inwards: its normal, and its distance from the origin
  const sides = points.map(([ax, ay], i) => {
    const [bx, by] = next(i);
    const length = Math.sign(area) * Math.hypot(bx - ax, by - ay);
    const [nx, ny] = [(ay - by) / length, (bx - ax) / length];
    return { nx, ny, d: nx * ax + ny * ay + r };
  });
  return polygonField(
    sides.map((b, i): [number, number] => {
      const a = sides.at(i - 1)!;
      const det = a.nx * b.ny - a.ny * b.nx;
      return [(a.d * b.ny - b.d * a.ny) / det, (a.nx * b.d - b.nx * a.d) / det];
    }),
    r,
  );
}

/** Height along x, through points given from the rear to the front */
function heights(points: Points): (x: number) => number {
  return (x) => {
    if (x <= points[0][0]) return points[0][1];
    for (let i = 1; i < points.length; i++) {
      const [bx, by] = points[i];
      if (x > bx) continue;
      const [ax, ay] = points[i - 1];
      return lerp(ay, by, (x - ax) / (bx - ax));
    }
    return points[points.length - 1][1];
  };
}

const OUTLINE = rounded(
  symmetric([
    [-39, 27.4],
    [-15, 28.4],
    [-12.4, 33.4],
    [0, 34],
    [12, 32.4],
    [28, 25.6],
    [46, 15.8],
    [48, 13],
  ]),
  1.2,
);
const WINDOW = rounded(
  symmetric([
    [8, 19],
    [26, 17.2],
    [36, 13.2],
    [39.8, 8.4],
  ]),
  3,
);
/** Behind the axle, for the cleat and for the binding */
const REAR = rounded(
  symmetric([
    [-48, 20.2],
    [-20, 20.2],
    [-19, 13.4],
    [-9.4, 9],
  ]),
  0.8,
);
/** Holes of the arms, in front of the steel plates */
const SLOT = rounded(
  [
    [28.6, 19.4],
    [25, 23],
    [15.6, 27.2],
    [13.8, 26.6],
    [14.6, 22.6],
    [18, 20.8],
  ],
  0.8,
);
const SIDE_PLATE = rounded(
  [
    [12.4, 22.4],
    [11.2, 28.6],
    [7.4, 30.8],
    [0, 32],
    [-9, 31.6],
    [-9.8, 28.6],
    [-5.4, 26],
    [-0.6, 23.4],
    [2.4, 18.8],
    [4.8, 17.4],
    [8, 19.6],
  ],
  0.7,
);
const MIDDLE_PLATE = rounded(
  symmetric([
    [-8, 7.4],
    [4, 8.4],
  ]),
  0.8,
);
const plates: Field = (x, z) =>
  Math.max(SIDE_PLATE(x, Math.abs(z)), MIDDLE_PLATE(x, z));

const BOTTOM = heights([
  [-39, -5.6],
  [-20, -4.4],
  [-5, -3.2],
  [10, -3.4],
  [22, -2],
  [38, 1.6],
  [48, 4.8],
]);
const DECK = heights([
  [-14.6, 6.5],
  [-11.4, 9.5],
  [12, 9.5],
  [26, 8.8],
  [40, 9.6],
  [44, 9.2],
  [48, 6.6],
]);

/** Molded carbon: the deck, its arms and the tube of the axle */
const body: Solid = (() => {
  const plan: Solid = (x, y, z) => {
    const side = Math.abs(z);
    const inside = Math.min(OUTLINE(x, z), -SLOT(x, side));
    // Leans inwards under the crease of the sides
    const out = Math.max(
      0.3 * Math.max(4.2 - y, 0) - OUTLINE(x, z),
      -inside,
      WINDOW(x, z),
      REAR(x, z),
    );
    const away = smoothstep(-plates(x, z), 1, 5);
    const back = 1 - smoothstep(x, 9, 15);
    // Lower between the plates; the edge of the arms is a wide facet
    const top =
      DECK(x) -
      2.8 * away * back * smoothstep(x, -13, -9) -
      1.5 * (1 - smoothstep(OUTLINE(x, z), 0, 3.2)) * (1 - back);
    const r = 0.7;
    return corner(out + r, y - top + r, BOTTOM(x) - y + r) - r;
  };
  const tube = barrel([-0.6, 0, -34.2], [-0.6, 0, 21], 8.3, 3);
  return melt(2.4, plan, tube);
})();

/** Side of the binding: its hook, its ridge and its round bottom */
const BINDING = rounded(
  [
    [-20.8, 14.2],
    [-21.8, 17.6],
    [-32, 22],
    [-41, 18.6],
    [-44.2, 15],
    [-42.6, 5],
    [-39.4, -3.4],
    [-36, -5.8],
    [-25, -5.8],
    [-21.4, -2.6],
    [-20.6, 2],
    [-23, 6.4],
    [-29.4, 9.6],
    [-28.6, 15],
  ],
  0.5,
);
const binding: Solid = (x, y, z) => {
  const side = Math.abs(z);
  // Between the arms, and wider above them
  const width = y > 7.4 ? 22.4 - 0.12 * (y - 7.4) : 19.6;
  // Round behind, between two wings
  const rear =
    -44 + 0.008 * side * side + 3.4 * smoothstep(side + 0.5 * y, 15, 20);
  const r = 0.6;
  return corner(-BINDING(x, y) + r, side - width + r, rear - x + r) - r;
};

/** Where a line gets in a solid, from a point which is out of it */
function skin(solid: Solid, from: THREE.Vector3, dir: THREE.Vector3) {
  const p = from.clone();
  const out = () => solid(p.x, p.y, p.z) > 0;
  for (let i = 0; i < 60 && out(); i++) p.addScaledVector(dir, 0.5);
  for (let step = 0.25; step > 0.005; step /= 2)
    p.addScaledVector(dir, out() ? step : -step);
  return p;
}
const DOWN = v3(0, -1, 0);
const FORWARD = v3(1, 0, 0);
/** Points of the binding, seen from above and from behind */
const slope = (x: number, z: number) => skin(binding, v3(x, 26, z), DOWN);
const back = (y: number, z: number) => skin(binding, v3(-48, y, z), FORWARD);

/** x of the screw of the tension, on the slope of the binding */
const SCREW = -36.4;

/** Two arrows around the screw */
const EYE: Drawing = {
  name: "tension of the pedal",
  aspect: 2.3,
  draw(ctx, width, height) {
    ctx.fillStyle = "#c9ccd0";
    ctx.translate(width / 2, height / 2);
    for (const turn of [0, Math.PI]) {
      ctx.save();
      ctx.rotate(turn);
      ctx.beginPath();
      ctx.moveTo(-width * 0.5, -height * 0.12);
      ctx.quadraticCurveTo(
        -width * 0.26,
        -height * 0.52,
        width * 0.02,
        -height * 0.48,
      );
      ctx.quadraticCurveTo(
        width * 0.2,
        -height * 0.45,
        width * 0.3,
        -height * 0.12,
      );
      ctx.quadraticCurveTo(width * 0.12, -height * 0.36, 0, -height * 0.36);
      ctx.arc(0, 0, height * 0.36, -Math.PI / 2, -Math.PI, true);
      ctx.quadraticCurveTo(
        -width * 0.24,
        -height * 0.2,
        -width * 0.5,
        -height * 0.12,
      );
      ctx.fill();
      ctx.restore();
    }
  },
};
/** Window which shows how hard the binding is */
const GAUGE: Drawing = {
  name: "gauge of the pedal",
  aspect: 1.15,
  draw(ctx, width, height) {
    ctx.fillStyle = "#d5d7da";
    ctx.beginPath();
    ctx.moveTo(width * 0.12, height * 0.04);
    ctx.lineTo(width * 0.88, height * 0.04);
    ctx.lineTo(width * 0.98, height * 0.5);
    ctx.lineTo(width * 0.74, height * 0.97);
    ctx.lineTo(width * 0.26, height * 0.97);
    ctx.lineTo(width * 0.02, height * 0.5);
    ctx.fill();
    ctx.fillStyle = "#0b0b0c";
    ctx.fillRect(width * 0.33, height * 0.22, width * 0.34, height * 0.5);
    ctx.fillStyle = "#b3261c";
    ctx.fillRect(width * 0.37, height * 0.48, width * 0.26, height * 0.1);
  },
};

/** A turned piece of the axle; along: from the face of the crank arm */
const spun = (profile: Points): THREE.BufferGeometry =>
  turned(
    profile.map(([r, along]) => [r, along - AXLE]),
    { segments: 48 },
  );

/** What follows the shoe, but for the names, drawn on the drive side */
function createBody(m: Materials): Part {
  const pedal = new Part();
  // Drawn from above, x: forward, y: across
  const flat = (geometry: THREE.BufferGeometry, material: THREE.Material) =>
    pedal.solid(geometry.rotateX(-Math.PI / 2), material);

  pedal.solid(sculpt(body, [-41, -10, -36, 50, 12, 36], 0.6), m.molded);
  const steel = (shape: Field, box: [number, number, number, number]) =>
    flat(
      relief(shape, box, {
        top: (x, y) => TOP - roundOff(shape(x, y), 0.4),
        bottom: () => TOP - 3,
        edges: [0.4],
      }),
      m.pedalPlate,
    );
  steel(MIDDLE_PLATE, [-10, -10, 6, 10]);
  steel(SIDE_PLATE, [-12, 15, 15, 34]);
  steel((x, y) => SIDE_PLATE(x, -y), [-12, -34, 15, -15]);

  const seat = slope(SCREW, 0);
  const lean = v3(-0.36, 1, 0).normalize();
  const well: Solid = pill(
    seat.clone().addScaledVector(lean, -1.6).toArray(),
    seat.clone().addScaledVector(lean, 4).toArray(),
    2.9,
  );
  pedal.solid(
    sculpt(carve(0.4, binding, well), [-46, -8, -24, -19, 24, 24], 0.7),
    m.black,
  );
  addSocketHead(
    pedal,
    seat.clone().addScaledVector(lean, -3.4),
    lean,
    [2.5, 2.2],
    [m.steel, m.rubber],
  );
  // Spring, on its pin between the arms
  pedal.solid(
    disc(5.6, -20, 20, { chamfer: 0.6 }).translate(-25, 0.6, 0),
    m.rubber,
  );
  pedal.solid(
    disc(2.3, -28.2, 28.2, { chamfer: 0.5, segments: 24 }).translate(
      -28,
      0.4,
      0,
    ),
    m.black,
  );

  // Housing of the bearings
  pedal.solid(
    spun([
      [0, 6.8],
      [9.8, 6.8],
      [10.3, 7.3],
      [10.3, 13.4],
      [7.9, 17.6],
      [7.9, 20],
      [0, 20],
    ]),
    m.anodized,
  );
  return pedal;
}

/** Screwed in the crank arm, it turns with it */
function createAxle(m: Materials): Part {
  const axle = new Part();
  // Thread, with the socket of an Allen key
  axle.solid(
    spun([
      [0, -11.6],
      [6.4, -11.6],
      [7.1, -10.9],
      [7.1, 0],
      [0, 0],
    ]),
    m.steel,
  );
  addSocketHead(
    axle,
    v3(0, 0, -AXLE - 11.6),
    v3(0, 0, -1),
    [6.6, 0.4],
    [m.steel, m.rubber],
  );
  // Washer, and the collar for the spanner
  axle.solid(
    spun([
      [0, -0.2],
      [9.4, -0.2],
      [9.4, 1.4],
      [7.4, 1.5],
      [7.4, 2.4],
      [9.7, 2.5],
      [9.7, 3.4],
      [0, 3.4],
    ]),
    m.polished,
  );
  const collar = new THREE.Shape(
    Array.from({ length: 96 }, (_, i) => {
      const a = (i * Math.PI) / 48;
      const cut = 9.9 / Math.max(Math.abs(Math.cos(a)), 0.01);
      return new THREE.Vector2(Math.cos(a), Math.sin(a)).multiplyScalar(
        Math.min(10.5, cut),
      );
    }),
  );
  const ring = new THREE.ExtrudeGeometry(collar, {
    depth: 2.6,
    bevelSize: 0.3,
    bevelThickness: 0.3,
    bevelOffset: -0.3,
    bevelSegments: 2,
  });
  axle.solid(ring.translate(0, 0, 3.7 - AXLE), m.brushed);
  return axle;
}

/** Clipless pedal, its axle is on the z axis */
export function createRoadPedal(m: Materials, side: 1 | -1): Pedal {
  // The bike moves the pedal itself, for the crank arms of other widths
  const held = (part: THREE.Object3D) => {
    const middle = new THREE.Group();
    middle.position.z = side * (PEDAL_FACE + AXLE);
    middle.add(part);
    part.scale.z = side;
    return middle;
  };
  const middle = held(keep("road pedal", () => createBody(m)).clone());
  const axle = new THREE.Group().add(
    held(keep("road pedal axle", () => createAxle(m)).clone()),
  );

  // Names of the binding, read from behind, and under it
  const lift = v3(0, 0.12, 0);
  const grey = "#c9ccd0";
  middle.add(
    decal("BIKE3D", (along, up) => slope(-27 + up, along).add(lift), {
      height: 4,
      color: grey,
      font: "italic 800 $px sans-serif",
    }),
    decal("BIKE3D", (along, up) => v3(-30.5 - up, -5.95, along), {
      height: 2.6,
      color: grey,
    }),
    artwork(EYE, (along, up) => slope(SCREW + up, along).add(lift), 6.6),
    artwork(GAUGE, (along, up) => back(7 + up, along).add(v3(-0.12)), 7.6),
  );
  return { view: new THREE.Group().add(middle, axle), axle };
}
