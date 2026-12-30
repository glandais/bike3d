import type * as THREE from "three";
import {
  along,
  distance,
  headTubeTop,
  type BikeGeometry,
  type Point,
} from "../../geometry.ts";
import { at, curveThrough, splined, v3 } from "../shapes.ts";
import { FRONT_ROTOR_Z, REAR_ROTOR_Z } from "./rotors.ts";
import { type Cut, type Surface, Tube, blend } from "./blend.ts";

export { type Surface, toGeometry } from "./blend.ts";

/* Shapes of the carbon frame and fork: long to compute, see skin-maker.ts */

export const LATERAL = v3(0, 0, 1);

export const unit = (a: Point, b: Point): Point => {
  const d = distance(a, b);
  return { x: (b.x - a.x) / d, y: (b.y - a.y) / d };
};

/** From an axle to the pistons of its brake, along the stay and above it */
export const PISTON: Point = { x: 60, y: 36 };
/** Height of the flat mount of the caliper above the axis of the stay */
export const MOUNT = 13;
/** Bolts of the calipers, from the rotors */
export const REAR_BOLT_Z = -17.5;
export const FRONT_BOLT_Z = -15;

/** Room for the caliper: cuts a flat mount in the stay or the blade */
export function mountCut(
  axle: Point,
  dir: Point,
  z: number,
  [from, to]: [number, number],
  depth: number,
  lift = 0,
): Tube {
  const normal = { x: -dir.y, y: dir.x };
  const end = (d: number) =>
    // The edge which is rounded takes a bit more than the cut
    at(along(along(axle, dir, d), normal, MOUNT + depth + lift), z);
  return new Tube(curveThrough([end(from), end(to)]), {
    side: LATERAL,
    width: 18,
    up: depth,
    exponent: 10,
    fillet: 1,
  });
}

/** Painted surfaces of a bike */
export interface Skins {
  frame: Surface;
  fork: Surface;
}

