import * as THREE from "three";
import {
  type BikeGeometry,
  type GeometryParams,
  along,
  distance,
} from "../../geometry.ts";
import {
  type Cut,
  type Surface,
  Tube,
  type TubeOptions,
  blend,
} from "../road/blend.ts";
import type { Skins } from "../road/skins.ts";
import {
  type Solid,
  carve,
  melt,
  polygonField,
  sculpt,
  slab,
} from "../sculpt.ts";
import { at, curveThrough, splined, v3 } from "../shapes.ts";

/*
 * Carbon frame and fork of the Look 875 Madison RS, measured on photos of its
 * sizes S and M: long to compute, see skin-maker.ts
 */

const LATERAL = v3(0, 0, 1);
/** Half length of the bottom bracket shell, and its radius */
const SHELL_Z = 34;
export const SHELL_RADIUS = 23.5;
/** Half depth of the down tube, and how much it is above the bottom bracket */
export const DOWN_TUBE = 35;
const DOWN_TUBE_SHIFT = 12;
/** Middle of the dropouts */
export const DROPOUT_Z = 61.5;
/** The top tube starts and ends that far below the seat tube and head tube */
const TOP_TUBE_SEAT = 68;
const TOP_TUBE_HEAD = 32;

/** The seat tube of the photos is slacker than its published angle, radians */
const SEAT_SLACK = 0.015;

/** Geometry of the drawn frame: its seat tube turned around its lower end */
export function lookGeometry(p: GeometryParams, g: BikeGeometry): BikeGeometry {
  const angle = Math.atan2(g.seatAxis.y, g.seatAxis.x) + SEAT_SLACK;
  const seatAxis = { x: Math.cos(angle), y: Math.sin(angle) };
  return { ...g, seatAxis, j: along(g.bb, seatAxis, p.seattubeCT) };
}

/** Straight line which a tube follows: origin, direction and direction above */
export function downTubeLine(g: BikeGeometry) {
  const end = along(g.s, g.steerAxis, g.headTubeLength / 2);
  // The axis is shifted, square to itself
  const length = distance(g.bb, end);
  const lean = Math.asin(DOWN_TUBE_SHIFT / length);
  const angle = Math.atan2(end.y - g.bb.y, end.x - g.bb.x) - lean;
  const dir = { x: Math.cos(angle), y: Math.sin(angle) };
  const up = { x: -dir.y, y: dir.x };
  const start = along(g.bb, up, DOWN_TUBE_SHIFT);
  return { start, dir, up, length: length * Math.cos(lean) };
}

/** Radius of the wheel, and what stays free around the tire */
const tireRoom = (g: BikeGeometry) => g.wheelRadius + 10;

interface TubeShape {
  curve: THREE.Curve<THREE.Vector3>;
  options: TubeOptions & {
    width: (t: number) => number;
    up: (t: number) => number;
  };
}

/** Where the stays leave the track ends, from the front axle and along them */
const CHAIN_STAY_JOINT = 46;
const SEAT_STAY_JOINT = 38;

/** Half width of the plate between the seat stays, from its lower edge */
const webWidth = (d: number, length: number) =>
  THREE.MathUtils.mapLinear(d, -90, length, 36, 11);

const webStart = (g: BikeGeometry, length: number) =>
  Math.min(tireRoom(g), length - 45);

