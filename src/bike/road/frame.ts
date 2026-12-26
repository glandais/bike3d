import * as THREE from "three";
import {
  SEAT_TUBE_RADIUS,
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
  at,
  curveThrough,
  disc,
  ellipse,
  keyed,
  rod,
  sweep,
  turned,
  v3,
  type Section,
} from "../shapes.ts";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { FRONT_ROTOR_Z, REAR_ROTOR_Z } from "./wheel.ts";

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

export function createRoadFrame(m: Materials, g: BikeGeometry): Part {
  const part = new Part();
  const top = headTubeTop(g);
  const headLength = distance(top, g.h);

  // Head tube, tapered
  const head = part.solid(
    turned([
      [0, 0],
      [22.5, 0],
      [23, 1],
      [21.5, headLength * 0.3],
      [23, headLength * 0.65],
      [27.5, headLength - 8],
      [27.5, headLength - 1],
      [26.5, headLength],
      [0, headLength],
    ]),
    m.paint,
  );
  head.position.copy(at(top));
  alignZ(head, g.steerAxis);

  // Down tube
  const downStart = along(g.h, g.steerAxis, -Math.min(34, headLength * 0.4));
  const down = curveThrough([at(g.bb), at(downStart)]);
  const downSection = ellipse(
    keyed([0, 33], [0.18, 26], [0.8, 21], [1, 20]),
    keyed([0, 24], [0.2, 25], [0.75, 24], [1, 30]),
    2.7,
  );
  part.solid(
    sweep(down, { section: downSection, side: LATERAL, radial: 48 }),
    m.paint,
  );
  addLogo(part, down, downSection);

  // Seat tube
  const seatTop = along(g.j, g.seatAxis, 12);
  const seat = curveThrough([at(g.bb), at(seatTop)]);
  part.solid(
    sweep(seat, {
      side: LATERAL,
      section: ellipse(
        keyed(
          [0, 30],
          [0.2, 19],
          [0.45, SEAT_TUBE_RADIUS + 0.5],
          [1, SEAT_TUBE_RADIUS + 0.5],
        ),
        keyed(
          [0, 22],
          [0.2, 18],
          [0.45, SEAT_TUBE_RADIUS + 0.5],
          [1, SEAT_TUBE_RADIUS + 0.5],
        ),
      ),
    }),
    m.paint,
  );
  const clamp = part.solid(disc(20, 0, 13, { chamfer: 2 }), m.black);
  clamp.position.copy(at(along(g.j, g.seatAxis, 4)));
  alignZ(clamp, g.seatAxis);

  // Top tube
  const topStart = along(g.j, g.seatAxis, -18);
  const topEnd = along(top, g.steerAxis, Math.min(28, headLength * 0.35));
  part.solid(
    sweep(curveThrough([at(topStart), at(topEnd)]), {
      side: LATERAL,
      section: ellipse(
        keyed([0, 15], [0.15, 14], [0.8, 18], [1, 19]),
        keyed([0, 17], [0.12, 13], [0.8, 16], [1, 23]),
        2.5,
      ),
    }),
    m.paint,
  );

  // Bottom bracket shell
  const shell = part.solid(disc(25, -40, 40, { chamfer: 3 }), m.paint);
  shell.position.copy(at(g.bb));

  // Stays: lateral position from the distance to the axle, to go around the
  // tire, the cassette and the rotor
  const seatStayTop = along(g.j, g.seatAxis, -42);
  const chainStayLength = distance(g.r, g.bb);
  const seatStayLength = distance(g.r, seatStayTop);
  for (const side of [1, -1]) {
    part.solid(
      stay(
        g.r,
        g.bb,
        side,
        [
          [0, 75],
          [95, 67],
          [200, 47],
          [chainStayLength - 85, 30],
          [chainStayLength - 10, 27],
        ],
        ellipse(
          keyed([0, 6], [0.25, 6.5], [0.75, 8], [1, 9]),
          keyed([0, 9], [0.4, 11], [1, 16]),
          2.8,
        ),
      ),
      m.paint,
    );
    part.solid(
      stay(
        g.r,
        seatStayTop,
        side,
        [
          [0, 75],
          [95, 66],
          [230, 38],
          [Math.min(345, seatStayLength - 45), 24],
          [seatStayLength, 9],
        ],
        ellipse(keyed([0, 6], [1, 6]), keyed([0, 9], [0.5, 8], [1, 11]), 2.4),
      ),
      m.paint,
    );
    // Dropouts
    part.solid(
      disc(15, Math.min(side * 71, side * 79), Math.max(side * 71, side * 79), {
        chamfer: 2,
      }),
      m.paint,
    );
  }
  // Thru axle
  part.solid(disc(6.5, -82, 82), m.black);

  // Flat mount caliper on the left chain stay
  const back = unit(g.r, g.bb);
  const normal = { x: -back.y, y: back.x };
  const caliper = along(along(g.r, back, 72), normal, 24);
  part.add(createCaliper(m, caliper, back, REAR_ROTOR_Z));

  addBottle(part, m, g, down, topStart, topEnd);
  addDerailleurHousing(part, m, g);
  return part;
}

