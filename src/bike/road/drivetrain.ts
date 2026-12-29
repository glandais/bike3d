import * as THREE from "three";

import { pitchRadius } from "../../sim/chain.ts";

import type { RoadParts } from "../../sim/road/parts.ts";
import { align, findGates, type Sprocket } from "../../sim/road/stack.ts";
import type { Materials } from "../materials.ts";
import {
  Part,
  blend,
  disc,
  instanced,
  relief,
  rod,
  roundOff,
  turned,
  v3,
  type Field,
  addSocketHead,
  bar,
  plate as tubesPlate,
  socketHead,
  keep,
} from "../shapes.ts";
import { teethShape } from "../teeth.ts";
import { plate, polygon, stamped } from "../tubes.ts";
import { polygonField } from "../sculpt.ts";
import { arcDecal, decal } from "../decals.ts";
import {
  type ArmShape,
  chainringCrown,
  crankFace,
  crownFace,
  FOUR_ARMS,
  forgedCrank,
  forgedLeft,
  HUB_FACE,
  jointTongues,
  moldedArm,
  PEDAL_FACE,
  type Relief,
  type Rings,
} from "./crank-shapes.ts";

const { clamp, degToRad, lerp, smoothstep } = THREE.MathUtils;
const FULL_TURN = 2 * Math.PI;
const OUTWARD = v3(0, 0, 1);
const INWARD = v3(0, 0, -1);

export { HUB_FACE, PEDAL_FACE };

/** Index of the seat at an angle of a sprocket */
const seatAt = ({ teeth, offset }: Sprocket, angle: number): number => {
  const seat = Math.round(((angle - offset) * teeth) / FULL_TURN);
  return ((seat % teeth) + teeth) % teeth;
};

/**
 * Lowers the tooth of a sprocket under the link which goes to a bigger one, when
 * its plates are not above it. seat, bigSeat: angles of both ends of the run.
 */
function lowerUnder(
  lowered: Set<number>,
  own: Sprocket,
  seat: number,
  big: Sprocket,
  bigSeat: number,
  links: number,
): void {
  const [r, R] = [pitchRadius(own.teeth), pitchRadius(big.teeth)];
  const t = (links - 0.5) / links;
  const x = r * Math.cos(seat) * (1 - t) + R * Math.cos(bigSeat) * t;
  const y = r * Math.sin(seat) * (1 - t) + R * Math.sin(bigSeat) * t;
  // Half height of a plate, and height of a tooth
  if (Math.hypot(x, y) - 2.9 > r + 3.3) return;
  const at = ((Math.atan2(y, x) - own.offset) * own.teeth) / FULL_TURN;
  lowered.add(((Math.floor(at) % own.teeth) + own.teeth) % own.teeth);
}

/**
 * Outline of a sprocket. Its teeth are lower where the chain climbs from the
 * smaller one, where it falls to it, and under the links which leave it.
 */
export function shiftingSprocket(
  stack: Sprocket[],
  i: number,
  kind: "cog" | "chainring",
  holes: THREE.Path[],
): THREE.Shape {
  const own = stack[i];
  const lowered = new Set<number>();
  if (i > 0) {
    for (const { behind } of findGates(stack[i - 1], own)) {
      lowered.add((seatAt(own, behind) + own.teeth - 1) % own.teeth);
    }
    for (const { ahead } of findGates(own, stack[i - 1])) {
      lowered.add(seatAt(own, ahead));
    }
  }
  if (i < stack.length - 1) {
    const big = stack[i + 1];
    for (const gate of findGates(own, big)) {
      lowerUnder(lowered, own, gate.ahead, big, gate.behind, gate.links);
    }
    for (const gate of findGates(big, own)) {
      lowerUnder(lowered, own, gate.behind, big, gate.ahead, gate.links);
    }
  }
  const shape = teethShape(own.teeth, lowered, kind);
  shape.holes.push(...holes);
  return shape;
}

/** Hole whose radius depends on the angle */
const polarHole = (radius: (angle: number) => number, n = 120): THREE.Path =>
  new THREE.Path(
    Array.from({ length: n }, (_, i) => {
      const a = (-i * FULL_TURN) / n;
      const r = radius(a);
      return new THREE.Vector2(r * Math.cos(a), r * Math.sin(a));
    }),
  );

/** Oblong holes on a circle, along it */
function slots(
  count: number,
  radius: number,
  length: number,
  width: number,
  start = 0,
): THREE.Path[] {
  const w = width / 2;
  const l = Math.max(length / 2 - w, 0);
  return Array.from({ length: count }, (_, i) => {
    const a = start + (i * FULL_TURN) / count;
    const [x, y] = [radius * Math.cos(a), radius * Math.sin(a)];
    const end = (side: number) =>
      [x - side * l * Math.sin(a), y + side * l * Math.cos(a)] as const;
    const path = new THREE.Path();
    path.absarc(...end(1), w, a + Math.PI, a, true);
    path.absarc(...end(-1), w, a, a - Math.PI, true);
    path.closePath();
    return path;
  });
}