export function computeSkins(g: BikeGeometry): Skins {
  const top = headTubeTop(g);
  const up = { x: -g.steerAxis.x, y: -g.steerAxis.y };
  const short = isShort(distance(top, g.h));
  return {
    frame: blend(
      frameTubes(g).all,
      [
        ...(short ? [] : [endAt(top, up, 32)]),
        endAt(g.j, g.seatAxis, 45),
        ...facesAt(g.bb, 40, 45),
        ...facesAt(g.r, 82, 32),
      ],
      [
        ...(short ? [spaceAt(top, up, 30)] : []),
        spaceAt(g.h, g.steerAxis, 35),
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
      forkTubes(g).all,
      [endAt(g.c, up, 60), ...facesAt(g.f, 64, 32)],
      [
        mountCut(
          g.f,
          forkTubes(g).mountDir,
          FRONT_ROTOR_Z + FRONT_BOLT_Z,
          [15, 113],
          8,
        ),
      ],
    ),
  };
}

/** The top tube is close to the headset: it has to be carved for it */
const isShort = (headLength: number) => headLength < 95;

/** Tubes of the frame, in the order of their fillets */
export function frameTubes(g: BikeGeometry) {
  const top = headTubeTop(g);
  const headLength = distance(top, g.h);
  const seatLength = distance(g.bb, g.j);
  /** Keys in mm along the seat tube */
  const alongSeat = (...keys: [number, number][]) =>
    splined(...keys.map(([d, v]): [number, number] => [d / seatLength, v]));

  const head = new Tube(curveThrough([at(top), at(g.h)]), {
    side: LATERAL,
    width: splined([0, 26], [0.45, 26], [1, 28.5]),
    up: splined([0, 27], [0.45, 26.6], [1, 29]),
    fillet: 34,
    open: [!isShort(headLength), false],
    segments: 14,
    radial: 36,
  });
  const down = new Tube(
    curveThrough([
      at(g.bb),
      // Behind the axis of the head tube: its end stays inside
      at(
        along(
          along(g.h, g.steerAxis, -Math.min(44, headLength * 0.45)),
          g.steerNormal,
          -20,
        ),
      ),
    ]),
    {
      side: LATERAL,
      width: splined([0, 33], [0.2, 27], [0.8, 22], [1, 13]),
      up: splined([0, 24], [0.2, 25], [0.8, 25], [1, 26]),
      exponent: 2.6,
      fillet: 32,
      segments: 18,
      radial: 30,
    },
  );
  const topStart = along(g.j, g.seatAxis, -20);
  const topEnd = along(
    along(top, g.steerAxis, Math.min(40, headLength * 0.58)),
    g.steerNormal,
    -17,
  );
  const middle = {
    x: (topStart.x + topEnd.x) / 2,
    y: (topStart.y + topEnd.y) / 2 + 3,
  };
  const topTube = new Tube(
    curveThrough([at(topStart), at(middle), at(topEnd)]),
    {
      side: LATERAL,
      width: splined([0, 14], [0.2, 15], [0.8, 17], [1, 12]),
      up: splined(
        [0, 15],
        [0.15, 13],
        [0.75, 15],
        [1, Math.min(19, headLength * 0.21)],
      ),
      exponent: 2.4,
      fillet: 24,
      segments: 18,
      radial: 24,
    },
  );
  // Round for the clamp of the front derailleur, then as deep as the seatpost.
  // It is hollowed out when the wheel is close.
  const depth = alongSeat([0, 26], [70, 20], [115, 17], [175, 17], [270, 20.5]);
  const seat = new Tube(curveThrough([at(g.bb), at(g.j)]), {
    side: LATERAL,
    width: alongSeat([0, 28], [70, 18], [115, 17], [175, 17], [270, 15]),
    up: (t) => {
      const p = along(g.bb, g.seatAxis, t * seatLength);
      const gap = distance(p, g.r) - g.wheelRadius - 6;
      return Math.min(depth(t), Math.max(gap, 4));
    },
    down: depth,
    exponent: 2.2,
    fillet: 26,
    open: [false, true],
    segments: 24,
    radial: 28,
  });
  const shell = new Tube(curveThrough([at(g.bb, -40), at(g.bb, 40)]), {
    side: v3(1, 0, 0),
    width: 27,
    up: 27,
    fillet: 22,
    open: [true, true],
    segments: 10,
    radial: 40,
  });

  // Dropped seat stays, but above the tire
  const h = g.bb.x * g.seatAxis.x + g.bb.y * g.seatAxis.y;
  const clear =
    Math.sqrt(
      Math.max(
        0,
        h ** 2 - distance(g.r, g.bb) ** 2 + (g.wheelRadius + 30) ** 2,
      ),
    ) - h;
  const seatStayTop = along(
    g.bb,
    g.seatAxis,
    Math.min(Math.max(seatLength * 0.72, clear), seatLength - 30),
  );
  const chainLength = distance(g.r, g.bb);
  const seatStayLength = distance(g.r, seatStayTop);
  const stayDepth = splined([0, 8], [0.4, 10], [0.75, 14], [1, 17]);
  const stays = [1, -1].flatMap((side) => [
    // Around the cassette, the chainrings and the tire
    new Tube(
      stay(g.r, g.bb, side, [
        [11, 75],
        [30, 74],
        [95, 66],
        [200, 47],
        [chainLength - 85, 30],
        [chainLength - 10, 26],
      ]),
      {
        side: LATERAL,
        width: splined([0, 4], [0.12, 6.5], [0.75, 7.5], [1, 10]),
        up: stayDepth,
        exponent: 2.6,
        fillet: 20,
        segments: 20,
        radial: 18,
      },
    ),
    new Tube(
      stay(g.r, seatStayTop, side, [
        [11, 75],
        [35, 74],
        // Outside of the rear caliper
        [110, 72],
        [230, 45],
        [Math.min(331, seatStayLength - 35), 29.5],
        [seatStayLength, 9],
      ]),
      {
        side: LATERAL,
        width: splined([0, 4], [0.15, 5.5], [1, 6]),
        up: splined([0, 7], [0.2, 6.5], [0.8, 6.5], [1, 10]),
        exponent: 2.3,
        fillet: 16,
        segments: 20,
        radial: 18,
      },
    ),
  ]);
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
  const mount = stayMount(g, (d) => stayDepth(d / chainLength));
  return {
    all: [head, down, topTube, seat, shell, ...stays, ...dropouts, mount],
    down,
    seat,
    topTube,
    topStart,
    topEnd,
    /** With the seat of the caliper */
    leftStay: [stays[2], mount],
  };
}

/**
 * The left chain stay is wider and thicker under the caliper: flat below its
 * feet, and flat again on the other side for the heads of its screws. below:
 * edge of the stay under its axis, with the distance from the axle.
 */
export function stayMount(g: BikeGeometry, below: (d: number) => number): Tube {
  const back = unit(g.r, g.bb);
  /** Above the mount, whose cut makes it flat */
  const top = MOUNT + 1.5;
  const half = (d: number) => (top + below(d) + 0.4) / 2;
  const pad = (d: number, height: number, z: number) =>
    at(along(along(g.r, back, d), { x: -back.y, y: back.x }, height), -z);
  // Around the screws, but the feet go further towards the rotor
  const z = -REAR_ROTOR_Z - REAR_BOLT_Z - 2.2;
  // Its ends dive into the stay
  return new Tube(
    curveThrough([
      pad(22, 1, 73.5),
      pad(45, top - half(45), z),
      pad(79, top - half(79), z),
      pad(91, top - half(91), z - 0.6),
      pad(140, -2, 59),
    ]),
    {
      side: LATERAL,
      width: splined([0, 3], [0.2, 8.4], [0.59, 8.4], [1, 2]),
      up: splined([0, 3], [0.2, half(45)], [0.59, half(91)], [1, 2]),
      exponent: 5,
      fillet: 7,
      segments: 20,
      radial: 36,
    },
  );
}

function stay(
  axle: Point,
  end: Point,
  side: number,
  keys: [number, number][],
): THREE.Curve<THREE.Vector3> {
  const dir = unit(axle, end);
  return curveThrough(keys.map(([d, z]) => at(along(axle, dir, d), side * z)));
}

/** Flat end across an axis of the side view */
export const endAt = (center: Point, axis: Point, radius: number): Cut => ({
  center: at(center),
  normal: v3(axis.x, axis.y),
  radius,
});

/** Room at an end of the head tube: for the headset, or for the fork */
const spaceAt = (end: Point, axis: Point, radius: number) =>
  new Tube(curveThrough([at(end), at(along(end, axis, 45))]), {
    side: LATERAL,
    width: radius,
    up: radius,
    fillet: 1,
  });

/** Both sides of the bottom bracket or of the dropouts, at z and -z */
export const facesAt = (center: Point, z: number, radius: number): Cut[] =>
  [1, -1].map((side) => ({
    center: at(center, side * z),
    normal: v3(0, 0, side),
    radius,
  }));

/** Skin of the fork */
export function forkTubes(g: BikeGeometry) {
  const foot = footOf(g);
  const length = distance(g.c, foot);
  const offset = distance(g.f, foot);
  const position = (d: number, z: number) => {
    // The blades leave the steering axis progressively
    const k = Math.max(0, d / length) ** 1.25;
    return at(along(along(g.c, g.steerAxis, d), g.steerNormal, offset * k), z);
  };
  // As close to the tire as it can be, when the fork is short
  const crown = Math.min(
    15,
    Math.max(6, distance(g.c, g.f) - g.wheelRadius - 15),
  );
  const half: [number, number][] = [
    [length - 10, 56],
    [length - 40, 54.5],
    [length - 100, 52],
    [length * 0.5, 44],
    [85, 37],
    [48, 31.5],
    [26, 21],
  ];
  const blades = new Tube(
    curveThrough([
      ...half.map(([d, z]) => position(d, z)),
      position(crown, 0),
      ...half.toReversed().map(([d, z]) => position(d, -z)),
    ]),
    {
      side: v3(g.steerNormal.x, g.steerNormal.y, 0),
      width: splined(
        [0, 10],
        [0.13, 11.5],
        [0.25, 15.5],
        [0.4, 21],
        [0.5, 25],
        [0.6, 21],
        [0.75, 15.5],
        [0.87, 11.5],
        [1, 10],
      ),
      up: splined(
        [0, 6],
        [0.2, 7],
        [0.42, 8.5],
        [0.5, 10],
        [0.58, 8.5],
        [0.8, 7],
        [1, 6],
      ),
      exponent: 2.5,
      fillet: 18,
      segments: 76,
      radial: 24,
      // Enough for smooth reflections around the tight curve of the crown
      samples: 180,
    },
  );
  const race = new Tube(
    curveThrough([at(g.c), at(along(g.c, g.steerAxis, 14))]),
    {
      side: LATERAL,
      width: 27.5,
      up: 28,
      fillet: 26,
      open: [true, false],
      segments: 10,
      radial: 48,
    },
  );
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
    all: [race, blades, ...dropouts, mount],
    /** With the seat of the caliper */
    leftBlade: [blades, mount],
    mountDir,
  };
}

