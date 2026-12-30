import * as THREE from "three";
import type { Materials } from "../materials.ts";
import { type Solid, box, carve, melt, pill, sculpt } from "../sculpt.ts";
import { Part, curveThrough, splined, sweep, v3 } from "../shapes.ts";
import { FINGER, type Grip } from "./grips.ts";
import { BODY, type UpperBody } from "./pose.ts";

/*
 * Stylised body, in the clothes of a cyclist: smooth shapes without a face. The
 * limbs go down from their joint, x: forward, for a rider of the reference size
 */

type Keys = [at: number, size: number][];

/** Half sizes along a limb, from its joint, mm */
interface Limb {
  /** Forwards and backwards from a line which may bend, and sideways */
  deep: Keys;
  wide: Keys;
  /** Of the middle, forwards */
  middle: Keys;
}

/** How a round end closes, from 0 at the end to 1 at its radius */
const round = (d: number): number =>
  Math.sqrt(Math.max(0, 1 - (1 - Math.min(Math.max(d, 0), 1)) ** 2));

/** Part of a limb; over: thickness of a garment, whose ends are open */
function limb(
  { deep, wide, middle }: Limb,
  [from, to]: [number, number],
  { over = 0, ends = [0, 0] }: { over?: number; ends?: [number, number] } = {},
): THREE.BufferGeometry {
  const [x, a, b] = [middle, deep, wide].map((keys) => splined(...keys));
  const length = to - from;
  const steps = 24;
  const path = Array.from({ length: steps + 1 }, (_, i) => {
    const s = from + (length * i) / steps;
    return v3(x(s), -s);
  });
  const closed = (t: number) =>
    (ends[0] ? round((t * length) / ends[0]) : 1) *
    (ends[1] ? round(((1 - t) * length) / ends[1]) : 1);
  // A garment has a rounded hem
  const hem = (t: number) =>
    over * Math.min(1, 0.4 + (Math.min(t, 1 - t) * length) / 4);
  return sweep(curveThrough(path), {
    side: v3(1),
    section: (t, theta) => {
      const s = from + t * length;
      const k = closed(t);
      return [
        k * (a(s) + hem(t)) * Math.cos(theta),
        k * (b(s) + hem(t)) * Math.sin(theta),
      ];
    },
    segments: 56,
    radial: 36,
  });
}

const THIGH: Limb = {
  deep: [
    [-70, 80],
    [0, 84],
    [110, 84],
    [260, 71],
    [370, 57],
    [438, 55],
    [494, 52],
  ],
  wide: [
    [-70, 70],
    [0, 76],
    [110, 76],
    [260, 64],
    [370, 53],
    [438, 52],
    [494, 48],
  ],
  middle: [
    [-70, 0],
    [120, 8],
    [260, 9],
    [438, 0],
    [494, 0],
  ],
};
const SHIN: Limb = {
  deep: [
    [-50, 50],
    [0, 53],
    [70, 53],
    [140, 57],
    [250, 47],
    [350, 35],
    [440, 34],
    [470, 34],
  ],
  wide: [
    [-50, 46],
    [0, 49],
    [70, 49],
    [140, 53],
    [250, 44],
    [350, 32],
    [440, 31],
    [470, 31],
  ],
  middle: [
    [-50, 0],
    [0, 0],
    [130, -14],
    [250, -9],
    [350, -2],
    [470, 0],
  ],
};
const UPPER_ARM: Limb = {
  deep: [
    [-44, 46],
    [0, 53],
    [70, 51],
    [170, 45],
    [270, 38],
    [333, 38],
    [372, 36],
  ],
  wide: [
    [-44, 38],
    [0, 46],
    [70, 47],
    [170, 41],
    [270, 36],
    [333, 37],
    [372, 34],
  ],
  middle: [
    [-44, 0],
    [150, 3],
    [372, 0],
  ],
};
const FOREARM: Limb = {
  deep: [
    [-36, 34],
    [0, 38],
    [65, 41],
    [150, 34],
    [230, 24],
    [261, 22],
    [280, 21],
  ],
  wide: [
    [-36, 34],
    [0, 37],
    [65, 40],
    [150, 34],
    [230, 28],
    [261, 27],
    [280, 26],
  ],
  middle: [
    [-36, 0],
    [280, 0],
  ],
};

