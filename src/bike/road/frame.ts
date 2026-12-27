import * as THREE from "three";
import {
  along,
  distance,
  headTubeTop,
  type BikeGeometry,
  type Point,
} from "../../geometry.ts";
import { decal } from "../decals.ts";
import type { Materials } from "../materials.ts";
import {
  Part,
  addSocketHead,
  at,
  capsule,
  curveThrough,
  disc,
  ellipse,
  plate,
  rod,
  splined,
  sweep,
  turned,
  v3,
} from "../shapes.ts";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { type Cut, Tube, blend } from "./blend.ts";
import { BOTTLE_HEIGHT, BOTTLE_RADIUS, createBottle } from "./bottle.ts";
import { FRONT_ROTOR_Z, REAR_ROTOR_Z, ROTOR_RADIUS } from "./wheel.ts";

const LATERAL = v3(0, 0, 1);

/** Rotation mapping z to a direction of the side view, and y to its side */
function alignZ(object: THREE.Object3D, dir: Point) {
  const z = v3(dir.x, dir.y, 0);
  object.quaternion.setFromRotationMatrix(
    new THREE.Matrix4().makeBasis(LATERAL, z.clone().cross(LATERAL), z),
  );
}

const unit = (a: Point, b: Point): Point => {
  const d = distance(a, b);
  return { x: (b.x - a.x) / d, y: (b.y - a.y) / d };
};

