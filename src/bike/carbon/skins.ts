import type * as THREE from "three";
import {
  along,
  distance,
  headTubeTop,
  type BikeGeometry,
  type Point,
} from "../../geometry.ts";
import {
  type Cut,
  type Hole,
  Tube,
  type TubeOptions,
  blend,
} from "../road/blend.ts";
import type { SeatSection } from "../road/hanger.ts";
import { FRONT_ROTOR_Z, REAR_ROTOR_Z } from "../road/rotors.ts";
import {
  FRONT_BOLT_Z,
  LATERAL,
  REAR_BOLT_Z,
  type Skins,
  bladeMount,
  endAt,
  facesAt,
  mountCut,
  mountDirection,
  stayMount,
  unit,
} from "../road/skins.ts";
import { at, curveThrough, splined, v3 } from "../shapes.ts";

/* Real carbon frames: the edges of their tubes are measured on side views */

/**
 * Edges of a tube across a line of the geometry: part of its length, then mm on
 * its left when going along it, on its right, and half width
 */
export type Edge = [t: number, left: number, right: number, width: number];

export interface Profile {
  edges: Edge[];
  /** Of the superellipse, 2: ellipse */
  exponent?: number;
  fillet: number;
}

/** z: distance to the middle of the bike, with the distance from the axle */
export interface StayProfile extends Profile {
  z: (length: number) => [d: number, z: number][];
}

export interface CarbonShape {
  /** Downwards, left: front */
  head: Profile;
  /** From the bottom bracket, left: above */
  down: Profile;
  /** From the seat tube, left: above */
  top: Profile;
  /** Upwards, left: rear */
  seat: Profile;
  shell: { radius: number; fillet: number };
  /** From the rear axle, left: above */
  chainStays: StayProfile;
  /** Where they meet the seat tube: part of its length, and mm behind it */
  seatStays: StayProfile & { joint: [t: number, back: number] };
  /**
   * From the crown to the front axle, left: front; width: half thickness of the
   * blades; z: from the crown, for their length
   */
  fork: Profile & {
    z: (length: number) => [d: number, z: number][];
    /** From the crown down to its arch, over the tire */
    arch: number;
    /** Below the head tube, with the same edges as it */
    race: Profile;
  };
}

/** Around the cassette, the chainrings and the tire */
export const CHAIN_STAY_Z: StayProfile["z"] = (length) => [
  [11, 75],
  [30, 74],
  [95, 66],
  [200, 47],
  [length - 85, 30],
  [length - 10, 26],
];

/** Outside of the rear caliper */
export const SEAT_STAY_Z: StayProfile["z"] = (length) => [
  [11, 75],
  [35, 74],
  [110, 72],
  [230, 45],
  [Math.min(331, length - 35), 29.5],
  [length, 9],
];

export const BLADE_Z: CarbonShape["fork"]["z"] = (length) => [
  [26, 21],
  [48, 31.5],
  [85, 37],
  [length * 0.5, 44],
  [length - 100, 52],
  [length - 40, 54.5],
  [length - 10, 56],
];

/** The head tube is too short for its top to be cut flat */
const isShort = (headLength: number) => headLength < 95;

const STATIONS = 24;
/** Between the head tube and the fork, mm */
export const GAP = 0.9;