/** Where the shorts, the sleeves and the socks end */
const SHORTS = 275;
const SLEEVE = 205;
const SOCK = 300;

export function createThigh(m: Materials): Part {
  const part = new Part();
  part.solid(limb(THIGH, [150, 492], { ends: [0, 54] }), m.riderSkin);
  part.solid(
    limb(THIGH, [-70, SHORTS], { over: 2, ends: [72, 0] }),
    m.riderShorts,
  );
  part.solid(limb(THIGH, [SHORTS - 26, SHORTS + 1], { over: 3 }), m.jerseyBand);
  return part;
}

export function createShin(m: Materials): Part {
  const part = new Part();
  part.solid(limb(SHIN, [-50, 460], { ends: [50, 0] }), m.riderSkin);
  part.solid(limb(SHIN, [SOCK, 462], { over: 2 }), m.riderJersey);
  return part;
}

/** Around the ankle, x: towards the toes */
export function createShoe(m: Materials): Part {
  const part = new Part();
  const [behind, above] = BODY.ankle;
  const ground: Solid = (_x, y) => y + above;
  const upper = melt(
    34,
    pill([-26, -36, 0], [40, -40, 0], 35, 32),
    pill([40, -36, 0], [behind, -48, 3], 32, 33),
    pill([behind - 10, -50, 5], [behind + 48, -56, 1], 32, 21),
    pill([-3, -30, 0], [-1, 6, 0], 39, 38),
  );
  part.solid(
    sculpt(
      // Flat under the foot, and open around the ankle
      carve(
        5,
        upper,
        (x, y, z) => ground(x, y, z) - 6,
        (x, y) => 16 - y + 0.12 * x,
        pill([0, 0, 0], [0, 60, 0], 33),
      ),
      [-75, -above - 4, -50, behind + 85, 30, 50],
      2.4,
    ),
    m.riderShoe,
  );
  // Stiff sole, a bit wider than the shoe
  const outline: Solid = (x, _y, z) =>
    melt(
      30,
      pill([-26, 0, 0], [40, 0, 0], 32, 29),
      pill([40, 0, 0], [behind, 0, 4], 29, 39),
      pill([behind, 0, 4], [behind + 44, 0, 0], 39, 27),
    )(x, 0, z);
  part.solid(
    sculpt(
      carve(
        2,
        outline,
        (_x, y) => y + above,
        (_x, y) => -above + 8 - y,
      ),
      [-75, -above - 3, -50, behind + 85, -above + 13, 50],
      2.4,
    ),
    m.black,
  );
  // Cleat, down to the pedal
  part.solid(
    sculpt(
      box([behind + 2, -above - 4.5, 0], [31, 5.5, 24], 3),
      [behind - 35, -above - 14, -28, behind + 40, -above + 5, 28],
      1.5,
    ),
    m.molded,
  );
  // Closing dial
  const dial = part.solid(new THREE.CylinderGeometry(8.5, 10, 6, 28), m.black);
  dial.position.set(70, -10.5, 0);
  dial.rotation.z = -0.3;
  return part;
}

const ellipsoid =
  (
    [cx, cy, cz]: [number, number, number],
    [a, b, c]: [number, number, number],
  ): Solid =>
  (x, y, z) => {
    const [u, v, w] = [(x - cx) / a, (y - cy) / b, (z - cz) / c];
    const k = Math.hypot(u, v, w);
    if (k < 1e-3) return -Math.min(a, b, c);
    // Over its slope, to be close to a distance
    return (k * (k - 1)) / Math.hypot(u / a, v / b, w / c);
  };

