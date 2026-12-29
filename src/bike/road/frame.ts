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
  splined,
  sweep,
  v3,
  keep,
} from "../shapes.ts";
import type { Surface, Tube } from "./blend.ts";
import {
  BOTTLE_HEIGHT,
  BOTTLE_RADIUS,
  CAGE_BACK,
  createBottle,
} from "./bottle.ts";
import { type CaliperName, addCaliper } from "./calipers.ts";
import { FRONT_ROTOR_Z, REAR_ROTOR_Z } from "./rotors.ts";
import { LATERAL, forkTubes, frameTubes, toGeometry, unit } from "./skins.ts";

/** Rotation mapping z to a direction of the side view, and y to its side */
function alignZ(object: THREE.Object3D, dir: Point) {
  const z = v3(dir.x, dir.y, 0);
  object.quaternion.setFromRotationMatrix(
    new THREE.Matrix4().makeBasis(LATERAL, z.clone().cross(LATERAL), z),
  );
}

export function createRoadFrame(
  m: Materials,
  g: BikeGeometry,
  skin: Surface,
  caliper: CaliperName,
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

  addRearAxle(part, m, g, caliper, tubes.leftStay);
  addBottle(part, m, g, tubes);
  return part;
}

/** Thru axle, and the caliper with its hose; the axle is at the origin */
export function addRearAxle(
  part: Part,
  m: Materials,
  g: BikeGeometry,
  caliper: CaliperName,
  /** Left chain stay: see addCaliper */
  stay: Tube[],
): void {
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
  addCaliper(part, m, caliper, g.r, unit(g.r, g.bb), REAR_ROTOR_Z, stay);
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
  // Its cage is tight on the tube, all along its spine
  const tall = [0, 60, 118].map((d) =>
    down.point((start + d) / down.length, Math.PI / 2).out.length(),
  );
  const axis = Math.min(...tall) + CAGE_BACK - 0.2;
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
  caliper: CaliperName,
): Part {
  const part = new Part();
  const { mountDir, leftBlade } = forkTubes(g);
  part.solid(toGeometry(skin), m.paint);
  addFrontAxle(part, m, g, mountDir, leftBlade, caliper);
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
 * goes in the blade
 */
export function addFrontAxle(
  part: Part,
  m: Materials,
  g: BikeGeometry,
  mountDir: Point,
  blade: Tube[],
  caliper: CaliperName,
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
  addCaliper(part, m, caliper, g.f, mountDir, FRONT_ROTOR_Z, blade);
}