/** Tube between the edges measured across a line */
function edged(
  from: Point,
  to: Point,
  { edges, exponent, fillet }: Profile,
  options: Partial<TubeOptions> & {
    /** z along the line, in mm */
    z?: (d: number) => number;
    /** Most on its left */
    room?: (p: Point) => number;
  } = {},
): Tube {
  const { z = () => 0, room, ...rest } = options;
  const length = distance(from, to);
  const dir = unit(from, to);
  const normal = { x: -dir.y, y: dir.x };
  const [start, end] = [edges[0][0], edges[edges.length - 1][0]];
  const [left, right, width] = [1, 2, 3].map((k) =>
    splined(...edges.map((e): [number, number] => [e[0], e[k]])),
  );
  const points: THREE.Vector3[] = [];
  const sizes: { half: [number, number][]; width: [number, number][] } = {
    half: [],
    width: [],
  };
  for (let i = 0; i <= STATIONS; i++) {
    const t = start + ((end - start) * i) / STATIONS;
    const p = along(from, dir, t * length);
    const b = right(t);
    const a = Math.max(Math.min(left(t), room?.(p) ?? Infinity), 4 - b);
    points.push(at(along(p, normal, (a - b) / 2), z(t * length)));
    sizes.half.push([i / STATIONS, (a + b) / 2]);
    sizes.width.push([i / STATIONS, width(t)]);
  }
  return new Tube(curveThrough(points), {
    side: LATERAL,
    width: splined(...sizes.width),
    up: splined(...sizes.half),
    exponent,
    fillet,
    segments: 28,
    radial: 32,
    samples: 48,
    ...rest,
  });
}

/** Hollowed out when the wheel is close: most behind the seat tube there */
const seatRoom = (g: BikeGeometry) => (p: Point) =>
  distance(p, g.r) - g.wheelRadius - 6;

/** Seat tube around a height above the bottom bracket, for what is fixed on it */
export function seatSection(
  { seat: { edges, exponent = 2 } }: CarbonShape,
  g: BikeGeometry,
  height: number,
): SeatSection {
  const length = distance(g.bb, g.j);
  const [left, right, width] = [1, 2, 3].map((k) =>
    splined(...edges.map((e): [number, number] => [e[0], e[k]])),
  );
  const t = height / length;
  const front = right(t);
  const room = seatRoom(g)(along(g.bb, g.seatAxis, height));
  return {
    front,
    rear: Math.max(Math.min(left(t), room), 4 - front),
    width: width(t),
    exponent,
    taper: (width(t - 10 / length) - width(t + 10 / length)) / 20,
  };
}

/** Tubes of the frame, in the order of their fillets */
export function carbonFrame(shape: CarbonShape, g: BikeGeometry) {
  const top = headTubeTop(g);
  const headLength = distance(top, g.c);
  // The lower bearing is in the frame, which goes down to the fork
  const head = edged(top, g.c, shape.head, {
    open: [!isShort(headLength), true],
    radial: 44,
  });
  const down = edged(g.bb, g.h, shape.down, { radial: 40 });
  const topTube = edged(g.j, top, shape.top, { radial: 36 });
  const seat = edged(g.bb, g.j, shape.seat, {
    open: [false, true],
    radial: 36,
    room: seatRoom(g),
  });
  const { radius } = shape.shell;
  const shell = new Tube(curveThrough([at(g.bb, -40), at(g.bb, 40)]), {
    side: v3(1, 0, 0),
    width: radius,
    up: radius,
    fillet: shape.shell.fillet,
    open: [true, true],
    segments: 10,
    radial: 40,
  });

  const { joint } = shape.seatStays;
  const seatLength = distance(g.bb, g.j);
  // Above the tire
  const h = g.bb.x * g.seatAxis.x + g.bb.y * g.seatAxis.y;
  const reach = (g.wheelRadius + 30) ** 2 - distance(g.r, g.bb) ** 2;
  const clear = Math.sqrt(Math.max(0, h ** 2 + reach)) - h;
  const height = Math.min(
    Math.max(seatLength * joint[0], clear),
    seatLength - 25,
  );
  const stayTop = along(
    along(g.bb, g.seatAxis, height),
    { x: -g.seatAxis.y, y: g.seatAxis.x },
    joint[1],
  );
  const stays = [1, -1].flatMap((side) =>
    [
      { end: g.bb, profile: shape.chainStays },
      { end: stayTop, profile: shape.seatStays },
    ].map(({ end, profile }) => {
      const across = splined(...profile.z(distance(g.r, end)));
      return edged(g.r, end, profile, {
        z: (d) => side * across(d),
        segments: 24,
        radial: 24,
      });
    }),
  );
  const dropouts = [1, -1].map(
    (side) =>
      new Tube(curveThrough([at(g.r, side * 71), at(g.r, side * 82)]), {
        side: v3(1, 0, 0),
        width: 13.5,
        up: 13.5,
        fillet: 9,
        open: [false, true],
        segments: 3,
        radial: 32,
      }),
  );
  const { edges: stayEdges } = shape.chainStays;
  const below = splined(
    ...stayEdges.map((e): [number, number] => [e[0], e[2]]),
  );
  const mount = stayMount(g, (d) => below(d / distance(g.r, g.bb)));
  return {
    all: [head, down, topTube, seat, shell, ...stays, ...dropouts, mount],
    head,
    down,
    top: topTube,
    seat,
    chainStay: stays[0],
    seatStay: stays[1],
    stayTop,
    /** With the seat of the caliper */
    leftStay: [stays[2], mount],
  };
}