/** Around the middle of the skull, looking forward */
export function createHead(m: Materials): Part {
  const part = new Part();
  const face = melt(
    45,
    ellipsoid([-2, 8, 0], [94, 86, 75]),
    pill([22, -40, 0], [52, -88, 0], 56, 28),
    pill([84, -10, 0], [95, -36, 0], 5, 7),
  );
  part.solid(sculpt(face, [-110, -135, -95, 125, 110, 95], 3), m.riderSkin);

  const shell = ellipsoid([-14, 16, 0], [127, 104, 90]);
  // Lower on the nape than on the forehead
  const rim: Solid = (x, y) => (y - 22 - 0.16 * x) * 0.98;
  const vents = [-46, 0, 46].flatMap((z): Solid[] => {
    const wide = z ? 9.5 : 11;
    const h = z ? 95 : 111;
    return [
      pill([96, h - 48, 0.8 * z], [30, h + 6, z], wide, wide + 1),
      pill([8, h + 8, z], [-60, h + 1, z], wide, wide - 1),
      pill([-84, h - 13, 0.9 * z], [-134, h - 72, 0.65 * z], wide, wide - 2),
    ];
  });
  part.solid(
    sculpt(
      carve(7, shell, rim, ellipsoid([-10, 6, 0], [102, 92, 79]), ...vents),
      [-150, -10, -100, 125, 130, 100],
      2.6,
    ),
    m.riderHelmet,
  );
  // Dark padding, seen through the vents
  part.solid(
    sculpt(
      carve(
        3,
        ellipsoid([-12, 11, 0], [111, 95, 81]),
        (x, y, z) => rim(x, y, z) + 3,
      ),
      [-135, -5, -95, 115, 120, 95],
      3.4,
    ),
    m.riderShorts,
  );
  // Glasses, in one piece
  const lens = ellipsoid([4, -8, 0], [99, 82, 79]);
  part.solid(
    sculpt(
      carve(
        3,
        lens,
        ellipsoid([-1, -8, 0], [95, 78, 76]),
        (x) => x - 34,
        (_x, y) => 13 - y,
        // Over the nose
        (_x, y, z) => y + 31 - 9 * Math.exp(-((z / 15) ** 2)),
      ),
      [25, -45, -90, 115, 20, 90],
      1.8,
    ),
    m.glass,
  );
  // Straps
  for (const side of [1, -1]) {
    const strap = curveThrough([
      v3(4, 26, 77 * side),
      v3(12, -30, 73 * side),
      v3(34, -84, 47 * side),
      v3(42, -112, 14 * side),
      v3(43, -116, 0),
    ]);
    part.solid(
      sweep(strap, {
        section: (_t, a) => [6 * Math.cos(a), 1.6 * Math.sin(a)],
      }),
      m.riderShorts,
    );
  }
  return part;
}

/** Places a limb between two joints; front: where its x axis goes */
export function placeLimb(
  part: THREE.Object3D,
  from: THREE.Vector3,
  to: THREE.Vector3,
  front: THREE.Vector3,
): void {
  const up = from.clone().sub(to).normalize();
  const x = front.clone().addScaledVector(up, -front.dot(up)).normalize();
  const basis = new THREE.Matrix4().makeBasis(x, up, x.clone().cross(up));
  part.quaternion.setFromRotationMatrix(basis);
  part.position.copy(from);
}

/** From the base of the neck to the middle of the skull, for the reference */
const NECK = 168;

export interface Head {
  position: THREE.Vector3;
  /** Upwards, rad */
  gaze: number;
}

