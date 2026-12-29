import * as THREE from "three";
import {
  type BikeGeometry,
  type Point,
  along,
  distance,
} from "../../geometry.ts";
import { type Cut, Tube, blend } from "../road/blend.ts";
import type { Skins } from "../road/skins.ts";
import {
  type Solid,
  barrel,
  carve,
  melt,
  polygonField,
  slab,
} from "../sculpt.ts";
import { at, curveThrough, splined, v3 } from "../shapes.ts";
import {
  COVER,
  SLOT,
  SLOT_BEHIND,
  type TubeShape,
  mouldTrackEnd,
  tubeFrom,
  withBothSides,
} from "../track-ends.ts";

/*
 * Aluminium and steel frames of real track bikes: tubes welded to each other,
 * whose sizes were measured on photos. Long to compute, see skin-maker.ts
 */

const LATERAL = v3(0, 0, 1);
/** Half length of the bottom bracket shell */
const SHELL_Z = 34;
/** Middle of the track ends */
export const DROPOUT_Z = 61.5;

/** Half size, for a position from 0 to 1 along the tube */
type Size = number | ((t: number) => number);
const sized = (size: Size) => (t: number) =>
  typeof size === "number" ? size : size(t);

interface Section {
  /** Half sizes: sideways, and in the plane of the frame */
  width: Size;
  up: Size;
  /** Of the superellipse, 2: round */
  exponent?: number;
  /** Of its welds */
  fillet?: number;
}

type Pair = [x: number, y: number];

/** Vertical dropouts, from the axle */
export interface Dropout {
  /** The right one has the hanger of the derailleur */
  right: Pair[];
  left: Pair[];
  /** Middle of its eyelet, and direction of the slot */
  eyelet: Pair;
  slot: Pair;
  /** Middle, and half thickness */
  z: number;
  half: number;
}

export interface MetalShape {
  /** From the top to the bottom */
  head: Section;
  /** seat, head: its axis below the top of these tubes; arch: above a line */
  topTube: Section & { seat: number; head: number; arch?: Pair[] };
  /** head: height above the bottom of the head tube, as a part of its length */
  downTube: Section & { head: number };
  seatTube: Section;
  /** Radius of the bottom bracket shell */
  shell: number;
  /**
   * rear: a point of its axis beside the track end, from the axle at the front
   * of the slot; top, behind: its other end, from the axis of the seat tube
   */
  seatStay: Section & {
    rear: Pair;
    seat: number;
    top: number;
    behind: number;
  };
  /** From the track end; tire: room for wider ones */
  chainStay: Section & { rear: Pair; tire?: number };
  trackEnd?: {
    /** Heights of its open end, above and below the axle */
    open: [top: number, bottom: number];
    /** Outline between them, from the axle at the front of the slot */
    outline: Pair[];
    /** Holes through it, from there too */
    windows?: Pair[][];
    /** Half thickness */
    half: number;
    /** Half height of the steel plate in it, 0: only a slot */
    insert: number;
    edge?: number;
    fillet?: number;
  };
  /** Instead of the track ends, for the wider hub of a road bike */
  dropout?: Dropout;
  fork: (g: BikeGeometry) => Tube[];
}

/** The stays leave the track ends that far from the point beside them */
const JOINT = 16;
/** They start that far inside of the track ends */
export const INSIDE = 14;

const between = (a: Point, b: Point): Point => {
  const d = distance(a, b);
  return { x: (b.x - a.x) / d, y: (b.y - a.y) / d };
};

function stays(shape: MetalShape, g: BikeGeometry, travel: number) {
  const { seatStay, chainStay } = shape;
  const from = ([x, y]: Pair): Point => ({ x: travel + x, y });
  const seatRear = from(seatStay.rear);
  const seatEnd = along(
    along(g.j, g.seatAxis, -seatStay.seat),
    { x: -g.seatAxis.y, y: g.seatAxis.x },
    seatStay.behind,
  );
  const seatDir = between(seatRear, seatEnd);
  const chainRear = from(chainStay.rear);
  const chainEnd = { x: g.bb.x - 6, y: g.bb.y + 1 };
  const chainDir = between(chainRear, chainEnd);
  const options = (section: Section): TubeShape["options"] => ({
    side: LATERAL,
    width: sized(section.width),
    up: sized(section.up),
    exponent: section.exponent ?? 2,
    fillet: section.fillet ?? 4,
    segments: 30,
    radial: 36,
    samples: 100,
  });
  const { dropout } = shape;
  const end = dropout?.z ?? DROPOUT_Z;
  const seat = (side: number): TubeShape => ({
    curve: curveThrough([
      at(along(seatRear, seatDir, -INSIDE), side * (end - 0.2)),
      at(seatEnd, side * seatStay.top),
    ]),
    options: options(seatStay),
  });
  // Around the tire, inside of the chainring, then outside of the sprocket
  const wide = chainStay.tire ?? 0;
  const length = distance(chainRear, chainEnd);
  // The cassette is wider than a sprocket
  const road = [
    [-INSIDE, end - 0.2],
    [4, end - 1],
    [60, 66.5],
    [165, 47.5],
    [length - 85, 30.5],
    [length, 21],
  ] as const;
  const chain = (side: number): TubeShape => ({
    curve: curveThrough(
      (dropout
        ? road
        : ([
            [-INSIDE, DROPOUT_Z - 0.6],
            [6, 59.6],
            [36, 56.5],
            [90, 47.5 + 0.4 * wide],
            // No tire there, but the largest chainrings
            [length - 184, 34.8],
            [length - 111, 29.4 + wide],
            [length - 54, 25.8 + 0.5 * wide],
            [length, 20],
          ] as const)
      ).map(([d, z]) => at(along(chainRear, chainDir, d), side * z)),
    ),
    options: options(chainStay),
  });
  return { chain, seat, chainRear, chainDir, seatRear, seatDir };
}