/** Skin of the fork */
export function carbonFork({ fork }: CarbonShape, g: BikeGeometry) {
  const length = distance(g.c, g.f);
  const dir = unit(g.c, g.f);
  const normal = { x: -dir.y, y: dir.x };
  const { edges, exponent, fillet, race } = fork;
  const [front, rear, thickness] = [1, 2, 3].map((k) =>
    splined(...edges.map((e): [number, number] => [e[0] * length, e[k]])),
  );
  const middle = (d: number, z: number) =>
    at(along(along(g.c, dir, d), normal, (front(d) - rear(d)) / 2), z);
  // As close to the tire as it can be, when the fork is short
  const arch = Math.min(fork.arch, Math.max(6, length - g.wheelRadius - 15));
  const half = fork.z(length).map(([d, z]) => ({ d, z }));
  const points = [
    ...half.toReversed().map(({ d, z }) => middle(d, z)),
    middle(arch, 0),
    ...half.map(({ d, z }) => middle(d, -z)),
  ];
  const curve = curveThrough(points);
  // The sizes are given with the distance from the crown
  const distances = Array.from({ length: 65 }, (_, i): [number, number] => {
    const p = curve.getPointAt(i / 64);
    return [i / 64, (p.x - g.c.x) * dir.x + (p.y - g.c.y) * dir.y];
  });
  const down = splined(...distances);
  const blades = new Tube(curve, {
    side: v3(g.steerNormal.x, g.steerNormal.y, 0),
    width: (t) => (front(down(t)) + rear(down(t))) / 2,
    up: (t) => thickness(down(t)),
    exponent,
    fillet,
    segments: 76,
    radial: 28,
    // Enough for smooth reflections around the tight curve of the crown
    samples: 180,
  });
  const crown = edged(g.c, along(g.c, g.steerAxis, 100), race, {
    open: [true, false],
    segments: 14,
    radial: 48,
  });
  const dropouts = [1, -1].map(
    (side) =>
      new Tube(curveThrough([at(g.f, side * 50), at(g.f, side * 64)]), {
        side: v3(1, 0, 0),
        width: 12.5,
        up: 12.5,
        fillet: 9,
        open: [false, true],
        segments: 3,
        radial: 32,
      }),
  );
  const mountDir = mountDirection(g, blades);
  const mount = bladeMount(g, mountDir);
  return {
    all: [crown, blades, ...dropouts, mount],
    blades,
    /** With the seat of the caliper */
    leftBlade: [blades, mount],
    middle,
    length,
    mountDir,
  };
}

/** Flat end of the head tube, but not of the other tubes */
const headEnd = (
  end: Point,
  g: BikeGeometry,
  axis: Point,
  [, front, rear]: Edge,
): Cut =>
  endAt(
    along(end, g.steerNormal, (front - rear) / 2),
    axis,
    // Beyond the head tube, for what trimmed() leaves of the fillets
    (front + rear) / 2 + 6,
  );