const polar = (radius: number, degrees: number): [number, number] => [
  radius * Math.cos(degToRad(degrees)),
  radius * Math.sin(degToRad(degrees)),
];

const square = (r: number): [number, number, number, number] => [-r, -r, r, r];

const FIVE_ARMS = [36, 108, 180, 252, 324];

/** Chainrings, spider, spindle and crank arms, turning around the origin */
export function createRoadCrankset(
  m: Materials,
  parts: RoadParts,
  crankLength: number,
): Part {
  const part = new Part();
  const stack = align(parts.chainrings);
  const { teeth, z } = stack[stack.length - 1];
  const small = pitchRadius(stack[0].teeth);
  const web = pitchRadius(teeth) - 6;
  const double = stack.length > 1;
  const rings: Rings = {
    z,
    web,
    open: double
      ? parts.style === "shimano"
        ? clamp(small + 1.5, web - 27, web - 13)
        : clamp(small + (parts.style === "sram" ? 2 : 6), web - 23, web - 13)
      : web - 13,
    // Inside the smallest chainring
    bolts: Math.min(parts.arms === 5 ? 65 : 55, small - 11),
  };
  const pockets = parts.style === "shimano" ? pocketsOf(stack) : null;
  addChainrings(part, m, parts, stack, rings, pockets);
  if (parts.style === "sram") {
    addDirectMount(part, m, rings, parts.derailleur === "red");
  } else if (parts.style === "classic") addStar(part, m, rings);
  else {
    const { z, web, open } = rings;
    // Long to draw, and the same for all the lengths of the crank arms
    part.add(
      keep(`spider ${[parts.style, z, web, open, stack[0].teeth]}`, () => {
        const spider = new Part();
        if (parts.style === "campagnolo") addSpider(spider, m, rings);
        else addCrown(spider, m, rings, pockets);
        return spider;
      }),
    );
  }

  // Spindle and bearing cups
  part.solid(disc(12, -58, 58), m.alloy);
  addCups(part, m);

  const right = createArm(m, parts, rings, crankLength, 1);
  // The carbon ones are the same on both sides
  const left =
    parts.style === "sram"
      ? right.clone()
      : createArm(m, parts, rings, crankLength, -1);
  left.rotation.set(Math.PI, 0, Math.PI);
  part.add(right, left);
  return part;
}

/** Bearing cups screwed in the frame, with the notches of their tool */
export function addCups(part: Part, m: Materials): void {
  const outline = (r: number, depth: number) =>
    new THREE.Shape(
      Array.from({ length: 192 }, (_, i) => {
        const a = (i * FULL_TURN) / 192;
        const notch = smoothstep(Math.cos(16 * a), 0.35, 0.6);
        return new THREE.Vector2(
          r * Math.cos(a),
          r * Math.sin(a),
        ).multiplyScalar(1 - (depth * notch) / r);
      }),
    );
  for (const side of [1, -1]) {
    const cup = new Part();
    cup.solid(disc(23.4, 39, 41, { chamfer: 0.4 }), m.black);
    cup.solid(tubesPlate(outline(22.6, 1.5), 40.6, 45.6, 0.4), m.anodized);
    // Seal of the bearing
    cup.solid(disc(19, 45, 46.4, { chamfer: 0.5 }), m.rubber);
    cup.solid(disc(14.6, 46, 47.4, { chamfer: 0.3 }), m.black);
    if (side < 0) cup.rotation.y = Math.PI;
    part.add(cup);
  }
}

/** Pockets of the back of the big chainring, between two radii */
interface Pockets {
  from: number;
  to: number;
}

function pocketsOf(stack: Sprocket[]): Pockets | null {
  if (stack.length < 2) return null;
  const [small, big] = [stack[0], stack[stack.length - 1]].map(({ teeth }) =>
    pitchRadius(teeth),
  );
  // Outside of the teeth of the small one
  return { from: Math.max(small + 8, big - 24), to: big - 11.5 };
}