/** Both stays of a side, from the track ends; start, dir: of the seat stay */
function stayLines(g: BikeGeometry, travel: number) {
  /** From the axle at the front of the track ends */
  const rear = (x: number, y: number, z: number) => v3(travel + x, y, z);
  /** From the bottom bracket */
  const front = (x: number, y: number, z: number) =>
    v3(g.bb.x + x, g.bb.y + y, z);
  const curve = (side: number, points: THREE.Vector3[]) =>
    curveThrough(points.map((p) => p.setZ(side * p.z)));
  // Tall blades: around the tire, inside of the chainring, then outside of
  // the sprocket
  const chain = (side: number): TubeShape => ({
    curve: curve(side, [
      rear(-4, -18, DROPOUT_Z - 0.6),
      rear(16, -20.5, 60),
      rear(48, -24, 57),
      rear(118, -29.5, 46.5),
      front(-190, 17, 35),
      front(-117, 11.8, 28.6),
      front(-60, 6, 25.5),
      front(-6, 1, 20),
    ]),
    options: {
      side: LATERAL,
      width: splined(
        [0, 4],
        [0.06, 5.8],
        [0.1, 6.5],
        [0.3, 7],
        [0.85, 7],
        [1, 8],
      ),
      up: splined([0, 6.5], [0.06, 9.8], [0.14, 13], [0.7, 20], [1, 22]),
      exponent: 3.2,
      fillet: 14,
      segments: 30,
      radial: 40,
      samples: 120,
    },
  });
  const start = { x: travel - 17, y: 13 };
  const seatPoint = along(g.bb, g.seatAxis, distance(g.bb, g.j) - 121);
  const length = distance(start, seatPoint);
  const dir = {
    x: (seatPoint.x - start.x) / length,
    y: (seatPoint.y - start.y) / length,
  };
  const over = webStart(g, length);
  const web = (d: number) => webWidth(d - over, length - over);
  const seat = (side: number): TubeShape => ({
    curve: curve(
      side,
      (
        [
          [3, DROPOUT_Z - 0.2],
          [34, 59.4],
          [120, 50],
          [over - 90, web(over - 90)],
          [over - 28, web(over - 28)],
          [over + 8, web(over + 8)],
          [length, web(length)],
        ] as const
      ).map(([d, z]) => at(along(start, dir, d), z)),
    ),
    options: {
      side: LATERAL,
      width: splined(
        [0, 4],
        [0.03, 4.8],
        [0.07, 6.2],
        [0.14, 6.3],
        [0.6, 6.6],
        [1, 7],
      ),
      up: splined([0, 13.5], [0.08, 13], [0.5, 13.4], [0.85, 15.5], [1, 15]),
      exponent: 2.7,
      fillet: 13,
      segments: 30,
      radial: 40,
      samples: 120,
    },
  });
  return { chain, seat, start, dir, length };
}

/** End of a curve */
class CurveEnd extends THREE.Curve<THREE.Vector3> {
  private readonly whole: THREE.Curve<THREE.Vector3>;
  private readonly from: number;

  constructor(whole: THREE.Curve<THREE.Vector3>, from: number) {
    super();
    this.whole = whole;
    this.from = from;
  }

  override getPoint(t: number, target = v3()): THREE.Vector3 {
    return this.whole.getPointAt(this.from + (1 - this.from) * t, target);
  }
}

/** The tube without its start, up to where a condition becomes true */
function tubeFrom(
  { curve, options }: TubeShape,
  isAfter: (p: THREE.Vector3) => boolean,
): Tube {
  let [from, after] = [0, 1];
  for (let i = 0; i < 16; i++) {
    const middle = (from + after) / 2;
    if (isAfter(curve.getPointAt(middle))) after = middle;
    else from = middle;
  }
  const whole = (t: number) => from + (1 - from) * t;
  return new Tube(new CurveEnd(curve, from), {
    ...options,
    // Hidden in the track end
    open: [true, false],
    width: (t) => options.width(whole(t)),
    up: (t) => options.up(whole(t)),
  });
}

/** Track ends: from their front to the open end, behind the axle at the rear */
export const SLOT_BEHIND = 8;
/** Half heights of the slot, and of the steel plates around it */
export const SLOT = 5.2;
export const PLATE = 14.2;

/** Slope of a distance, as wide as for the normals of blend.ts */
function gradient(solid: Solid, x: number, y: number, z: number) {
  const e = 2;
  const a = solid(x + e, y - e, z - e);
  const b = solid(x - e, y - e, z + e);
  const c = solid(x - e, y + e, z - e);
  const d = solid(x + e, y + e, z + e);
  return v3(a - b - c + d, d + c - a - b, b + d - a - c).normalize();
}