/** The trunk, its line in the middle, and where it puts the head */
function trunkOf({ hip, shoulder, lean }: UpperBody, k: number) {
  const chest = shoulder.clone().setZ(0);
  const e = chest.clone().sub(hip);
  const length = e.length();
  e.normalize();
  // Towards the back
  const n = v3(-e.y, e.x);
  const on = (along: number, back: number) =>
    hip
      .clone()
      .addScaledVector(e, along * length)
      .addScaledVector(n, back * k);
  // The lower the trunk, the rounder the back: the pelvis turns less than it
  const bent = THREE.MathUtils.mapLinear(lean, 20, 65, 44, 14);
  const line = [
    on(-0.2, -26 - 0.5 * bent),
    on(-0.03, 0),
    on(0.25, 0.75 * bent),
    on(0.55, bent),
    on(0.85, 0.65 * bent),
    on(1.02, 0.35 * bent),
    on(1.11, 0.1 * bent + 6),
  ];
  const nape = line[line.length - 1];
  // The neck bends to look at the road
  const up = THREE.MathUtils.degToRad(THREE.MathUtils.clamp(lean + 26, 50, 80));
  const position = nape
    .clone()
    .add(v3(Math.cos(up), Math.sin(up)).multiplyScalar(NECK * k));
  const gaze = -THREE.MathUtils.degToRad(
    THREE.MathUtils.clamp(8 + (45 - lean) * 0.35, 4, 18),
  );
  return { line, e, head: { position, gaze } satisfies Head };
}

const WIDE = splined(
  [0, 95],
  [0.08, 146],
  [0.2, 163],
  [0.42, 139],
  [0.66, 157],
  [0.82, 172],
  [0.91, 150],
  [1, 66],
);
const DEEP = splined(
  [0, 78],
  [0.08, 100],
  [0.2, 108],
  [0.42, 94],
  [0.66, 108],
  [0.82, 104],
  [0.92, 78],
  [1, 52],
);
/** Where the jersey starts */
const HEM = 0.24;

function addTrunk(part: Part, m: Materials, pose: UpperBody, k: number): Head {
  const { line, e, head } = trunkOf(pose, k);
  const whole = curveThrough(line);
  const length = whole.getLength();
  const piece = (
    [from, to]: [number, number],
    over: number,
    material: THREE.Material,
  ) => {
    const points = Array.from({ length: 24 }, (_, i) =>
      whole.getPointAt(from + ((to - from) * i) / 23),
    );
    const pow = (v: number) => Math.sign(v) * Math.abs(v) ** 0.88;
    part.solid(
      sweep(curveThrough(points), {
        side: v3(0, 0, 1),
        section: (t, theta) => {
          const s = from + (to - from) * t;
          const close =
            round((s * length) / (75 * k)) *
            (0.45 + 0.55 * round(((1 - s) * length) / (30 * k)));
          const hem = over * Math.min(1, 0.4 + t * 40, 0.4 + (1 - t) * 40);
          const a = close * (WIDE(s) + hem) * k * pow(Math.cos(theta));
          const b = close * (DEEP(s) + hem) * k * pow(Math.sin(theta));
          // A groove along the spine, between the muscles of the back
          const groove =
            Math.exp(-((a / (17 * k)) ** 2)) *
            5 *
            k *
            THREE.MathUtils.smoothstep(s, 0.25, 0.45) *
            (1 - THREE.MathUtils.smoothstep(s, 0.75, 0.9));
          const back = Math.sin(theta) * outwards > 0;
          return [a, back ? b - Math.sign(b) * groove : b];
        },
        segments: 60,
        radial: 64,
      }),
      material,
    );
  };
  // Side of the back in the section of a sweep: up = side × tangent
  const outwards = Math.sign(v3(0, 0, 1).cross(e).dot(v3(-e.y, e.x)));
  piece([0, HEM + 0.05], 0, m.riderShorts);
  piece([HEM, 1], 2.5, m.riderJersey);
  piece([0.55, 0.63], 3.4, m.jerseyBand);

  const top = whole.getPointAt(0.93);
  const skull = head.position
    .clone()
    .add(v3(-26 * k, -34 * k).applyAxisAngle(v3(0, 0, 1), head.gaze));
  const neck = curveThrough([
    top,
    whole.getPointAt(1).lerp(skull, 0.35),
    skull,
  ]);
  part.solid(
    sweep(neck, {
      side: v3(0, 0, 1),
      section: (t, a) => {
        const wide = THREE.MathUtils.lerp(66, 56, Math.min(1, 1.6 * t)) * k;
        return [wide * Math.cos(a), 1.04 * wide * Math.sin(a)];
      },
      segments: 24,
    }),
    m.riderSkin,
  );
  return head;
}