/** From an axle to the middle of the pistons, along the stay and above it */
const PISTON: Point = { x: 60, y: 36 };
/** Between the mount of a caliper and its pistons */
const PISTON_HEIGHT = 23;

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
    width: splined([0, 26], [0.5, 21], [1, 28]),
    up: splined([0, 27], [0.5, 26], [1, 29]),
    fillet: 34,
    open: [!isShort(headLength), false],
    segments: 14,
    radial: 36,
  });
  const down = new Tube(
    curveThrough([
      at(g.bb),
      at(along(g.h, g.steerAxis, -Math.min(44, headLength * 0.45))),
    ]),
    {
      side: LATERAL,
      width: splined([0, 33], [0.2, 27], [0.8, 23], [1, 21]),
      up: splined([0, 24], [0.2, 25], [0.8, 25], [1, 29]),
      exponent: 2.6,
      fillet: 32,
      segments: 18,
      radial: 30,
    },
  );
  const topStart = along(g.j, g.seatAxis, -20);
  const topEnd = along(top, g.steerAxis, Math.min(40, headLength * 0.58));
  const middle = {
    x: (topStart.x + topEnd.x) / 2,
    y: (topStart.y + topEnd.y) / 2 + 3,
  };
  const topTube = new Tube(
    curveThrough([at(topStart), at(middle), at(topEnd)]),
    {
      side: LATERAL,
      width: splined([0, 14], [0.2, 15], [0.8, 19], [1, 21]),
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
        up: splined([0, 8], [0.4, 10], [0.75, 14], [1, 17]),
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
        [110, 64],
        [230, 43],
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
  return {
    all: [head, down, topTube, seat, shell, ...stays, ...dropouts],
    down,
    seat,
    topTube,
    topStart,
    topEnd,
  };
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
const endAt = (center: Point, axis: Point, radius: number): Cut => ({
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
const facesAt = (center: Point, z: number, radius: number): Cut[] =>
  [1, -1].map((side) => ({
    center: at(center, side * z),
    normal: v3(0, 0, side),
    radius,
  }));

export function createRoadFrame(m: Materials, g: BikeGeometry): Part {
  const part = new Part();
  const headTop = headTubeTop(g);
  const up = { x: -g.steerAxis.x, y: -g.steerAxis.y };
  const tubes = frameTubes(g);
  const short = isShort(distance(headTop, g.h));
  part.solid(
    blend(
      tubes.all,
      [
        ...(short ? [] : [endAt(headTop, up, 32)]),
        endAt(g.j, g.seatAxis, 45),
        ...facesAt(g.bb, 40, 45),
        ...facesAt(g.r, 82, 32),
      ],
      [
        ...(short ? [spaceAt(headTop, up, 30)] : []),
        spaceAt(g.h, g.steerAxis, 30),
      ],
    ),
    m.paint,
  );
  addLogo(part, tubes.down);

  // Integrated seat clamp: gasket of the seatpost, and bolt in the top tube
  const collar = part.solid(
    sweep(curveThrough([v3(0, 0, -1), v3(0, 0, 1.6)]), {
      side: v3(1, 0, 0),
      section: ellipse(
        splined([0, 14.2], [1, 13.4]),
        splined([0, 19.6], [1, 18.8]),
      ),
      segments: 2,
      radial: 40,
    }),
    m.rubber,
  );
  collar.position.copy(at(g.j));
  alignZ(collar, g.seatAxis);
  // The bolt pulls a wedge against the seatpost
  const wedge = part.solid(
    plate(capsule({ x: -5, y: 20.5 }, { x: 5, y: 20.5 }, 3), -4, 2, 0.5, 8),
    m.alloy,
  );
  wedge.position.copy(at(g.j));
  alignZ(wedge, g.seatAxis);
  const { axis, out } = tubes.topTube.point(0.13, Math.PI / 2);
  const access = new Part();
  access.position.copy(axis.add(out));
  alignZ(access, out.normalize());
  const pocket = capsule({ x: 0, y: -5 }, { x: 0, y: 5 }, 7.5);
  access.solid(plate(pocket, -3, 0.4, 0.2, 10), m.black);
  pocket.holes.push(capsule({ x: 0, y: -5 }, { x: 0, y: 5 }, 6));
  access.solid(plate(pocket, -3, 1.1, 0.3, 10), m.rubber);
  addSocketHead(access, v3(0, 0, 0.4), LATERAL, [4.6, 1.4], [m.steel, m.black]);
  part.add(access);

  // Bosses of the second bottle
  for (const d of [225, 289]) {
    const t = d / distance(g.bb, g.j);
    if (t > 0.8) continue;
    const { axis, out } = tubes.seat.point(t, -Math.PI / 2);
    addSocketHead(part, axis.add(out), out, [4.5, 1.8], [m.steel, m.black]);
  }

  // Machined faces around the axle
  for (const z of [-82.6, 74]) {
    part.solid(disc(14.6, z, z + 8.6, { chamfer: 0.8 }), m.paint);
  }

  // Thru axle
  part.solid(disc(6, -81, 83), m.black);
  addSocketHead(
    part,
    v3(0, 0, -82),
    v3(0, 0, -1),
    [9, 3.5],
    [m.black, m.steel],
  );
  part.solid(disc(7.5, 82, 84, { hole: 4, chamfer: 0.6 }), m.black);

  // Flat mount caliper on the left chain stay
  const back = unit(g.r, g.bb);
  part.add(createCaliper(m, g.r, back, REAR_ROTOR_Z, -17.5));
  const normal = { x: -back.y, y: back.x };
  addHose(part, m, [
    at(along(along(g.r, back, 84), normal, 30), REAR_ROTOR_Z - 6),
    at(along(along(g.r, back, 108), normal, 27), REAR_ROTOR_Z - 6),
    at(along(along(g.r, back, 132), normal, 14), REAR_ROTOR_Z - 6),
    at(along(along(g.r, back, 148), normal, 2), REAR_ROTOR_Z - 4),
  ]);

  addBottle(part, m, g, tubes);
  return part;
}

function addHose(part: Part, m: Materials, points: THREE.Vector3[]) {
  part.solid(
    sweep(curveThrough(points), {
      section: ellipse(2.5),
      segments: 28,
      radial: 10,
    }),
    m.rubber,
  );
}

/** Name on both sides of the down tube */
function addLogo(part: Part, down: Tube) {
  const length = down.point(0, 0).axis.distanceTo(down.point(1, 0).axis);
  for (const side of [1, -1]) {
    const logo = decal(
      "BIKE3D",
      (x, y) => {
        // The section is nearly flat there: y is close to the arc length
        const above = Math.sign(y) * Math.abs(y / 26) ** 1.3;
        const angle = Math.asin(above);
        const { axis, out } = down.point(
          0.55 + (side * x) / length,
          side > 0 ? angle : Math.PI - angle,
        );
        return axis.addScaledVector(out, 1 + 0.35 / out.length());
      },
      { height: 40, color: "#f3f1ec", font: "italic 800 $px sans-serif" },
    );
    part.add(logo);
  }
}

/**
 * Flat mount caliper around a rotor. dir: from the axle, along the stay or the
 * blade which carries it; the caliper is on its left. boltZ: of the mount, from
 * the rotor.
 */
function createCaliper(
  m: Materials,
  axle: Point,
  dir: Point,
  rotorZ: number,
  boltZ: number,
): Part {
  // Origin on the mount, under the pistons; x: away from the axle
  const caliper = new Part();
  const normal = { x: -dir.y, y: dir.x };
  const foot = PISTON.y - PISTON_HEIGHT;
  caliper.position.copy(
    at(along(along(axle, dir, PISTON.x), normal, foot), rotorZ),
  );
  caliper.rotation.z = Math.atan2(dir.y, dir.x);
  const center = { x: -PISTON.x, y: -foot };

  const outline = (shape: THREE.Shape) => {
    shape.moveTo(-15, 0);
    shape.lineTo(23, 0);
    shape.lineTo(30, 4);
    shape.lineTo(30, 13);
    shape.lineTo(3, 55);
    shape.quadraticCurveTo(0, 59, -5, 59);
    shape.lineTo(-13, 57);
    shape.lineTo(-16, 30);
    shape.closePath();
    return shape;
  };
  const triangle = (points: [number, number][]) =>
    new THREE.Path(points.map(([x, y]) => new THREE.Vector2(x, y)));
  for (const side of [1, -1]) {
    const shape = outline(new THREE.Shape());
    shape.holes.push(
      triangle([
        [-11, 40],
        [-9, 52],
        [-2, 53],
        [6, 39],
        [0, 38],
      ]),
      triangle([
        [14, 28],
        [25, 11],
        [24, 5],
        [14, 5],
        [15, 18],
      ]),
    );
    const [z0, z1] = side > 0 ? [5.5, 13] : [-13, -5.5];
    caliper.solid(plate(shape, z0, z1, 1.2, 8), m.black);
    // Cylinder of the piston
    const bore = caliper.solid(
      turned(
        [
          [0, 2.6],
          [13.5, 2.6],
          [14.5, 5],
          [14.5, 13],
          [12.5, 16],
          [11, 16.6],
          [0, 16.6],
        ],
        { segments: 28, crease: 0.9 },
      ),
      m.black,
    );
    const cap = caliper.solid(
      disc(10.6, 16.2, 17.2, { segments: 28 }),
      m.alloy,
    );
    for (const mesh of [bore, cap]) {
      mesh.position.set(0, PISTON_HEIGHT, 0);
      if (side < 0) mesh.rotation.y = Math.PI;
    }
    // Pad, with the fins which cool it
    const pad = new THREE.BoxGeometry(24, 26, 2.4);
    pad.translate(-1, PISTON_HEIGHT + 4, side * 2.6);
    caliper.solid(pad, m.brass);
    for (let i = 0; i < 4; i++) {
      const fin = new THREE.BoxGeometry(1.2, 13, 6);
      fin.translate(-10 + 3.4 * i, 48, side * 4.6);
      caliper.solid(fin, m.alloy);
    }
  }
  // Both halves are joined outside of the rotor
  const reach = ROTOR_RADIUS + 3;
  const bridge = new THREE.Shape();
  bridge.moveTo(-1, 58);
  bridge.lineTo(3, 55);
  bridge.lineTo(30, 13);
  bridge.lineTo(30, 4);
  const [a, b] = [0.24, 0.93];
  bridge.absarc(center.x, center.y, reach, a, b, false);
  bridge.closePath();
  caliper.solid(plate(bridge, -8, 8, 0.8, 10), m.black);

  // Adapter between the caliper and the stay
  const base = new RoundedBoxGeometry(46, 6, 10.5 - boltZ, 1, 2);
  base.translate(6, -2, boltZ / 2 + 0.75);
  caliper.solid(base, m.black);
  for (const x of [-11, 21]) {
    caliper.solid(rod(v3(x, -4, boltZ), v3(x, 4, boltZ), 4.5), m.black);
    addSocketHead(
      caliper,
      v3(x, 4, boltZ),
      v3(0, 1, 0),
      [4.2, 2.5],
      [m.steel, m.black],
    );
  }
  // Bleed screw, and end of the hose
  caliper.solid(rod(v3(-9, 57, -9), v3(-10, 64, -9), 3.2), m.steel);
  caliper.solid(rod(v3(20, 17, -6), v3(31, 17, -6), 4.4), m.black);
  return caliper;
}

function addBottle(
  part: Part,
  m: Materials,
  g: BikeGeometry,
  { down, topStart, topEnd }: ReturnType<typeof frameTubes>,
) {
  const end = down.point(1, 0).axis;
  const dir = unit(g.bb, end);
  const normal = { x: -dir.y, y: dir.x };
  const start = 128;
  const [radius, height] = [BOTTLE_RADIUS, BOTTLE_HEIGHT];
  const axis = 25 + 5 + radius;
  // Only when it fits under the top tube
  const corner = along(along(g.bb, dir, start + height), normal, axis + radius);
  const topDir = unit(topStart, topEnd);
  const clearance =
    topDir.x * (topStart.y - corner.y) - topDir.y * (topStart.x - corner.x);
  if (clearance < 22) return;

  const group = createBottle(m);
  group.position.copy(at(along(along(g.bb, dir, start), normal, axis)));
  alignZ(group, dir);
  part.add(group);
}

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
        [0, 10.5],
        [0.12, 13],
        [0.4, 21],
        [0.5, 25],
        [0.6, 21],
        [0.88, 13],
        [1, 10.5],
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
      samples: 64,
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
  return { all: [race, blades, ...dropouts], position, length };
}

/** Fork, with its brake caliper and thru axle */
export function createRoadFork(m: Materials, g: BikeGeometry): Part {
  const part = new Part();
  const { all, position, length } = forkTubes(g);
  const up = { x: -g.steerAxis.x, y: -g.steerAxis.y };
  part.solid(
    blend(all, [endAt(g.c, up, 60), ...facesAt(g.f, 64, 32)]),
    m.paint,
  );
  // Gap between the fork and the head tube, or lower cup of the headset
  const race = part.solid(
    disc(27, -0.8 - distance(g.c, g.h), 1, { chamfer: 0.2 }),
    m.black,
  );
  race.position.copy(at(g.c));
  alignZ(race, g.steerAxis);

  // Thru axle, with its head on the left
  const axle = new Part();
  axle.solid(disc(6, -63, 65), m.black);
  addSocketHead(
    axle,
    v3(0, 0, -64),
    v3(0, 0, -1),
    [8.5, 3.5],
    [m.black, m.steel],
  );
  axle.solid(disc(7, 64, 66, { hole: 4, chamfer: 0.6 }), m.black);
  axle.position.copy(at(g.f));
  part.add(axle);

  // Behind the left blade
  part.add(createCaliper(m, g.f, up, FRONT_ROTOR_Z, -15));
  const back = { x: -g.steerNormal.x, y: -g.steerNormal.y };
  addHose(part, m, [
    at(along(along(g.f, up, 84), back, 30), FRONT_ROTOR_Z - 6),
    at(along(along(g.f, up, 104), back, 28), FRONT_ROTOR_Z - 8),
    at(along(along(g.f, up, 124), back, 18), FRONT_ROTOR_Z - 10),
    position(length - 145, -50),
  ]);
  return part;
}

/** Projection of the front axle on the steering axis */
function footOf(g: BikeGeometry): Point {
  const d = (g.f.x - g.c.x) * g.steerAxis.x + (g.f.y - g.c.y) * g.steerAxis.y;
  return along(g.c, g.steerAxis, d);
}
