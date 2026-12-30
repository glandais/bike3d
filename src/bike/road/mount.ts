import * as THREE from "three";
import type { Materials } from "../materials.ts";
import {
  type Solid,
  barrel,
  box,
  carve,
  corner,
  melt,
  placed,
  sculpt,
} from "../sculpt.ts";
import { Part, addSocketHead, rod, v3 } from "../shapes.ts";
import { column, rounded } from "../housings.ts";
import { BAR_RADIUS } from "../stem-bolts.ts";
import { createEdge } from "./edge.ts";
import type { GpsScreen } from "./gps-screen.ts";

/*
 * Out-front mounts, traced on photos: a hinged collar on a round bar, beside
 * the stem, or a plate bolted under a one-piece cockpit.
 * x: forwards from the middle of the bar, y: up, z: to the right.
 */

/** The screen leans towards the rider, and the rain runs off it, rad */
export const TILT = THREE.MathUtils.degToRad(15);

/** Middle of the quarter-turn, on top of its cup, where the computer sits */
export const SEAT = new THREE.Matrix4()
  .makeRotationZ(TILT)
  .setPosition(new THREE.Vector3(68, 13, 0));
/** The base of the computer goes down into the cup */
const CUP = { radius: 16.4, bottom: -4.6, top: 1.7 };

/** The collar: middle of its width, half of it, and its outside */
const COLLAR = { z: 32.5, half: 5.2, radius: 19.2 };
/** Between its two halves, at the front, under the arm */
const SPLIT = -2.6;
/** Its bolt goes up through the lower half */
const BOLT = { x: 23.4, y: -8.4 };
/** Its hinge, at the back */
const HINGE = { x: -17.9, y: -2.2 };

/** The adjustable joint of the plate, and its bolts */
const JOINT = { x: 27, y: -8.5 };
const PLATE_BOLTS = [-1, 11];
/** Bottom of the plate */
const UNDER = -14.6;

type Station = [x: number, y: number, z: number, high: number, wide: number];

/** Flat arm through some points, with its half height and its half width */
function arm(stations: Station[], round: number): Solid {
  const path = new THREE.CatmullRomCurve3(
    stations.map(([x, y, z]) => v3(x, y, z)),
    false,
    "centripetal",
  );
  const parts = 8;
  const last = stations.length - 1;
  const points = Array.from({ length: last * parts + 1 }, (_, i) => {
    const at = Math.min(Math.floor(i / parts), last - 1);
    const t = i / parts - at;
    const { x, y, z } = path.getPoint(i / parts / last);
    const [high, wide] = [3, 4].map((k) =>
      THREE.MathUtils.lerp(
        stations[at][k],
        stations[at + 1][k],
        t * t * (3 - 2 * t),
      ),
    );
    return { x, y, z, high, wide };
  });
  return (x, y, z) => {
    // Seen from above, the closest place of its middle line
    let [near, high, wide, level, slope] = [Infinity, 0, 0, 0, 0];
    for (let i = 1; i < points.length; i++) {
      const [a, b] = [points[i - 1], points[i]];
      const [dx, dz] = [b.x - a.x, b.z - a.z];
      const square = dx * dx + dz * dz;
      const raw = ((x - a.x) * dx + (z - a.z) * dz) / square;
      const t = Math.min(1, Math.max(0, raw));
      const d = Math.hypot(x - a.x - t * dx, z - a.z - t * dz);
      if (d >= near) continue;
      near = d;
      high = a.high + t * (b.high - a.high);
      wide = a.wide + t * (b.wide - a.wide);
      level = a.y + t * (b.y - a.y);
      slope = (b.y - a.y) / Math.sqrt(square);
    }
    const up = Math.abs(y - level) / Math.hypot(1, slope);
    return corner(near - wide + round, up - high + round) - round;
  };
}

const cup = placed(
  SEAT,
  barrel([0, CUP.bottom, 0], [0, CUP.top, 0], CUP.radius, 0.8),
);
/** Room of the round base of the computer, and the one of the insert, below */
const rooms = [
  // Clear of its back
  placed(SEAT, box([-1.5, 22, 0], [37.5, 20, 25], 0.5)),
  placed(SEAT, barrel([0, -0.2, 0], [0, 20, 0], 13.4, 0.2)),
  placed(SEAT, barrel([0, -20, 0], [0, -3.4, 0], 12.2, 0.3)),
];
/** A point from the middle of the cup, in the axes of the bar */
const inCup = (x: number, y: number): [number, number, number] =>
  [...v3(x, y).applyMatrix4(SEAT).toArray().slice(0, 2), 0] as [
    number,
    number,
    number,
  ];

const { z: side, half } = COLLAR;
const collar = barrel(
  [0, 0, side - half],
  [0, 0, side + half],
  COLLAR.radius,
  0.9,
);
const knuckle = barrel(
  [HINGE.x, HINGE.y, side - half],
  [HINGE.x, HINGE.y, side + half],
  3,
  0.6,
);
const bore = barrel([0, 0, 0], [0, 0, 80], BAR_RADIUS, 0.05);
/** Head of the bolt of the collar */
const counterbore = barrel(
  [BOLT.x, -30, side],
  [BOLT.x, BOLT.y + 1.6, side],
  3.5,
  0.2,
);