/** The track ends go on that far over the start of the tubes, and above them */
const OVERLAP = 8;
const COVER = 0.05;

/**
 * Right track end: a carbon plate around the steel ones, which the stays melt
 * into. It covers the start of their tubes.
 */
function trackEnd(g: BikeGeometry, travel: number): THREE.BufferGeometry {
  const { chain, seat, start, dir } = stayLines(g, travel);
  const chainStay = new Tube(chain(1).curve, chain(1).options);
  const seatStay = new Tube(seat(1).curve, seat(1).options);
  const stays = melt(
    6,
    (x, y, z) => seatStay.distance(x, y, z) - COVER,
    (x, y, z) => chainStay.distance(x, y, z) - COVER,
  );
  // Sweeps up to the back of the seat stay
  const edge = 1.5;
  const rear = edge - SLOT_BEHIND;
  const joint = Math.max(travel - 17, rear + 6);
  const sweep = [
    [0, 14.8],
    [0.25, 15.6],
    [0.48, 18],
    [0.7, 21.5],
    [0.88, 26.5],
    [1, 29],
  ].map(([k, y]): [number, number] => [rear + k * (joint - rear), y]);
  const front = (
    [
      [6, 25],
      [6.5, 20],
      [11, 14.5],
      [15.5, 7],
      [16.5, -4],
      [19, -8.5],
      [21, -11.5],
      [26, -17],
      [26, -25],
      [4, -25.5],
    ] as const
  ).map(([x, y]): [number, number] => [travel + x, y]);
  const outline = polygonField([...sweep, ...front, [rear, -15.2]], edge);
  const plate = slab(outline, DROPOUT_Z - 3.8, DROPOUT_Z + 3.8, 1.4);
  const round = 13;
  const [x0, x1] = [-SLOT_BEHIND - 30, travel + SLOT + 9 - round];
  const h = PLATE - round;
  const steel = polygonField(
    [
      [x0, h],
      [x1, h],
      [x1, -h],
      [x0, -h],
    ],
    round,
  );
  const geometry = sculpt(
    carve(0.8, melt(4, plate, stays), slab(steel, 20, 100, 0.1)),
    [-SLOT_BEHIND - 3, -46, 46, travel + 86, 86, 76],
    1,
  );
  // The tubes go on alone, with the same surface and the same normals
  const position = geometry.getAttribute("position");
  const normal = geometry.getAttribute("normal");
  /** How far a vertex is beyond the start of the tubes */
  const beyond = Array.from({ length: position.count }, (_, i) => {
    const [x, y] = [position.getX(i), position.getY(i)];
    const along = (x - start.x) * dir.x + (y - start.y) * dir.y;
    return Math.max(along - SEAT_STAY_JOINT, x - travel - CHAIN_STAY_JOINT);
  });
  const [tight, wide] = [v3(), v3()];
  beyond.forEach((d, i) => {
    const share = THREE.MathUtils.smoothstep(d, -14, OVERLAP - 3);
    if (share === 0 || d > OVERLAP + 2) return;
    wide.fromBufferAttribute(position, i);
    wide.copy(gradient(stays, wide.x, wide.y, wide.z));
    tight.fromBufferAttribute(normal, i).lerp(wide, share).normalize();
    normal.setXYZ(i, tight.x, tight.y, tight.z);
  });
  const index = Array.from(geometry.index!.array);
  geometry.setIndex(
    index.filter((_, i) => {
      const first = i - (i % 3);
      return index.slice(first, first + 3).every((v) => beyond[v] < OVERLAP);
    }),
  );
  return geometry;
}

