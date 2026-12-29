import * as THREE from "three";
import { RIM_RADIUS } from "../../geometry.ts";
import { arcDecal, artwork, decal, type Drawing } from "../decals.ts";
import type { Materials } from "../materials.ts";
import type { BrakeRim } from "../metal/calipers.ts";
import { MotionBlur, type Rod } from "../motion.ts";
import {
  Part,
  bar,
  blend,
  capsule,
  disc,
  instanced,
  plate,
  relief,
  rodMatrix,
  roundOff,
  turned,
  v3,
} from "../shapes.ts";
import { FRONT_ROTOR_Z, REAR_ROTOR_Z, ROTOR_RADIUS } from "./rotors.ts";
import { createTreadMaterial } from "./tread.ts";

/** Spokes of the same side crossed by each spoke */
const CROSSINGS = 2;
const RIM_OUTER = 317;

export interface Flange {
  z: number;
  /** Of the circle of the holes */
  radius: number;
}

/** Where the spokes start */
export interface SpokedHub {
  /** Non drive side, drive side */
  flanges: [Flange, Flange];
  /** Of both sides, a multiple of 4 */
  spokes: number;
}

interface HubSpec extends SpokedHub {
  /** None: the brakes are on the rims */
  rotorZ?: number;
  /** Radii of the body between the flanges, from the non drive side */
  body: [number, number, number, number, number];
  halfWidth: number;
  /** Radius of the end caps */
  end: number;
}

const FRONT_HUB: HubSpec = {
  spokes: 24,
  flanges: [
    { z: -21, radius: 22 },
    { z: 31, radius: 22 },
  ],
  rotorZ: FRONT_ROTOR_Z,
  body: [17.5, 15.5, 15, 16.5, 19],
  halfWidth: 50,
  end: 9.5,
};
/** The biggest cog is just next to the right flange */
const REAR_HUB: HubSpec = {
  spokes: 24,
  flanges: [
    { z: -35, radius: 24 },
    { z: 14, radius: 28 },
  ],
  rotorZ: REAR_ROTOR_Z,
  body: [17.5, 15.5, 15, 16.5, 19],
  halfWidth: 71,
  end: 9.5,
};
/** Without a rotor, the flanges are smaller and further apart */
const FRONT_RIM_HUB: HubSpec = {
  spokes: 24,
  flanges: [
    { z: -35, radius: 17 },
    { z: 35, radius: 17 },
  ],
  body: [13, 12.2, 12, 12.2, 13],
  halfWidth: 50,
  end: 9.5,
};
const REAR_RIM_HUB: HubSpec = {
  spokes: 24,
  flanges: [
    { z: -42, radius: 20 },
    { z: 14, radius: 28 },
  ],
  body: [15.5, 14.5, 14, 16, 19],
  halfWidth: 71,
  end: 9.5,
};
export const FLANGE_HALF = 1.6;
/** From the circle of the holes to the edge of the flange */
export const FLANGE_EDGE = 3.4;
/** Of the round ends of the spokes */
const SPOKE_RADIUS = 1;

export const polar = (r: number, a: number, z: number) =>
  v3(r * Math.cos(a), r * Math.sin(a), z);

const treads = new WeakMap<Materials, THREE.Material>();
function treadMaterial(m: Materials): THREE.Material {
  let tread = treads.get(m);
  if (!tread) {
    tread = createTreadMaterial();
    treads.set(m, tread);
  }
  return tread;
}

/** Printed on both sidewalls */
interface TireMark {
  text: string;
  /** Of its middle, from the middle of the markings, in mm */
  along: number;
  /** Of the letters, for a tire of 30 mm */
  height: number;
  color: string;
  font?: string;
}

export interface TireLook {
  casing: THREE.Material;
  tread: THREE.Material;
  marks: TireMark[];
  /** Where the markings are around the wheel */
  angles: number[];
  /** Grey bars on both sides of the markings */
  bars?: boolean;
}

const BAR: Drawing = {
  name: "tire bar",
  aspect: 8,
  draw: (ctx, width, height) => {
    ctx.fillStyle = "#6f7276";
    ctx.fillRect(0, 0, width, height);
  },
};