/** The toothed plates, and what helps the chain to climb */
function addChainrings(
  part: Part,
  m: Materials,
  { style, arms }: RoadParts,
  stack: Sprocket[],
  { z, open, bolts }: Rings,
  pockets: Pockets | null,
): void {
  const silver = style === "classic";
  const armAngles = arms === 5 ? FIVE_ARMS : FOUR_ARMS;
  stack.forEach((ring, i) => {
    const root = pitchRadius(ring.teeth) - 4;
    const outer = i === stack.length - 1;
    let holes: THREE.Path[];
    if (style === "sram") {
      holes = [polarHole(() => (outer ? open : 40))];
      if (!outer) {
        const width = Math.min(root - 58, 13);
        holes.push(...slots(12, 51 + width / 2, 19, width));
        holes.push(...slots(24, root - 3.4, 6, 3.4, 0.13));
      }
    } else if (outer) {
      holes = [polarHole(() => (pockets ? pockets.to + WALL : open + 2))];
    } else {
      // Tabs reach the bolts
      const edge = root - 8;
      const reach = Math.min(bolts - 7, edge);
      holes = [
        polarHole((a) => {
          const near = armAngles.map((arm) =>
            Math.abs(
              Math.sin((a + ring.offset - degToRad(arm)) / 2) * 2 * bolts,
            ),
          );
          return lerp(reach, edge, smoothstep(Math.min(...near), 6, 16));
        }),
      ];
    }
    const mesh = part.solid(
      stamped(
        shiftingSprocket(stack, i, "chainring", holes),
        ring.z - 0.95,
        ring.z + 0.95,
        { chamfer: 0.35, curveSegments: 6 },
      ),
      silver || (style === "sram" && outer) ? m.ring : m.black,
    );
    mesh.rotation.z = ring.offset;
    if (!outer && style !== "sram") {
      // Bolts between the small chainring and the spider
      for (const arm of armAngles) {
        const [x, y] = polar(bolts, arm);
        const metal = silver ? m.polished : m.black;
        const boss = disc(6, ring.z - 1.2, z + 1, { segments: 20 });
        part.solid(boss.translate(x, y, 0), metal);
        const seat = v3(x, y, ring.z - 1.2);
        addSocketHead(part, seat, INWARD, [6, 1.6], [metal, m.rubber]);
      }
    }
    if (i === 0) return;
    // Pins lifting the chain from the small chainring, riveted in the big one
    for (const { behind } of findGates(stack[i - 1], ring)) {
      const r = pitchRadius(ring.teeth) - 8.5;
      const pin = disc(1.7, z - 2.6, z + 3.3, { segments: 14, chamfer: 0.4 });
      pin.translate(r * Math.cos(behind), r * Math.sin(behind), 0);
      part.solid(pin, m.steel);
    }
  });
}

/** Carbon arms, on the face of the big chainring */
function addSpider(part: Part, m: Materials, { z, web, open }: Rings): void {
  const hub = 47;
  const bars = FOUR_ARMS.map((a) => bar([0, 0], polar(open + 22, a), 2, 24));
  const star: Field = (x, y) => {
    const r = Math.hypot(x, y);
    const d = bars.reduce((d, f) => blend(d, f(x, y), 10), hub - r);
    return Math.min(d, open + 9 - r);
  };
  // Wide flat chainring, under the arms
  part.solid(
    turned(
      [
        [open, z],
        [web, z],
        [web, z + 1.8],
        [web - 3, z + 2.6],
        [open + 1, z + 2.6],
        [open, z + 1.6],
      ],
      { segments: 120 },
    ),
    m.black,
  );
  const top: Field = (x, y) => {
    const d = star(x, y);
    const fall = smoothstep(Math.hypot(x, y), hub - 10, open + 12);
    return (
      lerp(z + 9, z + 4.4, fall) -
      roundOff(d, 1) -
      0.35 * Math.max(5 - d, 0) * fall
    );
  };
  part.solid(
    relief(star, square(open + 24), {
      top,
      bottom: () => z + 1,
      edges: [1, 5],
    }),
    m.carbon,
  );
}

const shaped = ({ inside, bounds, ...faces }: Relief): THREE.BufferGeometry =>
  relief(inside, bounds, faces);

/** Around the pockets of the big chainring */
const WALL = 1.5;

/** Hollow face of the big chainring, up to its joints with the spider */
function addCrown(
  part: Part,
  m: Materials,
  rings: Rings,
  pockets: Pockets | null,
): void {
  const { z, web, open } = rings;
  part.solid(shaped(chainringCrown(rings, pockets)), m.crank);
  for (const tongue of jointTongues(rings)) part.solid(shaped(tongue), m.black);
  const face = crownFace(rings);
  // Rivets of the pins behind, and the marking between two arms
  for (const a of [57, 101, 237, 281]) {
    const [x, y] = polar(web - 4.4, a);
    const height = face(web - 4.4);
    const rivet = disc(1.7, height - 2, height + 0.2, {
      segments: 18,
      chamfer: 0.4,
    });
    part.solid(rivet.translate(x, y, 0), m.steel);
  }
  part.add(
    arcDecal("BIKE3D", degToRad(180), lerp(open, web, 0.4), 1, face, {
      height: 6,
      color: "#9a9da1",
    }),
  );
  // Bright line machined at the edge
  part.solid(
    disc(web - 1.7, z + 3, face(web - 2) + 0.1, {
      hole: web - 2.3,
      chamfer: 0,
      segments: 160,
    }),
    m.steel,
  );
  if (!pockets) return;
  // Slanted ribs between the pockets, behind
  const { from, to } = pockets;
  const count = Math.round((FULL_TURN * to) / 15);
  const at = (r: number, a: number) =>
    new THREE.Vector2(r * Math.cos(a), r * Math.sin(a));
  const ribs = new THREE.Shape().absarc(0, 0, to + WALL, 0, FULL_TURN, false);
  ribs.holes.push(polarHole(() => from - 4.5));
  for (let i = 0; i < count; i++) {
    const a = (i * FULL_TURN) / count;
    // Each is a leaning quadrilateral, with cut corners
    const [w, lean] = [(0.78 * FULL_TURN) / count, (-0.55 * FULL_TURN) / count];
    const corner = (u: number, v: number) =>
      at(lerp(from, to, v), a + w * u + lean * (1 - v));
    ribs.holes.push(
      new THREE.Path([
        corner(0.1, 0),
        corner(0, 0.12),
        corner(0, 0.88),
        corner(0.1, 1),
        corner(0.9, 1),
        corner(1, 0.88),
        corner(1, 0.12),
        corner(0.9, 0),
      ]),
    );
  }
  part.solid(tubesPlate(ribs, z - 0.55, z + 2.3, 0.3, 40), m.black);
}

