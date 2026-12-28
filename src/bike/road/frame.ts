import * as THREE from "three";
import {
  along,
  distance,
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
  keep,
} from "../shapes.ts";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import type { Surface, Tube } from "./blend.ts";
import { BOTTLE_HEIGHT, BOTTLE_RADIUS, createBottle } from "./bottle.ts";
import {
  barrel,
  box,
  carve,
  melt,
  pill,
  polygonField,
  sculpt,
  slab,
} from "../sculpt.ts";
import { FRONT_ROTOR_Z, REAR_ROTOR_Z, ROTOR_RADIUS } from "./rotors.ts";
import {
  FRONT_BOLT_Z,
  LATERAL,
  MOUNT,
  PISTON,
  REAR_BOLT_Z,
  forkTubes,
  frameTubes,
  toGeometry,
  unit,
} from "./skins.ts";

/** Rotation mapping z to a direction of the side view, and y to its side */
function alignZ(object: THREE.Object3D, dir: Point) {
  const z = v3(dir.x, dir.y, 0);
  object.quaternion.setFromRotationMatrix(
    new THREE.Matrix4().makeBasis(LATERAL, z.clone().cross(LATERAL), z),
  );
}

/** Between the mount of a caliper and its pistons */
const PISTON_HEIGHT = PISTON.y - MOUNT;

export function createRoadFrame(
  m: Materials,
  g: BikeGeometry,
  skin: Surface,
): Part {
  const part = new Part();
  const tubes = frameTubes(g);
  part.solid(toGeometry(skin), m.paint);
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

  addRearAxle(part, m, g);
  addBottle(part, m, g, tubes);
  return part;
}

/** Thru axle, and the caliper with its hose; the axle is at the origin */
export function addRearAxle(part: Part, m: Materials, g: BikeGeometry): void {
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
  part.add(createCaliper(m, g.r, back, REAR_ROTOR_Z, REAR_BOLT_Z));
  const normal = { x: -back.y, y: back.x };
  addHose(part, m, [
    at(along(along(g.r, back, 106), normal, 17.6), REAR_ROTOR_Z - 3),
    at(along(along(g.r, back, 122), normal, 18.4), REAR_ROTOR_Z - 4),
    at(along(along(g.r, back, 142), normal, 13), REAR_ROTOR_Z - 4.5),
    at(along(along(g.r, back, 158), normal, 2), REAR_ROTOR_Z - 1),
  ]);
}