/** The stays with their start, which is in the track ends */
export function wholeStays(shape: MetalShape, g: BikeGeometry, travel: number) {
  const { chain, seat } = stays(shape, g, travel);
  const whole = ({ curve, options }: TubeShape) => new Tube(curve, options);
  return {
    chainStays: [1, -1].map((side) => whole(chain(side))),
    seatStays: [1, -1].map((side) => whole(seat(side))),
  };
}

/** Right chain stay of a road frame, from its dropout */
export function chainStayOf(shape: MetalShape, g: BikeGeometry): Tube {
  const { curve, options } = stays(shape, g, 0).chain(1);
  return new Tube(curve, options);
}

/** How far a point is from another one along a direction */
const ahead = (from: Point, dir: Point, x: number, y: number) =>
  (x - from.x) * dir.x + (y - from.y) * dir.y;

/** The start of both stays */
const startOf = (tubes: Tube[], fillet: number): Solid =>
  melt(
    fillet,
    ...tubes.map(
      (tube) => (x: number, y: number, z: number) =>
        tube.distance(x, y, z) - COVER,
    ),
  );

/** Dropout of a road bike, on the right even for the shape of the left one */
function dropoutPlate(
  shape: MetalShape,
  g: BikeGeometry,
  { eyelet, slot, z, half, ...sides }: Dropout,
  side: "right" | "left",
): THREE.BufferGeometry {
  const { chain, seat, chainRear, chainDir, seatRear, seatDir } = stays(
    shape,
    g,
    0,
  );
  const both = startOf(
    [seat(1), chain(1)].map((s) => new Tube(s.curve, s.options)),
    3,
  );
  const outline = sides[side];
  const [ex, ey] = eyelet;
  const [z0, z1] = [z - half, z + half];
  const plate = melt(
    2,
    slab(polygonField(outline, 2), z0, z1, 1),
    barrel([ex, ey, z0], [ex, ey, z1], 5.4, 1),
  );
  const [dx, dy] = slot;
  const open = polygonField(
    (
      [
        [0, SLOT],
        [40, SLOT],
        [40, -SLOT],
        [0, -SLOT],
      ] as const
    ).map(([a, b]): Pair => [a * dx - b * dy, a * dy + b * dx]),
    0.1,
  );
  const ys = outline.map(([, y]) => y);
  return mouldTrackEnd({
    solid: carve(
      0.7,
      melt(3, plate, both),
      slab(open, 20, 100, 0.1),
      barrel([0, 0, 20], [0, 0, 100], SLOT, 0.1),
      barrel([ex, ey, 20], [ex, ey, 100], 2.4, 0.1),
    ),
    stays: both,
    beyond: (x, y) =>
      Math.max(
        ahead(seatRear, seatDir, x, y),
        ahead(chainRear, chainDir, x, y),
      ) - JOINT,
    bounds: [
      ex - 9,
      Math.min(...ys, chainRear.y - 20) - 4,
      z - 16,
      chainRear.x + JOINT + 16,
      seatRear.y + 34,
      z + 16,
    ],
  });
}

/** Right track end: a plate welded to the stays */
function trackEnd(
  shape: MetalShape,
  g: BikeGeometry,
  travel: number,
): THREE.BufferGeometry {
  const { chain, seat, chainRear, chainDir, seatRear, seatDir } = stays(
    shape,
    g,
    travel,
  );
  const tubes = [seat(1), chain(1)].map((s) => new Tube(s.curve, s.options));
  const {
    open,
    outline,
    half,
    insert,
    edge = 1.5,
    fillet = 3,
    windows = [],
  } = shape.trackEnd!;
  const both = startOf(tubes, fillet);
  const rear = edge - SLOT_BEHIND;
  const field = polygonField(
    [
      [rear, open[0] - edge],
      ...outline.map(([x, y]): Pair => [travel + x, y]),
      [rear, open[1] + edge],
    ],
    edge,
  );
  const plate = slab(field, DROPOUT_Z - half, DROPOUT_Z + half, 1.2);
  // The slot, or the place of the plate which has it
  const h = insert || SLOT;
  const round = insert ? insert - 1.2 : SLOT;
  const [x0, x1] = [
    -SLOT_BEHIND - 30,
    travel + SLOT + (insert ? 9 : 0) - round,
  ];
  const hole = polygonField(
    [
      [x0, h - round],
      [x1, h - round],
      [x1, round - h - (h === round ? 0.01 : 0)],
      [x0, round - h - (h === round ? 0.01 : 0)],
    ],
    round,
  );
  const xs = outline.map(([x]) => x);
  return mouldTrackEnd({
    solid: carve(
      0.7,
      melt(fillet, plate, both),
      slab(hole, 20, 100, 0.1),
      ...windows.map((points) =>
        slab(
          polygonField(
            points.map(([x, y]): Pair => [travel + x, y]),
            1,
          ),
          20,
          100,
          0.1,
        ),
      ),
    ),
    stays: both,
    beyond: (x, y) =>
      Math.max(
        ahead(seatRear, seatDir, x, y),
        ahead(chainRear, chainDir, x, y),
      ) - JOINT,
    bounds: [
      -SLOT_BEHIND - 3,
      -46,
      44,
      travel + Math.max(...xs, chainRear.x - travel + JOINT + 12) + 6,
      seatRear.y + 44,
      74,
    ],
  });
}