/** Five polished arms, screwed on the chainrings */
function addStar(part: Part, m: Materials, { z, web, bolts }: Rings): void {
  const open = web - 19;
  const tabs = FIVE_ARMS.map((a) =>
    bar(polar(bolts, a), polar(open + 6, a), 8, 11),
  );
  const ring: Field = (x, y) => {
    const r = Math.hypot(x, y);
    const d = tabs.reduce((d, f) => blend(d, f(x, y), 16), r - open);
    return Math.min(d, web - r);
  };
  part.solid(
    relief(ring, square(web + 2), {
      top: (x, y) =>
        z +
        3.6 -
        1.6 * smoothstep(Math.hypot(x, y), open, web) -
        roundOff(ring(x, y), 1.2),
      bottom: () => z,
      edges: [1.2],
    }),
    m.brushed,
  );
  const arms = FIVE_ARMS.map((a) => bar([0, 0], polar(bolts, a), 16, 8.5));
  const star: Field = (x, y) =>
    arms.reduce((d, f) => blend(d, f(x, y), 20), 25 - Math.hypot(x, y));
  part.solid(
    relief(star, square(bolts + 12), {
      top: (x, y) =>
        lerp(HUB_FACE - 2, z + 8, smoothstep(Math.hypot(x, y), 12, bolts - 6)) -
        roundOff(star(x, y), 5),
      bottom: () => z + 3.4,
      edges: [1.2, 5],
    }),
    m.polished,
  );
  for (const a of FIVE_ARMS) {
    const [x, y] = polar(bolts, a);
    const bolt = disc(5.2, z + 5, z + 8.1, { segments: 20 });
    part.solid(bolt.translate(x, y, 0), m.alloy);
    const seat = v3(x, y, z + 8.1);
    addSocketHead(part, seat, OUTWARD, [5.2, 1.4], [m.alloy, m.rubber]);
  }
}

/** Machined chainrings, screwed on the crank arm without a spider */
function addDirectMount(
  part: Part,
  m: Materials,
  { z, web, open }: Rings,
  silver: boolean,
): void {
  const inner = 44;
  // Bars, silver on the lightest crankset only: angles of their inner and outer ends, half widths
  const bars = [
    [131, 118, 2.4, 3.2],
    [157, 131, 2, 2],
    [123, 56, 1.7, 1.7],
    [60, 44, 2.6, 3.4],
  ].flatMap(([from, to, wa, wb]) =>
    [0, 180].map((turn) =>
      bar(polar(inner + 6, from + turn), polar(web, to + turn), wa, wb),
    ),
  );
  const frame: Field = (x, y) => {
    const r = Math.hypot(x, y);
    const a = THREE.MathUtils.radToDeg(Math.atan2(y, x)) + 360;
    // The rim is wide at the front and at the back
    const side = Math.min(smoothstep(a % 180, 128, 140), 1);
    const wide = Math.max(side, 1 - smoothstep(a % 180, 38, 48));
    const rim = Math.min(web - r, r - web + lerp(2.6, 8, wide));
    const hub = Math.min(r - inner + 6, inner + 6 - r);
    const all = bars.reduce((d, f) => blend(d, f(x, y), 5), blend(rim, hub, 1));
    return Math.min(all, web - r);
  };
  part.solid(
    relief(frame, square(web + 2), {
      top: (x, y) => z + 4 - roundOff(frame(x, y), 0.5),
      bottom: () => z,
      step: 2.2,
      edges: [0.5],
    }),
    silver ? m.brushed : m.anodized,
  );
  // Black pockets between them
  part.solid(
    turned(
      [
        [open, z],
        [web - 1, z],
        [web - 1, z + 2.8],
        [open + 7, z + 2.8],
        [open + 6.4, z + 1.8],
        [open, z + 1.8],
      ],
      { segments: 120 },
    ),
    m.black,
  );
  // Cover of the mount, and its 8 screws on the inner side
  part.solid(
    turned(
      [
        [14, z - 6],
        [40, z - 6],
        [inner, z],
        [inner, z + 4.6],
        [inner - 1, z + 5.4],
        [inner - 6, z + 5.6],
        [inner - 7.4, z + 7],
        [22, z + 7.8],
        [18, z + 9],
        [14, z + 9],
      ],
      { segments: 96 },
    ),
    m.crank,
  );
  // Block of the power meter, on the other side of the crank arm
  const block = polygonField(
    symmetric([
      [-60, 12.5],
      [-36, 17],
      [0, 23],
      [8, 12],
    ]),
    3,
  );
  part.solid(
    relief(block, [-64, -26, 12, 26], {
      top: (x, y) =>
        z +
        lerp(7.4, 10.4, smoothstep(x, -60, -22)) -
        0.35 * Math.max(5 - block(x, y), 0) -
        roundOff(block(x, y), 1.4),
      bottom: () => z + 2,
      edges: [1.4, 5],
    }),
    m.crank,
  );
  // The back of the big chainring is black
  part.solid(
    disc(web + 1.5, z - 1.05, z - 0.5, {
      hole: open,
      chamfer: 0,
      segments: 120,
    }),
    m.black,
  );
  for (let i = 0; i < 8; i++) {
    const seat = v3(...polar(33, i * 45), z - 4.9);
    addSocketHead(part, seat, INWARD, [3.4, 1.8], [m.steel, m.rubber]);
  }
}