function addHose(part: Part, m: Materials, points: THREE.Vector3[]) {
  part.solid(
    sweep(curveThrough(points), {
      section: ellipse(2.5),
      segments: 28,
      radial: 10,
    }),
    m.housing,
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
  const normal = { x: -dir.y, y: dir.x };
  const front = rotorZ === FRONT_ROTOR_Z;
  const caliper = keep(`caliper ${front}`, () => caliperOn(m, boltZ, front));
  caliper.position.copy(
    at(along(along(axle, dir, PISTON.x), normal, MOUNT), rotorZ),
  );
  caliper.rotation.z = Math.atan2(dir.y, dir.x);
  return caliper;
}

/** Thickness of the plate between the fork and its caliper */
const PLATE = 5;

/**
 * Two piston caliper. Origin on the mount, under the pistons; x: away from the
 * axle, y: away from the stay, z: towards the wheel, from the rotor.
 */
function caliperOn(m: Materials, boltZ: number, front: boolean): Part {
  const caliper = new Part();
  const axle = { x: -PISTON.x, y: PISTON_HEIGHT - PISTON.y };
  const foot = front ? PLATE : 0;

  const half = (points: [number, number][], z0: number, z1: number) =>
    slab(polygonField(points, 1.5), z0, z1, 2.5);
  const top: [number, number][] = [
    [-13, 28],
    [-10, 43],
    [-4, 50],
    [6, 50],
    [11, 42],
    [19, 31],
    [27, 22],
    [30, 14],
  ];
  const outer = half(
    [...top, [28, foot + 4], [20, foot + 4], [4, 8], [-9, 9], [-14, 14]],
    -14.5,
    -5,
  );
  const inner = half([...top, [27, 9], [4, 9], [-9, 10]], 5, 13);
  const feet = [
    box([-15, foot + 5.5, boltZ + 1], [6, 5.5, 5.6], 1.8),
    box([19, foot + 4.5, boltZ + 2], [6, 4.5, 6], 1.8),
  ];
  const body = carve(
    1,
    melt(
      5,
      outer,
      inner,
      barrel([0, 23, -17], [0, 23, -6], 14.5, 2),
      barrel([0, 23, 6], [0, 23, 14.5], 14, 2),
      // Both halves are joined outside of the rotor
      pill([3, 51, -9], [3, 51, 9], 8.4),
      pill([27, 15, -9], [27, 15, 9], 6.6),
      ...feet,
      // Bore of the bleed screw, unless the seat stay is there, then end of
      // the hose
      ...(front ? [barrel([-5, 42, -18], [-5, 42, -8], 6.4, 1)] : []),
      barrel([16, 4.6, -3], [38, 4.6, -3], 5.2, 0.8),
    ),
    barrel(
      [axle.x, axle.y, -4.4],
      [axle.x, axle.y, 4.4],
      ROTOR_RADIUS + 3,
      0.5,
    ),
    // Slot of the pads, and lightening of the outer half
    box([23, 38, 0], [16, 16, 4.4], 0.5),
    barrel([12, 39, -30], [12, 39, -11.5], 5.5, 0.5),
    pill([-19.8, foot + 5, boltZ - 2], [-19.8, foot + 8, boltZ - 2], 1.5),
  );
  caliper.solid(sculpt(body, [-27, -3, -26, 42, 64, 18], 0.9), m.anodized);

  // Covers of the pistons
  caliper.solid(
    disc(12.4, -17.5, -16.6, { chamfer: 0.4 }).translate(0, 23, 0),
    m.black,
  );
  // Upright on the fork as on the stay, seen from the left
  caliper.add(
    decal(
      "BIKE3D",
      (x, y) =>
        front ? v3(y - 1.8, 23 + x, -17.65) : v3(-x, 23 + y - 1.8, -17.65),
      { height: 4.6, color: "#a9acb0", font: "italic 800 $px sans-serif" },
    ),
  );
  caliper.solid(
    disc(10, 14, 15, { chamfer: 0.4 }).translate(0, 23, 0),
    m.black,
  );
  if (front) {
    caliper.solid(
      turned([
        [0, -19.5],
        [2.8, -19.5],
        [3.2, -18.9],
        [4.6, -18.9],
        [5.2, -18.2],
        [5.2, -17],
        [0, -17],
      ]).translate(-5, 42, 0),
      m.black,
    );
  }
  // Pin of the pads
  addSocketHead(
    caliper,
    v3(12, 39, -11.4),
    v3(0, 0, -1),
    [3.4, 2],
    [m.black, m.black],
  );

  // Pads against the rotor, with their finned radiators outside of the caliper
  const outwards = Math.atan2(28, 18) - Math.PI / 2;
  for (const side of [1, -1]) {
    const lining = new RoundedBoxGeometry(24, 18, 1.9, 1, 0.4);
    lining.translate(1, 24, side * 2);
    caliper.solid(lining, m.pad);
    const plate = new RoundedBoxGeometry(27, 30, 1.6, 1, 0.4);
    plate.rotateZ(outwards / 2);
    plate.translate(8, 28, side * 3.7);
    caliper.solid(plate, m.steel);
    const fins = new Part();
    fins.solid(new RoundedBoxGeometry(14, 33, 2.2, 1, 0.5), m.black);
    // Cast: thick oblique ribs, with a round stud at one end then at the other
    const slant = 0.6;
    for (let i = 0; i < 6; i++) {
      const y = -14 + 5.6 * i;
      const rib = new RoundedBoxGeometry(16, 3.3, 5.6, 3, 1.2);
      rib.rotateZ(slant);
      rib.translate(0.4, y, side * 3.4);
      fins.solid(rib, m.black);
      const d = i % 2 ? 5.6 : -5.2;
      const [px, py] = [0.4 + d * Math.cos(slant), y + d * Math.sin(slant)];
      const stud = disc(1.75, 0.6, 7, { segments: 20, chamfer: 0.6 });
      if (side < 0) stud.rotateY(Math.PI);
      fins.solid(stud.translate(px, py, 0), m.black);
    }
    fins.position.set(27, 37.5, side * 4.4);
    fins.rotation.z = Math.atan2(18, 28);
    caliper.add(fins);
  }

  if (front) {
    // Plate screwed on the fork, for a 160 mm rotor
    const plate = melt(
      2,
      box([5, 2.4, boltZ], [44, 2.4, 7], 1.2),
      box([-32, 2.8, boltZ], [6.5, 2.8, 7], 1.2),
      box([42, 2.8, boltZ], [6.5, 2.8, 7], 1.2),
    );
    caliper.solid(
      sculpt(plate, [-42, -2, boltZ - 10, 52, 8, boltZ + 10]),
      m.black,
    );
    for (const x of [-32, 42]) {
      caliper.solid(rod(v3(x, 5, boltZ), v3(x, 6.2, boltZ), 5.4), m.steel);
      addSocketHead(
        caliper,
        v3(x, 6.2, boltZ),
        v3(0, 1, 0),
        [4.3, 3],
        [m.steel, m.black],
      );
    }
  } else {
    // Screwed from below, through the stay
    for (const x of [-15, 19]) {
      caliper.solid(rod(v3(x, -20, boltZ), v3(x, -22.6, boltZ), 5.6), m.black);
      addSocketHead(
        caliper,
        v3(x, -22.6, boltZ),
        v3(0, -1, 0),
        [4.3, 2.2],
        [m.steel, m.black],
      );
    }
  }
  // Collar of the hose
  caliper.solid(rod(v3(38, 4.6, -3), v3(43, 4.6, -3), 4), m.black);
  caliper.solid(rod(v3(43, 4.6, -3), v3(48, 4.6, -3), 3.2), m.rubber);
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

  const group = keep("bottle", () => createBottle(m));
  group.position.copy(at(along(along(g.bb, dir, start), normal, axis)));
  alignZ(group, dir);
  part.add(group);
}

/** Fork, with its brake caliper and thru axle */
export function createRoadFork(
  m: Materials,
  g: BikeGeometry,
  skin: Surface,
): Part {
  const part = new Part();
  const { position, length, mountDir } = forkTubes(g);
  part.solid(toGeometry(skin), m.paint);
  addFrontAxle(part, m, g, mountDir, position(length - 165, -49));
  // Gap between the fork and the head tube, or lower cup of the headset
  const race = part.solid(
    disc(27, -0.8 - distance(g.c, g.h), 1, { chamfer: 0.2 }),
    m.black,
  );
  race.position.copy(at(g.c));
  alignZ(race, g.steerAxis);
  return part;
}

/**
 * Thru axle, with its head on the left, and the caliper with its hose, which
 * goes in the blade at the last point
 */
export function addFrontAxle(
  part: Part,
  m: Materials,
  g: BikeGeometry,
  mountDir: Point,
  inlet: THREE.Vector3,
): void {
  // Between machined faces
  const axle = new Part();
  for (const z of [-64.6, 57]) {
    axle.solid(disc(13.4, z, z + 7.6, { chamfer: 0.8 }), m.paint);
  }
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
  part.add(createCaliper(m, g.f, mountDir, FRONT_ROTOR_Z, FRONT_BOLT_Z));
  const back = { x: -mountDir.y, y: mountDir.x };
  addHose(part, m, [
    at(along(along(g.f, mountDir, 106), back, 17.6), FRONT_ROTOR_Z - 3),
    at(along(along(g.f, mountDir, 126), back, 17.4), FRONT_ROTOR_Z - 5),
    at(along(along(g.f, mountDir, 146), back, 11), FRONT_ROTOR_Z - 9),
    inlet,
  ]);
}