/** Adds a mesh and its mirror image on the left to a surface */
function withBothSides(
  { positions, normals, index }: Surface,
  geometry: THREE.BufferGeometry,
): Surface {
  const count = positions.length / 3;
  const added = geometry.getAttribute("position").count;
  const mirrored = (name: string) =>
    Array.from(geometry.getAttribute(name).array, (v, i) =>
      i % 3 === 2 ? -v : v,
    );
  const join = (before: Float32Array, name: string) =>
    Float32Array.from([
      ...before,
      ...geometry.getAttribute(name).array,
      ...mirrored(name),
    ]);
  const right = Array.from(geometry.index!.array, (i) => count + i);
  const left = right.map((_, i) => {
    // The other way around
    const k = i % 3;
    return right[k === 0 ? i : k === 1 ? i + 1 : i - 1] + added;
  });
  return {
    positions: join(positions, "position"),
    normals: join(normals, "normal"),
    index: Uint32Array.from([...index, ...right, ...left]),
  };
}

/**
 * travel: from the origin, where the axle is at the rear of the track ends, to
 * where it is at their front
 */
function frameTubes(g: BikeGeometry, travel: number): Tube[] {
  const { headTubeLength } = g;
  const head = new Tube(curveThrough([at(g.s), at(g.h)]), {
    side: LATERAL,
    width: splined([0, 19.5], [1, 22.5]),
    up: splined([0, 20.5], [1, 23]),
    exponent: 2.15,
    fillet: 15,
    open: [true, true],
    segments: 16,
    radial: 44,
  });
  const line = downTubeLine(g);
  const down = new Tube(
    curveThrough([
      at(line.start),
      // Both corners of its end stay inside of the head tube
      at(along(line.start, line.dir, line.length - 3)),
    ]),
    {
      side: LATERAL,
      width: splined([0, 28], [0.18, 24], [0.75, 22], [0.94, 21], [1, 14]),
      up: DOWN_TUBE,
      exponent: 3.4,
      fillet: 40,
      segments: 28,
      radial: 56,
    },
  );
  const topStart = along(g.j, g.seatAxis, -TOP_TUBE_SEAT);
  const headEnd = along(
    g.s,
    g.steerAxis,
    Math.min(TOP_TUBE_HEAD, headTubeLength * 0.4),
  );
  const topEnd = along(headEnd, g.steerNormal, -12);
  const top = new Tube(curveThrough([at(topStart), at(topEnd)]), {
    side: LATERAL,
    width: splined([0, 15], [0.5, 16], [1, 17.5]),
    up: 18.6,
    exponent: 3,
    fillet: 13,
    segments: 16,
    radial: 44,
  });
  const seat = new Tube(curveThrough([at(g.bb), at(g.j)]), {
    side: LATERAL,
    width: splined([0, 26], [0.2, 19], [0.45, 17.5], [1, 17.5]),
    up: splined([0, 16], [0.4, 17.5], [1, 17.5]),
    exponent: 2.1,
    fillet: 40,
    open: [false, true],
    segments: 24,
    radial: 40,
  });
  const shell = new Tube(
    curveThrough([at(g.bb, -SHELL_Z), at(g.bb, SHELL_Z)]),
    {
      side: v3(1, 0, 0),
      width: SHELL_RADIUS,
      up: SHELL_RADIUS,
      fillet: 12,
      open: [true, true],
      segments: 10,
      radial: 44,
    },
  );

  const { chain, seat: seatOf, start, dir, length } = stayLines(g, travel);
  const over = webStart(g, length);
  // A plate closes the blades just above the tire, wherever the wheel is
  const web = new Tube(
    curveThrough([
      at(along(start, dir, over + 12)),
      at(along(start, dir, length)),
    ]),
    {
      side: LATERAL,
      width: (t) => webWidth(12 + t * (length - over - 12), length - over),
      up: 8,
      exponent: 5,
      fillet: 10,
      segments: 26,
      radial: 80,
    },
  );
  // Their rear ends belong to the track ends
  const stays = [1, -1].flatMap((side) => [
    tubeFrom(chain(side), (p) => p.x > travel + CHAIN_STAY_JOINT),
    tubeFrom(seatOf(side), (p) => p.y > start.y + dir.y * SEAT_STAY_JOINT),
  ]);
  return [head, top, down, seat, shell, ...stays, web];
}