/** Name on both sides of the down tube */
function addLogo(
  part: Part,
  down: THREE.Curve<THREE.Vector3>,
  section: Section,
) {
  const length = down.getLength();
  for (const side of [1, -1]) {
    const logo = decal(
      "BIKE3D",
      (x, y) => {
        const t = 0.55 + (side * x) / length;
        const tangent = down.getTangentAt(t);
        const up = LATERAL.clone().cross(tangent);
        // The section is nearly flat there: y is close to the arc length
        const [a, b] = section(t, Math.asin(Math.max(-1, Math.min(1, y / 40))));
        const k = 1 + 0.3 / Math.hypot(a, b);
        return down
          .getPointAt(t)
          .addScaledVector(LATERAL, side * a * k)
          .addScaledVector(up, b * k);
      },
      { height: 44, color: "#f3f1ec", font: "italic 800 $px sans-serif" },
    );
    part.add(logo);
  }
}

function stay(
  axle: Point,
  end: Point,
  side: number,
  keys: [number, number][],
  section: Section,
): THREE.BufferGeometry {
  const dir = unit(axle, end);
  const curve = curveThrough(
    keys.map(([d, z]) => at(along(axle, dir, d), side * z)),
  );
  return sweep(curve, { section, side: LATERAL, segments: 64 });
}

function createCaliper(
  m: Materials,
  position: Point,
  dir: Point,
  rotorZ: number,
): Part {
  const caliper = new Part();
  caliper.position.copy(at(position, rotorZ));
  caliper.rotation.z = Math.atan2(dir.y, dir.x);
  for (const side of [1, -1]) {
    const half = new RoundedBoxGeometry(58, 25, 10, 2, 4);
    half.translate(0, 0, side * 7);
    caliper.solid(half, m.black);
    const piston = caliper.solid(
      side > 0 ? disc(9, 11.5, 13) : disc(9, -13, -11.5),
      m.alloy,
    );
    piston.position.x = -8;
  }
  const bridge = new RoundedBoxGeometry(46, 8, 20, 2, 3);
  bridge.translate(0, 9, 0);
  caliper.solid(bridge, m.black);
  // Mount on the stay or the fork blade
  const foot = new RoundedBoxGeometry(50, 16, 16, 2, 2);
  foot.translate(0, -11, -13);
  caliper.solid(foot, m.black);
  return caliper;
}

function addDerailleurHousing(part: Part, m: Materials, g: BikeGeometry) {
  const dir = unit(g.r, g.bb);
  part.solid(
    sweep(
      curveThrough([
        at(along(g.r, dir, 62), 74),
        at({ x: 18, y: -16 }, 85),
        at({ x: -20, y: -8 }, 88),
        at({ x: -34, y: -34 }, 84),
        at({ x: -14, y: -52 }, 80),
      ]),
      { section: ellipse(2.2), radial: 12 },
    ),
    m.rubber,
  );
}