/**
 * Half of the casing, [radius, half width], from under the tread to its bead.
 * The sidewall is round, then goes straight to the edge of the rim when the
 * tire is narrower, or lies on it when the tire is wider: never a gap.
 */
function casingProfile(width: number, { seat }: Rim): [number, number][] {
  const r = width / 2 - 0.7;
  const center = RIM_RADIUS + width / 2;
  const top = seat.top + 0.1;
  const down = top - center;
  const away = Math.hypot(down, seat.edge);
  // Where the line to the edge of the rim leaves the round part
  const end =
    away > r
      ? Math.atan2(seat.edge, down) - Math.acos(r / away)
      : Math.acos(down / r);
  const steps = 6;
  const round = Array.from({ length: steps + 1 }, (_, i): [number, number] => {
    const a = 1 + ((end - 1) * i) / steps;
    return [center + r * Math.cos(a), r * Math.sin(a)];
  });
  const inside = seat.inside - 0.1;
  return [
    ...round,
    [top, seat.edge],
    [top, inside],
    [RIM_RADIUS + 0.1, inside],
  ];
}

export function addTire(part: Part, width: number, rim: Rim, look: TireLook) {
  const r = width / 2;
  const center = RIM_RADIUS + r;
  // Tan sidewalls, and a slightly thicker black tread on the outside
  const wall = casingProfile(width, rim);
  const casing = [
    ...wall,
    ...wall.map(([radius, z]): [number, number] => [radius, -z]).reverse(),
  ];
  part.solid(turned(casing, { segments: 240, crease: 1 }), look.casing);

  const half = 1.22;
  const tread: THREE.Vector2[] = [];
  for (let i = 0; i <= 14; i++) {
    const a = -half + (2 * half * i) / 14;
    // Its edges melt into the casing
    const edge = 0.75 * Math.max(0, (Math.abs(a) - half + 0.12) / 0.12);
    tread.push(
      new THREE.Vector2(
        center + (r - edge) * Math.cos(a),
        (r - edge) * Math.sin(a),
      ),
    );
  }
  const band = new THREE.LatheGeometry(tread, 240);
  band.rotateX(Math.PI / 2);
  part.solid(band, look.tread);

  // Markings of the sidewalls
  const [leaves, z0] = wall[wall.length - 4];
  const [top, z1] = wall[wall.length - 3];
  const depth = (radius: number) =>
    radius < leaves && leaves > top
      ? z1 + ((z0 - z1) * (radius - top)) / (leaves - top)
      : Math.sqrt(Math.max(0, (r - 0.7) ** 2 - (radius - center) ** 2));
  if (width < 23) return;
  const middle = center - r * 0.14;
  const scale = Math.min(1, width / 30);
  for (const side of [1, -1] as const) {
    for (const angle of look.angles) {
      for (const start of look.bars ? [-112, 98] : []) {
        const surface = (along: number, above: number) => {
          const radius = middle + above;
          const a = angle - (side * (start * scale + along)) / middle;
          return polar(radius, a, side * (depth(radius) + 0.15));
        };
        part.add(artwork(BAR, surface, 3.4 * scale));
      }
      for (const { text, along, height, color, font } of look.marks) {
        const place = angle - (side * along * scale) / middle;
        part.add(
          arcDecal(text, place, middle, side, depth, {
            height: height * scale,
            color,
            font,
          }),
        );
      }
    }
  }
}

/** Half width between the bead seats, before the rim is made narrower */
const SEAT_HALF = 12.4;
/** Half width of a rim of 44 mm, from its inner to its outer radius */
const RIM_PROFILE: [number, number][] = [
  [273, 0],
  [273.6, 2.6],
  [275.2, 5],
  [278, 7.4],
  [283, 10.2],
  [289, 12.6],
  [296, 14.2],
  [303, 14.8],
  [RIM_OUTER - 1.6, 14.2],
  [RIM_OUTER, 12.9],
];