/** Straight blades behind the axis at the crown, up to the axle */
function forkTubes(g: BikeGeometry): Tube[] {
  const fromCrown = { x: g.f.x - g.c.x, y: g.f.y - g.c.y };
  const length = fromCrown.x * g.steerAxis.x + fromCrown.y * g.steerAxis.y;
  const offset = fromCrown.x * g.steerNormal.x + fromCrown.y * g.steerNormal.y;
  const position = (d: number, z: number) => {
    const forward = d < 45 ? 0 : (offset + 5) * ((d - 45) / (length - 45)) - 5;
    const shift = d < 45 ? -5 * Math.max(0, (d - 15) / 30) : forward;
    return at(along(along(g.c, g.steerAxis, d), g.steerNormal, shift), z);
  };
  const crown = Math.min(
    15,
    Math.max(6, distance(g.c, g.f) - g.wheelRadius - 19),
  );
  const half: [number, number][] = [
    [length + 13, 55],
    [length - 25, 54.6],
    [length - 90, 51],
    [length * 0.5, 44.6],
    [105, 38.8],
    [62, 35.2],
    [38, 31],
    [21, 21],
  ];
  const curve = curveThrough([
    ...half.map(([d, z]) => position(d, z)),
    position(crown, 0),
    ...half.toReversed().map(([d, z]) => position(d, -z)),
  ]);
  /** A size known by its distance from the crown */
  const sized = (size: (d: number) => number) => {
    const point = v3();
    return (t: number) => {
      curve.getPointAt(Math.min(Math.max(t, 0), 1), point);
      return size(
        (point.x - g.c.x) * g.steerAxis.x + (point.y - g.c.y) * g.steerAxis.y,
      );
    };
  };
  const blades = new Tube(curve, {
    side: v3(g.steerNormal.x, g.steerNormal.y, 0),
    width: sized(
      splined(
        [crown, 21],
        [50, 25.6],
        [85, 25],
        [141, 23],
        [198, 20.7],
        [254, 18.2],
        [length - 50, 15.8],
        [length, 13.4],
        // Round end
        [length + 6, 12],
        [length + 10, 9],
        [length + 13, 4],
      ),
    ),
    up: sized(
      splined([crown, 10], [50, 9.4], [120, 8], [260, 6.6], [length, 5]),
    ),
    exponent: 2.6,
    fillet: 12,
    segments: 110,
    radial: 32,
    // Enough for smooth reflections around the tight curve of the crown
    samples: 220,
  });
  const race = new Tube(
    curveThrough([at(g.c), at(along(g.c, g.steerAxis, 15))]),
    {
      side: LATERAL,
      width: 22.3,
      up: 22.8,
      fillet: 16,
      open: [true, false],
      segments: 10,
      radial: 44,
    },
  );
  return [race, blades];
}

export function computeLookSkins(g: BikeGeometry, travel: number): Skins {
  const up = { x: -g.steerAxis.x, y: -g.steerAxis.y };
  const flat = (
    p: THREE.Vector3,
    normal: THREE.Vector3,
    radius: number,
  ): Cut => ({
    center: p,
    normal,
    radius,
  });
  const upwards = v3(up.x, up.y);
  return {
    frame: withBothSides(
      blend(frameTubes(g, travel), [
        flat(at(g.s), upwards, 32),
        // Just above the crown
        flat(at(g.h), upwards.clone().negate(), 27),
        flat(at(g.j), v3(g.seatAxis.x, g.seatAxis.y), 40),
        flat(at(g.bb, SHELL_Z), v3(0, 0, 1), 40),
        flat(at(g.bb, -SHELL_Z), v3(0, 0, -1), 40),
      ]),
      trackEnd(g, travel),
    ),
    fork: blend(forkTubes(g), [flat(at(g.c), upwards, 50)]),
  };
}