/**
 * The fillet between the head tube and another tube goes on beyond the flat end
 * of the head tube: behind it, nothing goes over this end and the tube alone.
 * from: start of the tube, which ends near the end of the head tube; outer: its
 * edge on the side of this end, 1: left, -1: right.
 */
function trimmed(
  end: Point,
  g: BikeGeometry,
  axis: Point,
  headEdge: Edge,
  [from, to]: [from: Point, to: Point],
  { edges }: Profile,
  outer: 1 | -1,
): Hole {
  const { center, radius } = headEnd(end, g, axis, headEdge);
  const middle = at(end);
  const length = distance(from, to);
  const dir = unit(from, to);
  const height = splined(
    ...edges.map((e): [number, number] => [e[0], e[outer > 0 ? 1 : 2]]),
  );
  // The down tube is steeper than the top tube
  const slope = outer > 0 ? 0.5 : 1;
  return {
    edge: 2,
    mayReach: (p, d) => p.distanceTo(middle) < 110 + d,
    distance: (x, y, z) => {
      const [dx, dy] = [x - center.x, y - center.y];
      const beyond = dx * axis.x + dy * axis.y;
      const around = Math.hypot(dx - beyond * axis.x, dy - beyond * axis.y, z);
      const ahead = dx * g.steerNormal.x + dy * g.steerNormal.y;
      const [px, py] = [x - from.x, y - from.y];
      const t = (px * dir.x + py * dir.y) / length;
      const over = outer * (py * dir.x - px * dir.y) - height(t);
      return Math.max(
        // Just inside, for the flat end to have a clean edge
        -beyond - 0.15,
        Math.min(
          // Vanishes along the tube
          0.4 + 0.03 * around - over,
          // The flat end goes on a little, then up to the tube
          slope * (around - radius - 1.5) - beyond,
        ),
        radius - 4 - around,
        ahead + 5,
      );
    },
  };
}

export function computeCarbonSkins(shape: CarbonShape, g: BikeGeometry): Skins {
  const top = headTubeTop(g);
  const up = { x: -g.steerAxis.x, y: -g.steerAxis.y };
  const short = isShort(distance(top, g.c));
  const fork = carbonFork(shape, g);
  const headEdges = shape.head.edges;
  return {
    frame: blend(
      carbonFrame(shape, g).all,
      [
        ...(short ? [] : [headEnd(top, g, up, headEdges[0])]),
        headEnd(g.c, g, g.steerAxis, headEdges[headEdges.length - 1]),
        endAt(g.j, g.seatAxis, 48),
        ...facesAt(g.bb, 40, 45),
        ...facesAt(g.r, 82, 32),
      ],
      [
        ...(short
          ? [
              new Tube(curveThrough([at(top), at(along(top, up, 45))]), {
                side: LATERAL,
                width: 36,
                up: 60,
                fillet: 1,
              }),
            ]
          : []),
        ...(short
          ? []
          : [trimmed(top, g, up, headEdges[0], [g.j, top], shape.top, 1)]),
        trimmed(
          g.c,
          g,
          g.steerAxis,
          headEdges[headEdges.length - 1],
          [g.bb, g.h],
          shape.down,
          -1,
        ),
        mountCut(
          g.r,
          unit(g.r, g.bb),
          REAR_ROTOR_Z + REAR_BOLT_Z,
          [45, 91],
          5,
          0.6,
        ),
      ],
    ),
    fork: blend(
      fork.all,
      [endAt(along(g.c, g.steerAxis, GAP), up, 75), ...facesAt(g.f, 64, 32)],
      [
        mountCut(
          g.f,
          fork.mountDir,
          FRONT_ROTOR_Z + FRONT_BOLT_Z,
          [15, 113],
          8,
        ),
      ],
    ),
  };
}