/** Tubes of the frame, by name; travel: see lookSkins */
export function metalTubes(shape: MetalShape, g: BikeGeometry, travel: number) {
  const tube = (
    points: THREE.Vector3[],
    section: Section,
    options: Partial<ConstructorParameters<typeof Tube>[1]> = {},
  ) =>
    new Tube(curveThrough(points), {
      side: LATERAL,
      width: section.width,
      up: section.up,
      exponent: section.exponent ?? 2,
      fillet: section.fillet ?? 4,
      segments: 24,
      radial: 48,
      ...options,
    });
  const { topTube, downTube } = shape;
  const head = tube([at(g.s), at(g.h)], shape.head, {
    open: [true, true],
    segments: 16,
  });
  const seat = tube([at(g.bb), at(g.j)], shape.seatTube, {
    open: [false, true],
  });
  const topStart = along(g.j, g.seatAxis, -topTube.seat);
  const topEnd = along(
    g.s,
    g.steerAxis,
    Math.min(topTube.head, 0.45 * g.headTubeLength),
  );
  const arch = topTube.arch && splined(...topTube.arch);
  const above = between(topStart, topEnd);
  const top = tube(
    arch
      ? Array.from({ length: 13 }, (_, i) => {
          const t = i / 12;
          const p = along(topStart, above, t * distance(topStart, topEnd));
          return at(along(p, { x: -above.y, y: above.x }, arch(t)));
        })
      : [at(topStart), at(topEnd)],
    topTube,
    { samples: 60 },
  );
  const downEnd = along(
    g.h,
    g.steerAxis,
    -downTube.head * Math.max(g.headTubeLength, 0),
  );
  const down = tube([at(g.bb), at(downEnd)], downTube, { radial: 56 });
  const shell = new Tube(
    curveThrough([at(g.bb, -SHELL_Z), at(g.bb, SHELL_Z)]),
    {
      side: v3(1, 0, 0),
      width: shape.shell,
      up: shape.shell,
      fillet: 5,
      open: [true, true],
      segments: 10,
      radial: 44,
    },
  );
  const {
    chain,
    seat: seatStay,
    chainRear,
    chainDir,
    seatRear,
    seatDir,
  } = stays(shape, g, travel);
  // Their rear ends belong to the track ends
  const [chainStays, seatStays] = [
    [chain, chainRear, chainDir] as const,
    [seatStay, seatRear, seatDir] as const,
  ].map(([stay, from, dir]) =>
    [1, -1].map((side) =>
      tubeFrom(stay(side), (p) => ahead(from, dir, p.x, p.y) > JOINT),
    ),
  );
  return { head, seat, top, down, shell, chainStays, seatStays };
}

/**
 * travel: from the origin, where the axle is at the rear of the track ends, to
 * where it is at their front
 */
export function computeMetalSkins(
  shape: MetalShape,
  g: BikeGeometry,
  travel: number,
): Skins {
  const { chainStays, seatStays, ...others } = metalTubes(shape, g, travel);
  const up = v3(-g.steerAxis.x, -g.steerAxis.y);
  const flat = (
    p: Point,
    normal: THREE.Vector3,
    radius: number,
    z = 0,
  ): Cut => ({ center: at(p, z), normal, radius });
  const round = others.head.halfSize + 4;
  const { dropout } = shape;
  const [right, left] = dropout
    ? (["right", "left"] as const).map((side) =>
        dropoutPlate(shape, g, dropout, side),
      )
    : [trackEnd(shape, g, travel)];
  return {
    frame: withBothSides(
      blend(
        [...Object.values(others), ...chainStays, ...seatStays],
        [
          flat(g.s, up, round),
          flat(g.h, up.clone().negate(), round),
          flat(g.j, v3(g.seatAxis.x, g.seatAxis.y), others.seat.halfSize + 8),
          flat(g.bb, v3(0, 0, 1), shape.shell + 14, SHELL_Z),
          flat(g.bb, v3(0, 0, -1), shape.shell + 14, -SHELL_Z),
        ],
      ),
      right,
      left,
    ),
    fork: blend(shape.fork(g), [flat(g.c, up, 50)]),
  };
}