export interface Rim {
  /** Where the spokes end */
  inner: number;
  /** Half width, from the inner to the outer radius */
  profile: [number, number][];
  /** Of the bead seats and of the well between them */
  inside: [number, number][];
  /** Holds the tire: its top, and half widths on this edge and below it */
  seat: { top: number; edge: number; inside: number };
}

/** Carbon rim; narrow: 1 for a rim of 25 mm inside, for the road */
export function carbonRim(depth: number, narrow = 1): Rim {
  const scaled = (points: [number, number][], stretch: number) =>
    points.map(([r, z]): [number, number] => [
      RIM_OUTER - (RIM_OUTER - r) * stretch,
      z * narrow,
    ]);
  return {
    inner: RIM_OUTER - depth,
    profile: scaled(RIM_PROFILE, depth / 44),
    // Hookless bead seats, and the well in the middle
    inside: scaled(
      [
        [RIM_OUTER - 0.4, SEAT_HALF],
        [RIM_RADIUS, SEAT_HALF],
        [RIM_RADIUS - 1, 7],
        [RIM_RADIUS - 4, 5],
      ],
      1,
    ),
    seat: {
      top: RIM_OUTER,
      edge: (SEAT_HALF + 0.25) * narrow,
      inside: SEAT_HALF * narrow,
    },
  };
}

const ROAD_RIM = carbonRim(44);

/** Half width of a rim at a radius */
const halfOf =
  ({ profile }: Rim) =>
  (radius: number): number => {
    const i = profile.findIndex(([r]) => r >= radius);
    if (i <= 0) return 0;
    const [r0, z0] = profile[i - 1];
    const [r1, z1] = profile[i];
    return z0 + ((z1 - z0) * (radius - r0)) / (r1 - r0);
  };

export const ROAD_BRAKE_RIM: BrakeRim = {
  top: RIM_OUTER,
  half: halfOf(ROAD_RIM),
};

/** Returns its valve */
export function addRim(part: Part, m: Materials, rim: Rim): THREE.Mesh {
  const rimDepth = halfOf(rim);
  const half = [...rim.profile, ...rim.inside];
  const profile: [number, number][] = [
    ...half,
    ...half
      .slice(1)
      .reverse()
      .map(([r, z]): [number, number] => [r, -z]),
  ];
  part.solid(turned(profile, { segments: 100, crease: 0.8 }), m.carbon);

  for (const side of [1, -1] as const) {
    for (const angle of [0, Math.PI]) {
      part.add(
        arcDecal("BIKE3D", angle, rim.inner + 24, side, rimDepth, {
          height: 19,
          color: "#6d7075",
          font: "italic 800 $px sans-serif",
        }),
      );
    }
  }

  // Valve: seal, as the rim is round under the nut, nut, stem, and its core
  const valve = part.solid(
    turned(
      [
        [0, -3],
        [4, -3],
        [4, 0],
        [4.6, 0],
        [4.6, 3],
        [3, 3.6],
        [3, 24],
        [2, 25],
        [2, 28],
        [2.6, 28.4],
        [2.6, 32],
        [1.4, 33],
        [0, 33],
      ],
      { segments: 16 },
    ),
    m.black,
  );
  valve.position.y = rim.inner + 0.6;
  valve.rotation.x = Math.PI / 2;
  return valve;
}

