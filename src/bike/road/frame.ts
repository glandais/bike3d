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
} from "../shapes.ts";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import type { Surface, Tube } from "./blend.ts";
import { BOTTLE_HEIGHT, BOTTLE_RADIUS, createBottle } from "./bottle.ts";
import { FRONT_ROTOR_Z, REAR_ROTOR_Z, ROTOR_RADIUS } from "./wheel.ts";
import { LATERAL, forkTubes, frameTubes, toGeometry, unit } from "./skins.ts";

/** Rotation mapping z to a direction of the side view, and y to its side */
function alignZ(object: THREE.Object3D, dir: Point) {
  const z = v3(dir.x, dir.y, 0);
  object.quaternion.setFromRotationMatrix(
    new THREE.Matrix4().makeBasis(LATERAL, z.clone().cross(LATERAL), z),
  );
}

/** Parts which are the same on all the frames, only placed elsewhere */
const kept = new Map<string, Part>();

function keep(name: string, create: () => Part): Part {
  const part = kept.get(name) ?? create();
  kept.set(name, part);
  return part;
}

/** From an axle to the middle of the pistons, along the stay and above it */
const PISTON: Point = { x: 60, y: 36 };
/** Between the mount of a caliper and its pistons */
const PISTON_HEIGHT = 23;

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
  const normal = { x: -dir.y, y: dir.x };
  const foot = PISTON.y - PISTON_HEIGHT;
  const caliper = keep(`caliper ${boltZ}`, () => caliperOn(m, boltZ));
  caliper.position.copy(
    at(along(along(axle, dir, PISTON.x), normal, foot), rotorZ),
  );
  caliper.rotation.z = Math.atan2(dir.y, dir.x);
  return caliper;
}

/** Origin on the mount, under the pistons; x: away from the axle */
function caliperOn(m: Materials, boltZ: number): Part {
  const caliper = new Part();
  const center = { x: -PISTON.x, y: PISTON_HEIGHT - PISTON.y };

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
  const { position, length } = forkTubes(g);
  const up = { x: -g.steerAxis.x, y: -g.steerAxis.y };
  part.solid(toGeometry(skin), m.paint);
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