/** forearm: its direction, towards the wrist */
function createHand(
  { wrist, fingers, thumb }: Grip,
  forearm: THREE.Vector3,
  scale: number,
): THREE.BufferGeometry {
  const at = ({ x, y, z }: THREE.Vector3): [number, number, number] => [
    x,
    y,
    z,
  ];
  const chain = (path: THREE.Vector3[], from: number, to: number) =>
    path.slice(1).map((p, i) => {
      const r = (j: number) =>
        THREE.MathUtils.lerp(from, to, j / (path.length - 1));
      return pill(at(path[i]), at(p), r(i), r(i + 1));
    });
  const across = fingers[3][0].clone().sub(fingers[0][0]);
  const palm = fingers.map((path, i) => {
    const start = wrist.clone().addScaledVector(across, 0.42 * (i / 3 - 0.5));
    return pill(at(start), at(path[0]), 18, FINGER + 2.6);
  });
  const ball = wrist.clone().lerp(thumb[0], 0.35);
  // The fingers do not melt together
  const solids = fingers.map((path, i) =>
    melt(9, palm[i], ...chain(path, FINGER + 1, FINGER - 1.2)),
  );
  // The end of the forearm melts into the hand
  const sleeve = wrist.clone().addScaledVector(forearm, -34);
  const solid = melt(
    12,
    melt(3, ...solids),
    pill(at(sleeve), at(wrist), 23.5 * scale, 20),
    pill(at(ball), at(thumb[0]), 18, 13),
    melt(4, ...chain(thumb, 12, 8.6)),
  );
  const bounds = new THREE.Box3().setFromPoints([
    wrist,
    sleeve,
    ...fingers.flat(),
    ...thumb,
  ]);
  bounds.expandByScalar(26);
  return sculpt(solid, [...at(bounds.min), ...at(bounds.max)], 2.2);
}

/** Trunk, neck and arms, which only move with the position of the rider */
export function createUpperBody(
  m: Materials,
  pose: UpperBody,
  grip: Grip,
  scale: number,
): { body: Part; head: Head } {
  const body = new Part();
  const head = addTrunk(body, m, pose, scale);
  const { shoulder, elbow, wrist } = pose;
  const forearm = wrist.clone().sub(elbow).normalize();
  const hand = createHand(grip, forearm, scale);
  for (const side of [1, -1]) {
    const arm = new Part();
    // Seen in a mirror
    arm.scale.z = side;
    const upper = new Part();
    upper.solid(limb(UPPER_ARM, [140, 369], { ends: [0, 36] }), m.riderSkin);
    upper.solid(
      limb(UPPER_ARM, [-44, SLEEVE], { over: 3, ends: [56, 0] }),
      m.riderJersey,
    );
    upper.solid(
      limb(UPPER_ARM, [SLEEVE - 24, SLEEVE + 1], { over: 4 }),
      m.jerseyBand,
    );
    // The inside of the elbow is where the forearm goes
    const inside = wrist.clone().sub(shoulder);
    placeLimb(upper, shoulder, elbow, inside);
    const fore = new Part();
    fore.solid(limb(FOREARM, [-36, 262], { ends: [36, 34] }), m.riderSkin);
    placeLimb(fore, elbow, wrist, v3(0, 1, 0.3));
    for (const part of [upper, fore]) part.scale.setScalar(scale);
    arm.add(upper, fore);
    arm.solid(side > 0 ? hand : hand.clone(), m.riderSkin);
    body.add(arm);
  }
  return { body, head };
}