/** Split end of the left arm: from the spindle, half width, place of the bolts */
const EARS = { end: 25, half: 13, bolt: 18.5 };

/** Arms of the cranksets drawn without a photo of their own */
function plainArm(
  classic: boolean,
  hubDepth: number,
  length: number,
): ArmShape {
  const end = classic ? 15 : 18.5;
  const body = bar([0, 0], [length, 0], classic ? 17 : 19.5, end);
  const hub = classic ? 20 : 25;
  const face = (x: number) =>
    lerp(HUB_FACE, PEDAL_FACE, smoothstep(x, 5, length * 0.75));
  return {
    outline: (x, y) => blend(body(x, y), hub - Math.hypot(x, y), 14),
    face,
    top: (d, x, y) =>
      classic
        ? face(x) - roundOff(d, 7) - 0.0045 * y * y
        : // Wide chamfers along the arm
          face(x) - Math.max(0, 4 - d) * 0.45 - roundOff(d, 2.4),
    bottom: (d, x) =>
      lerp(HUB_FACE - hubDepth, PEDAL_FACE - 12.5, smoothstep(x, 20, 75)) +
      roundOff(d, 3),
    edges: classic ? [2, 7] : [0.9, 2.4, 4],
  };
}

/** Crank arm along x, on the drive side */
function createArm(
  m: Materials,
  { style }: RoadParts,
  rings: Rings,
  length: number,
  side: number,
): Part {
  const arm = new Part();
  const sram = style === "sram";
  const classic = style === "classic";
  const forged = style === "shimano";
  const carbon = sram || style === "campagnolo";
  /** Split and tightened on the spindle by two bolts */
  const clamped = side < 0 && !carbon;
  const shape = sram
    ? moldedArm(length)
    : forged
      ? forgedLeft(length)
      : plainArm(classic, clamped ? 18.5 : 15, length);
  if (forged && side > 0) {
    const { root, end } = forgedCrank(rings, length);
    arm.add(
      keep(`crank root ${rings.z}`, () => {
        const part = new Part();
        part.solid(shaped(root), m.crank);
        return part;
      }),
    );
    arm.solid(shaped(end), m.crank);
  } else {
    const ears = convex([
      [-EARS.end, -EARS.half],
      [0, -EARS.half],
      [0, EARS.half],
      [-EARS.end, EARS.half],
    ]);
    const outline: Field = (x, y) => {
      const d = shape.outline(x, y);
      if (!clamped) return d;
      // Seats of the heads of the bolts, on both sides of the ears
      const seat = Math.max(x + EARS.bolt - 5, EARS.half - Math.abs(y));
      return Math.max(Math.min(d, seat), ears(x, y));
    };
    const inside: Field = (x, y) =>
      Math.min(
        outline(x, y),
        Math.hypot(x - length, y) - 8.4,
        carbon ? Math.hypot(x, y) - 14 : Infinity,
        clamped ? Math.hypot(x, y) - 12 : Infinity,
        clamped ? Math.max(Math.abs(y) - 1.1, x + 8) : Infinity,
      );
    arm.solid(
      // A row of the mesh is in the slit
      relief(inside, [-27, -27, length + 20.5, 27], {
        top: (x, y) => shape.top(outline(x, y), x, y),
        bottom: (x, y) => shape.bottom(outline(x, y), x, y),
        step: shape.step,
        edges: shape.edges,
        ridged: shape.ridged,
      }),
      classic ? m.polished : sram ? m.bareCarbon : carbon ? m.carbon : m.crank,
    );
  }
  if (!classic) {
    // Name along the arm: at the spindle, in the middle or at the pedal
    const face = forged && side > 0 ? crankFace : shape.face;
    const middle = forged ? 60 : sram ? length - 48 : 78;
    arm.add(
      decal("BIKE3D", (x, y) => v3(middle + x, y, face(middle + x) + 0.12), {
        height: sram ? 9 : forged && side < 0 ? 13 : 17,
        color: sram ? "#d5d7da" : "#8d9095",
        font: "italic 800 $px sans-serif",
      }),
    );
  }
  // Metal insert for the pedal
  const face = PEDAL_FACE;
  arm.solid(
    turned(
      [
        [7.2, face - 12.8],
        [9.6, face - 12.8],
        [9.6, face + 0.2],
        [7.8, face + 0.2],
        [7.2, face - 0.6],
      ],
      { segments: 40 },
    ).translate(length, 0, 0),
    classic || !carbon ? m.polished : m.alloy,
  );
  if (carbon) {
    // Bolt of the spindle, with a hole in the middle
    const cap = turned(
      [
        [4.5, HUB_FACE - 12],
        [14.6, HUB_FACE - 12],
        [14.6, HUB_FACE - 0.4],
        [13.6, HUB_FACE + 0.4],
        [9, HUB_FACE + 0.4],
        [8, HUB_FACE - 5],
        [4.5, HUB_FACE - 5],
      ],
      { segments: 48 },
    );
    arm.solid(cap, m.black);
    const seat = v3(0, 0, HUB_FACE - 5);
    const bolt = sram ? m.black : m.steel;
    addSocketHead(arm, seat, OUTWARD, [8.4, 2.6], [bolt, m.rubber]);
  } else if (clamped) {
    // Cap which sets the play of the bearings
    arm.solid(
      turned(
        [
          [0, HUB_FACE - 2],
          [6, HUB_FACE - 2],
          [7, HUB_FACE + 0.6],
          [12.2, HUB_FACE + 0.6],
          [12.8, HUB_FACE],
          [12.8, HUB_FACE - 1],
          [11.6, HUB_FACE - 1],
          [11.6, HUB_FACE - 6],
          [0, HUB_FACE - 6],
        ],
        { segments: 40 },
      ),
      m.black,
    );
    // The two bolts come from opposite sides
    for (const [z, way] of [
      [HUB_FACE - 13.6, 1],
      [HUB_FACE - 5, -1],
    ]) {
      const y = (s: number) => v3(-EARS.bolt, way * s, z);
      const { half } = EARS;
      arm.solid(rod(y(-half - 0.3), y(half), 2.5), m.steel);
      const dir = v3(0, way);
      addSocketHead(arm, y(half), dir, [4, 4.1], [m.steel, m.rubber]);
    }
  }
  return arm;
}

