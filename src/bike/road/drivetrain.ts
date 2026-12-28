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
  sweep,
  ellipse,
} from "../shapes.ts";
import { teethShape } from "../teeth.ts";
import { plate, polygon, stamped } from "../tubes.ts";
import { corner, polygonField, sculpt } from "../sculpt.ts";
import { arcDecal, decal } from "../decals.ts";

const { clamp, degToRad, lerp, smoothstep } = THREE.MathUtils;
const FULL_TURN = 2 * Math.PI;
const OUTWARD = v3(0, 0, 1);
const INWARD = v3(0, 0, -1);

/** Outer face of the crank arms at the pedals: half of the Q factor */
export const PEDAL_FACE = 74;
/** Outer face of the crank arms at the spindle */
export const HUB_FACE = 66;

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

/** Main dimensions of the chainrings, mm */
interface Rings {
  z: number;
  /** Edge of the solid face, under the chain */
  web: number;
  /** Outside of the windows between the arms */
  open: number;
  bolts: number;
}

/** Angles of the four arms, from the crank arm: pairs, not at right angles */
const FOUR_ARMS = [57, 128, 233, 307];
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
  addChainrings(part, m, parts, stack, rings);
  if (parts.style === "sram") addDirectMount(part, m, rings);
  else if (parts.style === "classic") addStar(part, m, rings);
  else {
    const campagnolo = parts.style === "campagnolo";
    const { z, web, open } = rings;
    // Long to sculpt, and the same for all the lengths of the crank arms
    part.add(
      keep(`spider ${[campagnolo, z, web, open]}`, () => {
        const spider = new Part();
        addSpider(spider, m, rings, campagnolo);
        return spider;
      }),
    );
  }

  // Spindle and bearing cups
  part.solid(disc(12, -58, 58), m.alloy);
  addCups(part, m);

  for (const side of [1, -1]) {
    const arm = createArm(m, parts, crankLength, side);
    if (side < 0) arm.rotation.set(Math.PI, 0, Math.PI);
    part.add(arm);
  }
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

/** The toothed plates, and what helps the chain to climb */
function addChainrings(
  part: Part,
  m: Materials,
  { style, arms }: RoadParts,
  stack: Sprocket[],
  { z, open, bolts }: Rings,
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
      holes = [polarHole(() => open + 2)];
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

/** Hollow arms and outer face of the big chainring, in one shape */
function addSpider(
  part: Part,
  m: Materials,
  { z, web, open }: Rings,
  campagnolo: boolean,
): void {
  const hub = campagnolo ? 47 : 29;
  const bars = FOUR_ARMS.map((a) =>
    campagnolo
      ? bar([0, 0], polar(open + 22, a), 2, 24)
      : bar([0, 0], polar(web, a), 15, 10.5),
  );
  const star: Field = (x, y) => {
    const r = Math.hypot(x, y);
    const d = bars.reduce(
      (d, f) => blend(d, f(x, y), campagnolo ? 10 : 20),
      hub - r,
    );
    // Carbon arms end on the face of the chainring
    return campagnolo ? Math.min(d, open + 9 - r) : d;
  };
  const ring: Field = (x, y) => {
    const r = Math.hypot(x, y);
    return Math.min(web - r, r - open);
  };
  const face = z + 5.6;
  if (campagnolo) {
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
    return;
  }
  const inside: Field = (x, y) =>
    Math.min(blend(ring(x, y), star(x, y), 20), web - Math.hypot(x, y));
  const top: Field = (x, y) => {
    const r = Math.hypot(x, y);
    // Each arm is a ridge between hollow sides, which goes through the ring
    const lateral = Math.min(
      ...FOUR_ARMS.map((a) => {
        const [c, s] = polar(1, a);
        return x * c + y * s > 0 ? Math.abs(y * c - x * s) : Infinity;
      }),
    );
    const beside = Math.sqrt(lateral * lateral + 1) - 1;
    const ridge = 7 * (1 - Math.exp(-beside / 7.5));
    // The crank arm comes out of it without a step
    const height = lerp(HUB_FACE - 0.4, face, smoothstep(r, 13, open + 3));
    const across = clamp((r - open) / (web - 3.4 - open), 0, 1);
    const hollow = 3.3 * Math.sin(Math.PI * across ** 0.8) ** 2;
    const roof = blend(
      -ridge * smoothstep(r, 12, 34),
      -hollow - 7 * (1 - smoothstep(r, open - 8, open + 2)),
      1.5,
    );
    const slope = 1.6 * smoothstep(r, open + 4, web) ** 2;
    // Thick enough everywhere for its rounded edges
    return blend(height - slope + Math.min(roof, 0), z + 3, 1.5);
  };
  part.solid(
    sculpt(
      (x, y, h) => {
        const d = inside(x, y);
        // Far from the outline, the height does not matter
        if (d < -6) return -d;
        // Softer edges on the arms, which are thicker than the ring
        const thin = smoothstep(Math.hypot(x, y), open - 12, open);
        const edge = lerp(2.4, 1, thin);
        return (
          corner(edge - d, 0.85 * (h - top(x, y)) + edge, z + 0.8 - h + edge) -
          edge
        );
      },
      [-web - 2, -web - 2, z - 1, web + 2, web + 2, HUB_FACE + 3],
      1.2,
    ),
    m.crank,
  );
  // Joint between the arms and the crown, a thin dark line across each arm
  for (const arm of FOUR_ARMS) {
    const r = 50;
    const across: THREE.Vector3[] = [];
    for (let a = arm - 40; a <= arm + 40; a += 0.75) {
      const [x, y] = polar(r, a);
      const d = inside(x, y);
      if (d < 1.2) continue;
      const height = Math.min(top(x, y), top(x, y) - 1.6 + 0.45 * d);
      across.push(v3(x, y, height - 0.12));
    }
    if (across.length < 4) continue;
    part.solid(
      sweep(new THREE.CatmullRomCurve3(across), {
        section: ellipse(0.32),
        segments: 60,
        radial: 6,
      }),
      m.rubber,
    );
  }
  // Rivets of the pins behind, and the marking between two arms
  for (const a of [57, 101, 237, 281]) {
    const [x, y] = polar(web - 4.4, a);
    const rivet = disc(1.7, face - 3, face - 0.7, {
      segments: 18,
      chamfer: 0.4,
    });
    part.solid(rivet.translate(x, y, 0), m.steel);
  }
  part.add(
    arcDecal("BIKE3D", degToRad(180), web - 11, 1, (r) => top(-r, 0), {
      height: 6,
      color: "#9a9da1",
    }),
  );
  // Bright line machined at the edge
  part.solid(
    disc(web - 1.7, face - 2.4, face - 1.42, {
      hole: web - 2.3,
      chamfer: 0,
      segments: 160,
    }),
    m.steel,
  );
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
function addDirectMount(part: Part, m: Materials, { z, web, open }: Rings) {
  const inner = 44;
  // Silver bars: angles of their inner and outer ends, half widths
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
  const silver: Field = (x, y) => {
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
    relief(silver, square(web + 2), {
      top: (x, y) => z + 4 - roundOff(silver(x, y), 0.5),
      bottom: () => z,
      step: 2.2,
      edges: [0.5],
    }),
    m.brushed,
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
        [inner - 2, z + 5.4],
        [22, z + 9],
        [14, z + 9],
      ],
      { segments: 96 },
    ),
    m.crank,
  );
  for (let i = 0; i < 8; i++) {
    const seat = v3(...polar(33, i * 45), z - 5.8);
    addSocketHead(part, seat, INWARD, [3.4, 1.8], [m.steel, m.rubber]);
  }
}

