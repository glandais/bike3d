import type { Materials } from "../materials.ts";
import { decal } from "../decals.ts";
import { MotionBlur } from "../motion.ts";
import {
  FLANGE_EDGE,
  FLANGE_HALF,
  addRim,
  addSpokes,
  addTire,
  carbonRim,
  polar,
  type Flange,
  type SpokedHub,
} from "../road/wheel.ts";
import { Part, turned } from "../shapes.ts";

/*
 * Carbon wheels of the road bikes made for the track: no brake, a hub with a
 * fixed sprocket between track ends, a deeper and narrower rim, slick tires
 */

interface TrackHub extends SpokedHub {
  /** The end caps touch the drop-outs */
  halfWidth: number;
  /** Radius of the middle of the body */
  body: number;
}

/** 100 mm between the drop-outs */
const FRONT_HUB: TrackHub = {
  flanges: [
    { z: -34, radius: 17 },
    { z: 34, radius: 17 },
  ],
  spokes: 20,
  halfWidth: 49.9,
  body: 12.5,
};
/** 120 mm; its right flange is just next to the sprocket */
const REAR_HUB: TrackHub = {
  flanges: [
    { z: -35, radius: 25 },
    { z: 30, radius: 25 },
  ],
  spokes: 24,
  halfWidth: 58.9,
  body: 16,
};
/** Covers the cones and the locknuts of the axle */
const CAP = 10.4;

const RIM = carbonRim(50, 0.85);

function addHub(part: Part, m: Materials, hub: TrackHub, fixed: boolean) {
  const { halfWidth: w, body } = hub;
  const [left, right] = hub.flanges;
  const edge = ({ z, radius }: Flange): [number, number][] => [
    [radius - 3.4, z - FLANGE_HALF - 0.5],
    [radius, z - FLANGE_HALF],
    [radius + FLANGE_EDGE - 0.5, z - FLANGE_HALF],
    [radius + FLANGE_EDGE, z - FLANGE_HALF + 0.5],
    [radius + FLANGE_EDGE, z + FLANGE_HALF - 0.5],
    [radius + FLANGE_EDGE - 0.5, z + FLANGE_HALF],
    [radius, z + FLANGE_HALF],
    [radius - 3.4, z + FLANGE_HALF + 0.5],
  ];
  /** Bearing, its seal, then the end cap; from the flange to the drop-out */
  const bearing = Math.min(body + 1.5, 15.5);
  const outside = (z: number, side: number): [number, number][] => [
    [bearing, z + side * 4.4],
    [bearing, z + side * 7.4],
    [bearing - 0.6, z + side * 8],
  ];
  // The thread of the sprocket is drawn with it
  const drive: [number, number][] = fixed ? [] : outside(right.z, 1);
  part.solid(
    turned(
      [
        [CAP - 1, left.z - 8],
        ...outside(left.z, -1).reverse(),
        ...edge(left),
        [body + 1.6, left.z + 6],
        [body, left.z + 13],
        [body, right.z - 13],
        [body + 1.6, right.z - 6],
        ...edge(right),
        ...drive,
        [CAP - 1, right.z + (fixed ? 3 : 8)],
      ],
      { segments: 40, crease: 0.5 },
    ),
    m.anodized,
  );
  const inner = right.z + (fixed ? 2.8 : 7.8);
  for (const [z0, z1] of [
    [-w, left.z - 7.8],
    [inner, w],
  ]) {
    part.solid(
      turned(
        [
          [4.6, z0],
          [CAP - 0.6, z0],
          [CAP, z0 + 0.6],
          [CAP, z1 - 0.6],
          [CAP - 0.6, z1],
          [4.6, z1],
        ],
        { segments: 32, crease: 0.5 },
      ),
      m.black,
    );
  }
  // Up to the end of the thread, inside of the lockring
  if (fixed) {
    const [z0, z1] = [right.z + 2, right.z + 16];
    part.solid(
      turned([
        [CAP - 0.5, z0],
        [12.8, z0],
        [12.8, z1 - 0.6],
        [12.2, z1],
        [CAP - 0.5, z1],
      ]),
      m.anodized,
    );
  }
  // Seals of the bearings
  for (const z of fixed ? [left.z - 8.1] : [left.z - 8.1, right.z + 8.1]) {
    const out = Math.sign(z);
    const profile: [number, number][] = [
      [CAP - 0.5, 0],
      [bearing - 1.4, 0],
      [bearing - 1.6, 0.5],
      [CAP - 0.5, 0.5],
    ];
    const seal = profile.map(([r, d]): [number, number] => [r, z + out * d]);
    part.solid(turned(out > 0 ? seal : seal.reverse()), m.rubber);
  }
  // Name of the hub, along its axis
  for (const around of [0, Math.PI]) {
    part.add(
      decal(
        "BIKE3D TRACK",
        (x, y) =>
          polar(body + 0.12, around - y / body, (left.z + right.z) / 2 + x),
        { height: 4.4, color: "#c4c7cb", font: "italic 800 $px sans-serif" },
      ),
    );
  }
}

export function createCarbonTrackWheel(
  m: Materials,
  position: "front" | "rear",
  tireWidth: number,
): Part {
  const rear = position === "rear";
  const hub = rear ? REAR_HUB : FRONT_HUB;
  const part = new Part();
  addTire(part, tireWidth, RIM, {
    casing: m.rubber,
    tread: m.tape,
    marks: [
      {
        text: `700×${Math.round(tireWidth)}C TRACK`,
        along: 0,
        height: 6,
        color: "#9a9da2",
      },
    ],
    angles: [0.2],
  });
  const valve = addRim(part, m, RIM);
  const { rods, sharp } = addSpokes(part, m, hub, RIM, valve);
  addHub(part, m, hub, rear);
  new MotionBlur(part, rods, sharp);
  return part;
}