/** Distance to the sides of a convex outline, given counterclockwise */
function convex(points: [number, number][], corner = 5): Field {
  const sides = points.map(([x, y], i) => {
    const [nx, ny] = points[(i + 1) % points.length];
    const length = Math.hypot(nx - x, ny - y);
    return { x, y, dx: (nx - x) / length, dy: (ny - y) / length };
  });
  return (px, py) =>
    -sides.reduce(
      (d, { x, y, dx, dy }) => blend(d, dy * (px - x) - dx * (py - y), corner),
      -Infinity,
    );
}

/** Same shape on both sides of the x axis */
const symmetric = (points: [number, number][]): [number, number][] => [
  ...points.map(([x, y]): [number, number] => [x, -y]),
  ...[...points].reverse(),
];

/** Middle of the shoe, from the middle of the bike */
const PEDAL_CENTER = PEDAL_FACE + 51;

/** Clipless pedal, its axle is on the z axis */
export function createRoadPedal(m: Materials, side: 1 | -1): Part {
  const pedal = new Part();
  // Everything is drawn on the drive side
  const flat = (geometry: THREE.BufferGeometry, material: THREE.Material) =>
    pedal.solid(
      geometry.rotateX(-Math.PI / 2).translate(0, 0, side * PEDAL_CENTER),
      material,
    );
  const turnedPart = (
    profile: [number, number][],
    material: THREE.Material,
    segments = 32,
  ) => {
    const geometry = turned(profile, { segments });
    if (side < 0) geometry.rotateX(Math.PI);
    return pedal.solid(geometry, material);
  };

  // Body seen from above, x: forward, y: lateral
  const outline = polygonField(
    symmetric([
      [-29, 21],
      [-16, 23],
      [-9, 29],
      [7, 28.5],
      [18, 22.5],
      [32, 14],
      [42, 7.5],
    ]),
    3,
  );
  const loop = polygonField(
    symmetric([
      [13, 13],
      [20, 10],
      [30, 5],
    ]),
    4,
  );
  const window = polygonField(
    symmetric([
      [-27, 14.5],
      [-19, 14.5],
      [-19, 9],
      [-11, 9],
    ]),
    1.5,
  );
  const body: Field = (x, y) =>
    Math.min(outline(x, y), -loop(x, y), -window(x, y));
  const surface = (x: number, y = 30) =>
    7 -
    5 * smoothstep(x, 10, 26) +
    4 * smoothstep(x, 28, 45) -
    // Channel of the cleat, and lower arms of the binding
    2.2 * (1 - smoothstep(Math.abs(y), 12, 16)) * (1 - smoothstep(x, 6, 14)) -
    4 * (1 - smoothstep(x, -20, -13));
  flat(
    relief(body, [-22, -36, 50, 36], {
      top: (x, y) => surface(x, y) - roundOff(body(x, y), 1.8),
      bottom: (x, y) =>
        -8 + 8 * smoothstep(x, 4, 44) + roundOff(body(x, y), 2.4),
      step: 1.6,
      edges: [0.6, 1.8],
    }),
    m.carbon,
  );
  // Steel plates under the cleat
  const side0: [number, number][] = [
    [-9.6, 28.2],
    [-9, 22.8],
    [3, 18.6],
    [5.8, 18],
    [10, 20.5],
    [10, 25.6],
    [-5.8, 29.7],
  ];
  const plates = [
    side0,
    side0.map(([x, y]): [number, number] => [x, -y]).reverse(),
  ];
  for (const corners of plates) {
    const shape = polygonField(corners, 0.3);
    for (const [x, y] of [
      [-6.6, 26],
      [7.4, 22.6],
    ]) {
      const lateral = corners === side0 ? y : -y;
      const screw = disc(1.9, surface(x) + 0.3, surface(x) + 0.75, {
        segments: 16,
        chamfer: 0.2,
      });
      flat(screw.translate(x, lateral, 0), m.alloy);
    }
    flat(
      relief(shape, [-9, -30, 15, 30], {
        top: (x, y) => surface(x) + 0.5 - roundOff(shape(x, y), 0.5),
        bottom: () => 3,
        edges: [0.5],
      }),
      m.nickel,
    );
  }
  // Rear binding, its lip holds the cleat
  const binding = convex(
    symmetric([
      [-41, 14],
      [-37, 21],
      [-18, 23],
      [-15, 20],
    ]),
    3,
  );
  flat(
    relief(binding, [-44, -26, -12, 26], {
      top: (x, y) =>
        lerp(1, 11, smoothstep(x, -44, -24)) -
        3 * smoothstep(x, -19, -14) -
        roundOff(binding(x, y), 2),
      bottom: (x, y) => -10 + roundOff(binding(x, y), 3),
      edges: [0.8, 2, 3],
    }),
    m.black,
  );
  // Name on the slope of the binding, read from behind
  pedal.add(
    decal(
      "BIKE3D",
      (along, above) => {
        const x = -30.5 + above;
        const lift = lerp(1, 11, smoothstep(x, -44, -24)) + 0.15;
        return v3(x, lift, side * PEDAL_CENTER + 12.5 + along);
      },
      { height: 4.2, color: "#a9acb0", font: "italic 800 $px sans-serif" },
    ),
  );
  // Tension of the binding
  const [head, floor] = socketHead(3.4, 2);
  for (const [geometry, material] of [
    [disc(3.4, -4, 0, { segments: 20 }), m.steel],
    [head, m.steel],
    [floor, m.rubber],
  ] as const) {
    flat(geometry.rotateY(-0.5).translate(-34, 0, 5.4), material);
  }

  // Axle: thread in the crank arm, flats for the spanner, bearings
  const face = PEDAL_FACE;
  turnedPart(
    [
      [0, face - 11],
      [7.1, face - 11],
      [7.1, face],
      [0, face],
    ],
    m.steel,
  );
  const end = v3(0, 0, side * (face - 11));
  const inward = v3(0, 0, -side);
  addSocketHead(pedal, end, inward, [7.1, 2], [m.steel, m.rubber]);
  turnedPart(
    [
      [0, face - 0.2],
      [9.4, face - 0.2],
      [9.4, face + 2],
      [7, face + 3],
      [7, face + 7],
      [0, face + 7],
    ],
    m.steel,
  );
  turnedPart(
    [
      [0, face + 7],
      [10, face + 7],
      [10, face + 11],
      [0, face + 11],
    ],
    m.polished,
    6,
  );
  turnedPart(
    [
      [0, face + 11],
      [9.6, face + 11],
      [9.6, PEDAL_CENTER - 30],
      [6.6, PEDAL_CENTER - 27],
      [6.6, PEDAL_CENTER + 32.6],
      [0, PEDAL_CENTER + 32.6],
    ],
    m.black,
  );
  return pedal;
}