/** Split end of the left arm: from the spindle, half width, place of the bolts */
const EARS = { end: 25, half: 13, bolt: 18.5 };

/** Crank arm along x, on the drive side */
function createArm(
  m: Materials,
  { style }: RoadParts,
  length: number,
  side: number,
): Part {
  const arm = new Part();
  const sram = style === "sram";
  const classic = style === "classic";
  const carbon = sram || style === "campagnolo";
  const end = classic ? 15 : 18.5;
  const hub = classic ? 20 : carbon ? 25 : 21;
  /** Split and tightened on the spindle by two bolts */
  const clamped = side < 0 && !carbon;
  const body = classic
    ? bar([0, 0], [length, 0], 17, end)
    : bar([0, 0], [length, 0], carbon ? 19.5 : 20, end);
  const ears = convex([
    [-EARS.end, -EARS.half],
    [0, -EARS.half],
    [0, EARS.half],
    [-EARS.end, EARS.half],
  ]);
  const outline: Field = (x, y) => {
    const d = blend(body(x, y), hub - Math.hypot(x, y), 14);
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
  const outer = (x: number) =>
    lerp(HUB_FACE, PEDAL_FACE, smoothstep(x, 5, length * 0.75));
  const top: Field = (x, y) => {
    const d = outline(x, y);
    const z = outer(x);
    if (classic) return z - roundOff(d, 7) - 0.0045 * y * y;
    // Wide chamfers along the arm
    const chamfer = Math.max(0, (carbon ? 4 : 5) - d) * (carbon ? 0.45 : 0.35);
    return z - chamfer - roundOff(d, 2.4);
  };
  const bottom: Field = (x, y) =>
    lerp(
      HUB_FACE - (clamped ? 18.5 : 15),
      PEDAL_FACE - 12.5,
      smoothstep(x, 20, 75),
    ) + roundOff(outline(x, y), 3);
  arm.solid(
    // A row of the mesh is in the slit
    relief(inside, [-27, -27, length + end + 2, 27], {
      top,
      bottom,
      edges: classic ? [2, 7] : [0.9, 2.4, carbon ? 4 : 5],
    }),
    classic ? m.polished : sram ? m.bareCarbon : carbon ? m.carbon : m.crank,
  );
  if (!classic && !sram) {
    // Name along the arm, read from the spindle to the pedal
    arm.add(
      decal(
        "BIKE3D",
        (x, y) => {
          return v3(78 + x, y, outer(78 + x) + 0.12);
        },
        { height: 17, color: "#8d9095", font: "italic 800 $px sans-serif" },
      ),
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
    addSocketHead(arm, seat, OUTWARD, [8.4, 2.6], [m.steel, m.rubber]);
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