/** With the valve, they are blurred when the wheel turns */
export function addSpokes(
  part: Part,
  m: Materials,
  { flanges, spokes }: SpokedHub,
  rim: Rim,
  valve: THREE.Mesh,
) {
  const rods: Rod[] = [
    {
      from: v3(0, rim.inner - 32),
      to: v3(0, rim.inner),
      width: 5.5,
      color: m.black.color,
    },
  ];
  const ends: THREE.Matrix4[] = [];
  const blades: THREE.Matrix4[] = [];
  const nipples: THREE.Matrix4[] = [];
  const heads: THREE.Matrix4[] = [];
  // On each flange, the holes are as far apart as the crossed spokes
  const turn = (CROSSINGS * 2 * Math.PI) / (spokes / 2);
  for (let i = 0; i < spokes; i++) {
    // Shifted by half a spoke to leave room for the valve
    const rimAngle = Math.PI / 2 + ((i + 0.5) * 2 * Math.PI) / spokes;
    const drive = i % 2;
    const leading = Math.floor(i / 2) % 2 ? 1 : -1;
    const { z, radius } = flanges[drive];
    const hole = rimAngle + leading * turn;
    // J-bend: one spoke out of two goes out of the flange, its head is inside
    const out = (drive ? 1 : -1) * leading;
    const lying = z + out * (FLANGE_HALF + SPOKE_RADIUS + 0.05);
    const elbow = polar(radius, hole, lying);
    const nipple = polar(rim.inner + 1, rimAngle, drive ? 1.2 : -1.2);
    // Lies on the flange up to its edge: straight, it would go through it
    const heading = nipple.clone().sub(elbow).setZ(0).normalize();
    const along = elbow.dot(heading);
    const reach = radius + FLANGE_EDGE + SPOKE_RADIUS;
    const edge = elbow
      .clone()
      .addScaledVector(
        heading,
        Math.sqrt(reach ** 2 - radius ** 2 + along ** 2) - along,
      );
    const at = (k: number) => edge.clone().lerp(nipple, k);
    ends.push(
      rodMatrix(elbow, edge, SPOKE_RADIUS),
      rodMatrix(edge, at(0.1), SPOKE_RADIUS),
      rodMatrix(at(0.9), nipple, SPOKE_RADIUS),
    );
    // Flat blade, seen by its edge from the front
    blades.push(rodMatrix(at(0.08), at(0.92), 1.25, 0.6));
    nipples.push(rodMatrix(at(0.945), nipple, 1.9));
    rods.push(
      { from: elbow, to: at(0.945), width: 2.3, color: m.spoke.color },
      { from: at(0.945), to: nipple, width: 3.8, color: m.alloy.color },
    );
    heads.push(
      rodMatrix(
        polar(radius, hole, z - out * (FLANGE_HALF + 1)),
        polar(radius, hole, z + out * (FLANGE_HALF + 1.5)),
        1.15,
      ),
      rodMatrix(
        polar(radius, hole, z - out * (FLANGE_HALF + 1.1)),
        polar(radius, hole, z - out * FLANGE_HALF),
        2,
      ),
    );
  }
  const cylinder = () => new THREE.CylinderGeometry(1, 1, 1, 7);
  const bars = instanced(cylinder(), m.spoke, [...ends, ...blades]);
  const threads = instanced(cylinder(), m.alloy, nipples);
  part.add(bars, instanced(cylinder(), m.spoke, heads), threads);
  return { rods, sharp: [bars, threads, valve] };
}

function addHub(part: Part, m: Materials, hub: HubSpec) {
  const [left, right] = hub.flanges;
  /** Between the flanges: thinner in the middle */
  const body: [number, number][] = [
    [hub.body[0], left.z + 7],
    [hub.body[1], left.z + 14],
    [hub.body[2], (left.z + right.z) / 2],
    [hub.body[3], right.z - 14],
    [hub.body[4], right.z - 7],
  ];
  const bodyRadius = (z: number) => {
    const i = Math.max(
      1,
      body.findIndex(([, end]) => end >= z),
    );
    const [[r0, z0], [r1, z1]] = [body[i - 1], body[i]];
    return r0 + ((r1 - r0) * (z - z0)) / (z1 - z0);
  };
  // Name of the hub, along its axis
  for (const turned of [0, Math.PI]) {
    part.add(
      decal(
        "BIKE3D",
        (x, y) => {
          const z = (left.z + right.z) / 2 + x;
          return polar(bodyRadius(z) + 0.12, turned - y / hub.body[2], z);
        },
        { height: 4.6, color: "#c4c7cb", font: "italic 800 $px sans-serif" },
      ),
    );
  }
  const { halfWidth: w, rotorZ, end } = hub;
  const flange = ({ z, radius }: Flange): [number, number][] => [
    [radius + 3, z - FLANGE_HALF + 0.4],
    [radius + FLANGE_EDGE, z],
    [radius + 3, z + FLANGE_HALF - 0.4],
  ];
  /** Beside the left flange: splines of the rotor, or a small collar */
  const collar: [number, number][] =
    rotorZ === undefined
      ? [
          [end, left.z - 8],
          [end + 1.5, left.z - 6],
          [14, left.z - 5],
          [15, left.z - FLANGE_HALF - 0.6],
        ]
      : [
          [end, rotorZ - 7],
          [17, rotorZ - 6],
          [17, rotorZ + 3],
          [19, rotorZ + 5],
          [19, left.z - 5],
          [left.radius - 4, left.z - FLANGE_HALF - 0.6],
        ];
  part.solid(
    turned(
      [
        [6.2, -w],
        [end - 0.6, -w],
        [end, 0.6 - w],
        ...collar,
        [left.radius, left.z - FLANGE_HALF],
        ...flange(left),
        [left.radius, left.z + FLANGE_HALF],
        [left.radius - 4, left.z + FLANGE_HALF + 0.8],
        ...body,
        [right.radius - 4, right.z - FLANGE_HALF - 0.8],
        [right.radius, right.z - FLANGE_HALF],
        ...flange(right),
        [right.radius, right.z + FLANGE_HALF],
        [15, right.z + FLANGE_HALF + 0.6],
        [14, right.z + 5],
        [end + 1.5, right.z + 6],
        [end, right.z + 8],
        [end, w - 0.6],
        [end - 0.6, w],
        [6.2, w],
      ],
      { segments: 32, crease: 0.5 },
    ),
    m.black,
  );
}