function addBottle(
  part: Part,
  m: Materials,
  g: BikeGeometry,
  down: THREE.Curve<THREE.Vector3>,
  topStart: Point,
  topEnd: Point,
) {
  const end = down.getPoint(1);
  const dir = unit(g.bb, end);
  const normal = { x: -dir.y, y: dir.x };
  const start = 128;
  const radius = 36.5;
  const height = 196;
  const axis = 26 + 4 + radius;
  // Only when it fits under the top tube
  const corner = along(along(g.bb, dir, start + height), normal, axis + radius);
  const topDir = unit(topStart, topEnd);
  const clearance =
    topDir.x * (topStart.y - corner.y) - topDir.y * (topStart.x - corner.x);
  if (clearance < 22) return;

  const group = new Part();
  group.position.copy(at(along(along(g.bb, dir, start), normal, axis)));
  alignZ(group, dir);
  group.solid(
    turned(
      [
        [0, 0],
        [radius - 4, 0],
        [radius, 4],
        [radius, 112],
        [radius - 3.5, 118],
        [radius - 3.5, 126],
        [radius, 132],
        [radius, 152],
        [radius - 4, 163],
        [0, 163],
      ],
      { crease: 0.9 },
    ),
    m.bottle,
  );
  group.solid(
    turned([
      [0, 163],
      [28, 163],
      [28, 175],
      [20, 180],
      [9, 182],
      [9, 192],
      [7, 196],
      [0, 196],
    ]),
    m.black,
  );
  // Cage: partial rings around the bottle, and a back plate on the down tube
  for (const [z, h, opening] of [
    [18, 16, 1.4],
    [96, 14, 2],
  ]) {
    const band = new THREE.LatheGeometry(
      [
        new THREE.Vector2(radius + 0.4, 0),
        new THREE.Vector2(radius + 2.6, 0),
        new THREE.Vector2(radius + 2.6, h),
        new THREE.Vector2(radius + 0.4, h),
        new THREE.Vector2(radius + 0.4, 0),
      ],
      64,
      opening / 2,
      2 * Math.PI - opening,
    );
    band.rotateX(Math.PI / 2);
    // The opening (lathe angle 0) is now on -y, away from the down tube
    band.translate(0, 0, z);
    group.solid(band, m.carbon);
  }
  const back = new RoundedBoxGeometry(20, 5, 118, 3, 2);
  back.translate(0, radius + 2, 58);
  group.solid(back, m.carbon);
  group.solid(disc(20, -3, 0), m.carbon);
  part.add(group);
}

/** Fork, with its brake caliper and thru axle */
export function createRoadFork(m: Materials, g: BikeGeometry): Part {
  const part = new Part();
  const foot = along(g.f, g.steerNormal, -distance(g.f, footOf(g)));
  const length = distance(g.c, foot);
  const offset = distance(g.f, foot);
  const position = (d: number, z: number) => {
    // The blades leave the steering axis progressively
    const k = Math.max(0, d / length) ** 1.35;
    return at(along(along(g.c, g.steerAxis, d), g.steerNormal, offset * k), z);
  };
  const half: [number, number][] = [
    [length, 57],
    [length - 90, 53],
    [length * 0.5, 44],
    [70, 35],
    [32, 28],
    [16, 14],
  ];
  const points = [
    ...half.map(([d, z]) => position(d, z)),
    position(12, 0),
    ...half.toReversed().map(([d, z]) => position(d, -z)),
  ];
  part.solid(
    sweep(curveThrough(points), {
      side: v3(g.steerNormal.x, g.steerNormal.y, 0),
      section: ellipse(
        keyed(
          [0, 9],
          [0.2, 13],
          [0.42, 21],
          [0.5, 25],
          [0.58, 21],
          [0.8, 13],
          [1, 9],
        ),
        keyed(
          [0, 6],
          [0.2, 7.5],
          [0.42, 10],
          [0.5, 12],
          [0.58, 10],
          [0.8, 7.5],
          [1, 6],
        ),
        2.4,
      ),
      segments: 128,
    }),
    m.paint,
  );
  // Crown race, and the lower headset cup when there is one
  const race = part.solid(
    disc(27.5, -1 - distance(g.c, g.h), 5, { chamfer: 1 }),
    m.black,
  );
  race.position.copy(at(g.c));
  alignZ(race, g.steerAxis);

  for (const [z0, z1] of [
    [50, 63],
    [-63, -50],
  ]) {
    part
      .solid(disc(12.5, z0, z1, { chamfer: 2 }), m.paint)
      .position.copy(at(g.f));
  }
  part.solid(disc(6.5, -66, 66), m.black).position.copy(at(g.f));

  const up = { x: -g.steerAxis.x, y: -g.steerAxis.y };
  const caliper = along(along(g.f, up, 72), g.steerNormal, -25);
  part.add(createCaliper(m, caliper, up, FRONT_ROTOR_Z));
  part.solid(
    rod(at(along(caliper, up, 26), -46), position(length - 135, -50), 2.2),
    m.rubber,
  );
  return part;
}

/** Projection of the front axle on the steering axis */
function footOf(g: BikeGeometry): Point {
  const d = (g.f.x - g.c.x) * g.steerAxis.x + (g.f.y - g.c.y) * g.steerAxis.y;
  return along(g.c, g.steerAxis, d);
}