/** Upper half of the collar, the arm and the cup, in one piece */
const upper = carve(
  0.5,
  melt(
    3,
    carve(
      0.5,
      melt(3, collar, knuckle),
      // Down to the split
      box([0, SPLIT - 39.4, side], [60, 40, 40], 0.1),
    ),
    arm(
      [
        [12, 7, side, 4.6, half],
        [25, 2.6, side, 4.4, half],
        [37, 3.4, side - 1.5, 3.6, 5.6],
        [48, 5.8, side - 11, 3.1, 6.4],
        [57, 8.1, 9, 2.7, 7.4],
        [...inCup(0, -1.9), 2.5, 9],
      ],
      1.3,
    ),
    cup,
  ),
  bore,
  ...rooms,
);
const lower = carve(
  0.5,
  melt(
    3,
    collar,
    knuckle,
    box([BOLT.x - 2, SPLIT - 3.4, side], [6.4, 3.6, half], 1.2),
  ),
  bore,
  box([0, SPLIT + 39.4, side], [60, 40, 40], 0.1),
  counterbore,
);

/** Plate under the bar and the stem, up to the joint */
const foot = carve(
  0.4,
  melt(
    2.5,
    arm(
      [
        [-9, UNDER + 3.6, 0, 3.6, 6.6],
        [6, UNDER + 3.6, 0, 3.6, 7],
        [17, UNDER + 3.8, 0, 3.4, 6.6],
        [JOINT.x, JOINT.y, 0, 3.4, 4],
      ],
      1.1,
    ),
    barrel([JOINT.x, JOINT.y, -4], [JOINT.x, JOINT.y, 4], 5.4, 0.6),
  ),
  ...PLATE_BOLTS.map((x) => barrel([x, -40, 0], [x, UNDER + 1.8, 0], 3.7, 0.2)),
);
/** Fork around the joint, then the arm up to the cup */
const fork = carve(
  0.4,
  melt(
    3,
    barrel([JOINT.x, JOINT.y, -8], [JOINT.x, JOINT.y, 8], 5.4, 0.8),
    arm(
      [
        [JOINT.x, JOINT.y, 0, 4, 8],
        [38, -3.6, 0, 3.8, 7.6],
        [48, 2.6, 0, 3.3, 6.8],
        [57, 7.4, 0, 2.9, 8],
        [...inCup(0, -1.9), 2.5, 9],
      ],
      1.3,
    ),
    cup,
  ),
  box([JOINT.x - 3, JOINT.y, 0], [10, 12, 4.3], 0.2),
  ...rooms,
);

/** The whole mount of a round bar */
export const COLLAR_MOUNT: Solid = (x, y, z) =>
  Math.min(upper(x, y, z), lower(x, y, z));

/** Simple shapes around it, which the housings do not cross */
export function mountSolid(center: THREE.Vector3): Solid {
  const on = (x: number, y: number, z = side) => v3(x, y, z).add(center);
  const [inner, outer] = [side - half - 0.6, side + half + 0.6];
  const solids = [
    column(on(0, 0, inner), on(0, 0, outer), COLLAR.radius + 0.4),
    column(on(HINGE.x, HINGE.y, inner), on(HINGE.x, HINGE.y, outer), 3),
    // Around its bolt, then along the arm
    rounded([on(18, -4), on(BOLT.x - 1, -4)], 7.5),
    rounded([on(20, 3), on(37, 3.4), on(68, 12, 0)], 7),
  ];
  return (x, y, z) => Math.min(...solids.map((solid) => solid(x, y, z)));
}

/** The insert which holds the computer, seen from below with its two bolts */
function addInsert(part: Part, m: Materials): void {
  const local = (x: number, y: number, z = 0) => v3(x, y, z).applyMatrix4(SEAT);
  part.solid(rod(local(0, -3.9), local(0, -3.2), 12), m.molded);
  const down = v3(0, -1).transformDirection(SEAT);
  for (const z of [7, -7])
    addSocketHead(
      part,
      local(0, -3.8, z),
      down,
      [2.6, 0.7],
      [m.polished, m.black],
    );
  part.solid(rod(local(0, -4), local(0, -3.8), 2.4), m.pit);
}

/** Mount with a GPS computer; round: the bar has a round middle */
export function addComputer(
  part: Part,
  m: Materials,
  gps: GpsScreen,
  round = true,
): void {
  if (round) {
    part.solid(sculpt(upper, [-26, -6, -19, 87, 24, 41], 0.8), m.molded);
    part.solid(sculpt(lower, [-26, -22, 25, 33, 1, 41], 0.7), m.molded);
    const head: [number, number] = [2.9, 2.2];
    addSocketHead(part, v3(BOLT.x, BOLT.y + 1.7, side), v3(0, -1), head, [
      m.polished,
      m.black,
    ]);
    // Bolt through the split, and pin of the hinge
    part.solid(
      rod(v3(BOLT.x, SPLIT - 2, side), v3(BOLT.x, SPLIT + 2, side), 1.5),
      m.polished,
    );
    part.solid(
      rod(
        v3(HINGE.x, HINGE.y, side - half - 0.3),
        v3(HINGE.x, HINGE.y, side + half + 0.3),
        1.5,
      ),
      m.black,
    );
  } else {
    part.solid(sculpt(foot, [-19, -18, -10, 35, -1, 10], 0.7), m.molded);
    part.solid(sculpt(fork, [18, -17, -19, 87, 24, 19], 0.8), m.molded);
    for (const x of PLATE_BOLTS)
      addSocketHead(
        part,
        v3(x, UNDER + 1.9, 0),
        v3(0, -1),
        [3, 2],
        [m.polished, m.black],
      );
    for (const z of [1, -1])
      addSocketHead(
        part,
        v3(JOINT.x, JOINT.y, 7.9 * z),
        v3(0, 0, z),
        [2.9, 1.4],
        [m.polished, m.black],
      );
  }
  addInsert(part, m);
  const edge = createEdge(m, gps);
  edge.applyMatrix4(SEAT);
  part.add(edge);
}