/** Steel braking ring, fixed by rivets on an aluminium spider */
function addRotor(part: Part, m: Materials, z: number) {
  const arms = 4;
  const rivets = 51;
  const inner = 59.5;
  const step = (2 * Math.PI) / arms;
  const deg = Math.PI / 180;
  const point = (r: number, a: number) =>
    new THREE.Vector2(r * Math.cos(a), r * Math.sin(a));
  const around = (count: number, radius: (a: number) => number) =>
    Array.from({ length: count }, (_, i) => {
      const a = (i * 2 * Math.PI) / count;
      return point(radius(a), a);
    });

  // Shallow teeth outside, and tabs around the rivets inside
  const teeth = 12;
  const ring = new THREE.Shape(
    around(teeth * 20, (a) => {
      const u = ((a * teeth) / (2 * Math.PI)) % 1;
      return (
        ROTOR_RADIUS -
        1.5 * THREE.MathUtils.smoothstep(u, 0.86, 1) * u -
        1.5 * (1 - THREE.MathUtils.smoothstep(u, 0, 0.06))
      );
    }),
  );
  const tab = 6.2;
  ring.holes.push(
    new THREE.Path(
      around(480, (a) => {
        const d = Math.abs(a - Math.round(a / step) * step);
        const edge = Math.asin(tab / rivets);
        if (d < edge) {
          return (
            rivets * Math.cos(d) -
            Math.sqrt(tab ** 2 - (rivets * Math.sin(d)) ** 2)
          );
        }
        const k = Math.min((d - edge) / (9 * deg), 1);
        return rivets + (inner - rivets) * Math.sqrt(1 - (1 - k) ** 2);
      }).reverse(),
    ),
  );
  // Slanted slots, some of them longer: [middle, half length, half width]
  const slots: [number, number, number][] = [
    [68.6, 6.8, 1.5],
    [70.6, 4.6, 1.4],
    [71.6, 4, 1.4],
    [70, 5.2, 1.4],
  ];
  const count = 9 * slots.length;
  for (let i = 0; i < count; i++) {
    const [r, half, w] = slots[i % slots.length];
    const a = (i * 2 * Math.PI) / count;
    const center = point(r, a);
    const lean = a - 0.72;
    const ends = [half - w, w - half].map((d) => ({
      x: center.x + d * Math.cos(lean),
      y: center.y + d * Math.sin(lean),
    }));
    ring.holes.push(capsule(ends[0], ends[1], w));
  }
  part.solid(plate(ring, z - 0.9, z + 0.9, 0, 6), m.rotor);
  // Engraved between the tabs, on the inner edge
  ["BIKE3D", "MIN. TH = 1.5", "Ø 160 mm", "ROTATION →"].forEach((text, i) =>
    part.add(
      arcDecal(text, (i + 0.55) * step, 61.4, -1, () => 0.9 - z, {
        height: 2.6,
        color: "#6d7073",
      }),
    ),
  );

  // Swept arms, which start beside the hub
  const spine: [r: number, a: number, width: number][] = [
    [19, 44, 11],
    [29, 25, 7],
    [40, 9, 5],
    [rivets, 0, 5],
  ];
  const pieces = Array.from({ length: arms }, (_, i) =>
    spine.slice(1).map(([r1, a1, w1], j) => {
      const [r0, a0, w0] = spine[j];
      const p = point(r0, i * step + a0 * deg);
      const q = point(r1, i * step + a1 * deg);
      return bar([p.x, p.y], [q.x, q.y], w0, w1);
    }),
  );
  const spider = (x: number, y: number) => {
    let d = 23 - Math.hypot(x, y);
    for (const arm of pieces) {
      d = blend(d, Math.max(...arm.map((piece) => piece(x, y))), 7);
    }
    return Math.min(d, Math.hypot(x, y) - 17);
  };
  // Thinner where the ring is riveted on it
  const thickness = (x: number, y: number) =>
    1.8 -
    roundOff(spider(x, y), 0.7) -
    THREE.MathUtils.smoothstep(Math.hypot(x, y), 42.5, 44.5);
  part.solid(
    relief(spider, [-58, -58, 58, 58], {
      top: (x, y) => z + thickness(x, y),
      bottom: (x, y) => z - thickness(x, y),
      step: 2,
      edges: [0.25, 0.7],
    }),
    m.black,
  );
  const rivet = (radius: number, half: number) =>
    instanced(
      new THREE.CylinderGeometry(1, 1, 1, 24),
      m.alloy,
      Array.from({ length: arms }, (_, i) => {
        const { x, y } = point(rivets, i * step);
        return rodMatrix(v3(x, y, z - half), v3(x, y, z + half), radius);
      }),
    );
  part.add(rivet(3.9, 2.1), rivet(2.5, 2.5));
  // Notched ring of the center lock
  part.solid(
    disc(21.4, z - 4.4, z - 1.5, { hole: 10, chamfer: 0.7 }),
    m.anodized,
  );
  const notches = Array.from({ length: 40 }, (_, i) => {
    const { x, y } = point(21, (i * Math.PI) / 20);
    return rodMatrix(v3(x, y, z - 4), v3(x, y, z - 1.8), 0.9);
  });
  part.add(instanced(new THREE.CylinderGeometry(1, 1, 1, 6), m.black, notches));
}