/** Flat seat under the plate of the caliper, wider than the back of the blade */
export function bladeMount(g: BikeGeometry, mountDir: Point): Tube {
  const seat = (d: number, depth: number, inwards: number) =>
    at(
      along(
        along(g.f, mountDir, d),
        { x: -mountDir.y, y: mountDir.x },
        MOUNT - depth,
      ),
      FRONT_ROTOR_Z + FRONT_BOLT_Z + inwards,
    );
  return new Tube(
    curveThrough([
      seat(6, 9, 0),
      seat(45, 6, 0),
      seat(85, 7, 1),
      seat(140, 14, 3.5),
    ]),
    {
      side: LATERAL,
      width: splined([0, 4], [0.25, 6.6], [0.6, 6.6], [1, 2]),
      up: splined([0, 3], [0.25, 7], [0.6, 7.6], [1, 2]),
      exponent: 3.2,
      fillet: 5,
      segments: 16,
      radial: 32,
    },
  );
}

/**
 * From the front axle, along the back of the left blade: the blade leans with
 * the offset of the fork, and the caliper has to lie flat on it.
 */
export function mountDirection(g: BikeGeometry, blades: Tube): Point {
  const up = { x: -g.steerAxis.x, y: -g.steerAxis.y };
  /** Upper end of the plate, and how deep it sits in the blade */
  const [reach, recess] = [108, 2];
  for (let t = 1; t > 0.5; t -= 0.002) {
    const { axis, out } = blades.point(t, Math.PI);
    const p = { x: axis.x + out.x - g.f.x, y: axis.y + out.y - g.f.y };
    const u = p.x * up.x + p.y * up.y;
    if (u < reach) continue;
    const v = -(p.x * g.steerNormal.x + p.y * g.steerNormal.y) - recess;
    const lean = Math.atan2(v, u) - Math.asin(MOUNT / Math.hypot(u, v));
    const [c, s] = [Math.cos(lean), Math.sin(lean)];
    return {
      x: up.x * c - g.steerNormal.x * s,
      y: up.y * c - g.steerNormal.y * s,
    };
  }
  return up;
}

/** Projection of the front axle on the steering axis */
function footOf(g: BikeGeometry): Point {
  const d = (g.f.x - g.c.x) * g.steerAxis.x + (g.f.y - g.c.y) * g.steerAxis.y;
  return along(g.c, g.steerAxis, d);
}