export function createCassette(m: Materials, parts: RoadParts): Part {
  const part = new Part();
  const stack = align(parts.cassette);
  const sram = parts.style === "sram";
  const half = parts.cogThickness / 2;
  const small = stack[0];
  const big = stack[stack.length - 1];
  /** Under the seats of the rollers */
  const root = (cog: Sprocket) => pitchRadius(cog.teeth) - 4;
  const CORE = 15.5;
  /** Radius of the big hole, for a cog on the carrier or a hollow cassette */
  const bore = (i: number) =>
    Math.max(
      Math.min(CORE, root(stack[i]) - 2.5),
      sram && i > 0 ? root(stack[i - 1]) - 1.8 : root(stack[i]) - 11,
    );

  const ramp = new THREE.BoxGeometry(3, 8, 0.4);
  stack.forEach((cog, i) => {
    const hole = bore(i);
    const holes = [polarHole(() => hole, 72)];
    if (sram && i > 0) {
      // Openings between the teeth of the smaller cog
      const { teeth, offset } = stack[i - 1];
      const width = Math.min(4.4, root(cog) - root(stack[i - 1]) - 0.4);
      const radius = root(cog) - 1.2 - width / 2;
      const length = (FULL_TURN * radius) / teeth - 3;
      if (width > 1.8 && cog !== big) {
        holes.push(...slots(teeth, radius, length, width, offset - cog.offset));
      }
    } else if (!sram && hole === CORE && root(cog) > 24) {
      holes.push(
        ...slots(cog.teeth, root(cog) - 4, 0, 4.4, Math.PI / cog.teeth),
      );
    } else if (!sram && i > 0 && root(cog) - hole > 8) {
      // Cogs of the carrier: long openings, between solid sectors
      // Long and round ones in turn, not aligned from a cog to the next
      const radius = root(cog) - 3.4;
      const count = Math.round((FULL_TURN * radius) / 21);
      const start = i * 0.31;
      holes.push(
        ...slots(count, radius, 11.5, 4.2, start),
        ...slots(count, radius + 0.4, 0, 3, start + Math.PI / count),
      );
    }
    const material = !sram ? m.cog : cog === big ? m.ring : m.cogNickel;
    const mesh = part.solid(
      stamped(
        shiftingSprocket(stack, i, "cog", holes),
        cog.z - half,
        cog.z + half,
        { curveSegments: 3 },
      ),
      material,
    );
    mesh.rotation.z = cog.offset;
    if (i === 0) return;

    // Ramps lifting the chain from the smaller cog
    const ramps = findGates(stack[i - 1], cog).map(({ behind }) =>
      new THREE.Matrix4()
        .makeRotationZ(behind)
        .multiply(new THREE.Matrix4().makeRotationY(-0.03))
        .setPosition(...onRim(root(cog) - 1.6, behind), cog.z + half - 0.12),
    );
    part.add(instanced(ramp, material, ramps));
    if (!sram && root(cog) > 30) {
      // Rivets at the foot of some teeth
      const rivet = disc(1.15, 0, 0.35, { segments: 12, chamfer: 0.12 });
      const rivets = Array.from({ length: 6 }, (_, k) => {
        const tooth = Math.round(((k + 0.5) * cog.teeth) / 6) + 0.5;
        const a = cog.offset + (tooth * FULL_TURN) / cog.teeth;
        return new THREE.Matrix4().setPosition(
          ...onRim(root(cog) + 1.6, a),
          cog.z + half - 0.05,
        );
      });
      part.add(instanced(rivet, m.steel, rivets));
    }
    // To the next cog: a wall of the hollow cassette, or a thin spacer
    const [z0, z1] = [cog.z + half, stack[i - 1].z - half];
    const wall = root(stack[i - 1]) - 0.6;
    if (sram) {
      const inner = Math.max(CORE, wall - 1.2);
      part.solid(
        turned(
          [
            [inner, z0],
            [wall, z0],
            [wall, z1],
            [inner, z1],
          ],
          { segments: 48 },
        ),
        material,
      );
    } else {
      const spacer = disc(Math.min(21, wall - 1), z0, z1, { chamfer: 0.2 });
      part.solid(spacer, m.black);
    }
  });

  // Arms of the carrier, behind the holes
  const first = stack.findIndex((_, i) => bore(i) > CORE + 6);
  if (first > 0 && !sram) {
    // The bevel of the arms goes 0.6 mm further, up to the cogs
    const [z0, z1] = [big.z + half + 0.6, stack[first].z + half - 0.3];
    const arm = polygon([
      [14, z0],
      [bore(stack.length - 1) + 4, z0],
      [bore(first) + 4, z1],
      [14, z1],
    ]);
    const matrices = Array.from({ length: 6 }, (_, i) =>
      // The shape is drawn along the radius and the axle
      new THREE.Matrix4().makeRotationFromEuler(
        new THREE.Euler(Math.PI / 2, 0, (i * Math.PI) / 3, "ZXY"),
      ),
    );
    part.add(instanced(plate(arm, -4, 4, 0.6), m.black, matrices));
  }
  // Freehub body; the smallest cogs are beyond its end
  const inside = stack.filter((cog) => root(cog) > CORE + 1);
  const end = inside[0].z - half;
  part.solid(disc(CORE + 0.5, big.z - 2, end), m.black);
  if (inside.length < stack.length) {
    part.solid(disc(root(small) - 2, end - 1, small.z - half), m.black);
  }

  // Lockring, with the notches of its tool
  const edge = Math.min(17, root(small) - 1.2);
  const lockring = new THREE.Shape().absarc(0, 0, edge, 0, FULL_TURN, false);
  const notch = (a: number) => (Math.cos(12 * a) > 0.1 ? 1.3 : 0);
  lockring.holes.push(polarHole((a) => edge - 4.6 + notch(a), 144));
  const z = small.z + half;
  part.solid(plate(lockring, z, z + 1.8, 0.4), sram ? m.black : m.alloy);
  if (!sram) {
    part.solid(
      disc(edge - 0.8, z + 1.7, z + 2, { hole: edge - 3.2, chamfer: 0.1 }),
      m.black,
    );
    for (const [text, angle] of [
      ["BIKE3D", Math.PI / 2],
      ["LOCK 40 N·m", -Math.PI / 2],
    ] as const) {
      part.add(
        arcDecal(text, angle, edge - 2, 1, () => z + 2, {
          height: 1.7,
          color: "#d5d7da",
        }),
      );
    }
  }
  return part;
}

const onRim = (radius: number, angle: number): [number, number] => [
  radius * Math.cos(angle),
  radius * Math.sin(angle),
];