/** Hot stamps of a Grand Prix 5000 */
const ROAD_MARKS: TireMark[] = [
  {
    text: "Continental",
    along: -65,
    height: 8,
    color: "#8e9195",
    font: "bold $px serif",
  },
  {
    text: "GRAND PRIX 5000 AS",
    along: 0,
    height: 11,
    color: "#b4b7bb",
    font: "italic 900 $px sans-serif",
  },
  {
    text: "TR",
    along: 51.5,
    height: 6.5,
    color: "#8e9195",
    font: "italic 900 $px sans-serif",
  },
];

export function createRoadWheel(
  m: Materials,
  position: "front" | "rear",
  tireWidth: number,
  rotor = true,
): Part {
  const [front, rear] = rotor
    ? [FRONT_HUB, REAR_HUB]
    : [FRONT_RIM_HUB, REAR_RIM_HUB];
  const hub = position === "front" ? front : rear;
  const part = new Part();
  addTire(part, tireWidth, ROAD_RIM, {
    casing: m.rubber,
    tread: treadMaterial(m),
    marks: ROAD_MARKS,
    angles: [Math.PI / 2, -Math.PI / 2],
    bars: true,
  });
  const valve = addRim(part, m, ROAD_RIM);
  const { rods, sharp } = addSpokes(part, m, hub, ROAD_RIM, valve);
  addHub(part, m, hub);
  if (hub.rotorZ !== undefined) addRotor(part, m, hub.rotorZ);
  new MotionBlur(part, rods, sharp);
  return part;
}
