import * as THREE from "three";
import type { BikeGeometry } from "../../geometry.ts";
import { barCenter } from "../carbon/stem.ts";
import type { Materials } from "../materials.ts";
import { addHousing, addRimBrakes } from "../metal/brakes.ts";
import type { MetalTubes } from "../metal/frame.ts";
import { chainStayOf } from "../metal/skins.ts";
import type { Tube } from "../road/blend.ts";
import type { Port } from "../road/derailleurs.ts";
import { ROAD_BRAKE_RIM } from "../road/wheel.ts";
import { at, v3 } from "../shapes.ts";
import { addMesh, curve, line, sweep } from "../tubes.ts";
import { FORK, PACER } from "./shape.ts";

/* Brakes and cables outside of the frame, with their stops */

const WIRE = 0.8;
/** From the surface of a tube to a cable along it */
const GAP = 5.2;

/** Direction of a tube at a distance from its start */
const heading = (tube: Tube, d: number) =>
  tube
    .point((d + 1) / tube.length, 0)
    .axis.sub(tube.point((d - 1) / tube.length, 0).axis)
    .normalize();

/** Beside a tube: at a distance from its start, and from its surface */
function beside(tube: Tube, d: number, angle: number, gap = GAP) {
  const { axis, out } = tube.point(d / tube.length, angle);
  return axis.add(out).addScaledVector(out, gap / out.length());
}

/** Braze-on which holds the end of a housing */
function addStop(
  group: THREE.Group,
  { paint }: Materials,
  tube: Tube,
  d: number,
  angle: number,
): void {
  const place = beside(tube, d, angle);
  const dir = heading(tube, d);
  const ends = (p: THREE.Vector3, half: number) =>
    line(
      p.clone().addScaledVector(dir, -half),
      p.clone().addScaledVector(dir, half),
    );
  addMesh(group, sweep(ends(place, 7), 4.2, { sides: 24 }), paint);
  const foot = beside(tube, d, angle, 1);
  addMesh(group, sweep(ends(foot, 6), 3.2, { sides: 20 }), paint);
}

/** Place of the stop on the chain stay, from the rear axle */
const REAR_STOP = 92;
const REAR_ANGLE = -1.25;

/** Start of the last housing, towards the rear derailleur */
export function rearPort(g: BikeGeometry): Port {
  const stay = chainStayOf(PACER, g);
  const d = REAR_STOP;
  const axis = heading(stay, d).negate();
  // It passes outside of the dropout
  axis.z += 0.12;
  return { point: beside(stay, d - 5, REAR_ANGLE), axis: axis.normalize() };
}

export function addCables(
  group: THREE.Group,
  m: Materials,
  g: BikeGeometry,
  { top, down, seatStays }: MetalTubes,
): void {
  const axle = { x: 0, y: 0 };
  const { front, rear } = addRimBrakes(
    group,
    m,
    g,
    FORK,
    seatStays,
    axle,
    ROAD_BRAKE_RIM,
  );
  const bar = (u: number, v: number, z: number) => barCenter(g, [u, v]).setZ(z);
  const wire = (...points: THREE.Vector3[]) =>
    addMesh(
      group,
      sweep(
        points.length > 2 ? curve(points, 60) : line(points[0], points[1]),
        WIRE,
        { sides: 8 },
      ),
      m.steel,
    );

  addHousing(group, m, [
    bar(94, 36, -50),
    bar(106, 14, -32),
    bar(84, -26, 4),
    bar(58, -72, 26),
    front.cable,
  ]);

  // Rear brake: bare above the top tube, between two stops
  const above = Math.PI / 2;
  const ends = [84, top.length - 82];
  for (const d of ends) addStop(group, m, top, d, above);
  wire(beside(top, ends[0], above), beside(top, ends[1], above));
  addHousing(group, m, [
    bar(94, 36, 50),
    bar(122, 14, 54),
    bar(112, -20, 44),
    bar(62, -36, 30),
    bar(22, -31, 25),
    bar(-12, -19, 21),
    beside(top, ends[1] + 30, above, 6).setZ(8),
    beside(top, ends[1] + 7, above),
  ]);
  addHousing(group, m, [
    beside(top, ends[0] - 7, above),
    beside(top, ends[0] - 32, above, 7).setZ(-5),
    at(g.j).add(v3(8, 1, -25.5)),
    at(g.j).add(v3(-34, -22, -31)),
    rear.cable.clone().addScaledVector(rear.up, 40).add(v3(-6)),
    rear.cable,
  ]);

  // Derailleurs: they cross in front of the head tube
  const stop = down.length - 86;
  const guide = (side: number) => at(g.bb).add(v3(-2, -23.5, side * 7));
  for (const side of [1, -1]) {
    const angle = side > 0 ? -0.35 : Math.PI + 0.35;
    const place = beside(down, stop, angle);
    const dir = heading(down, stop);
    const outer = side > 0 ? 0 : 6;
    addAdjuster(group, m, down, stop, angle);
    addHousing(group, m, [
      bar(94, 36, -side * 46),
      bar(122 + outer, 20, -side * 52),
      bar(140 + outer, -22, -side * 40),
      bar(128 + 1.6 * outer, -72, -side * 10),
      bar(98 + 1.6 * outer, -103 - outer, side * 11),
      // Above the arm of the front brake, on the right
      bar(50, side > 0 ? -103 : -124, side * 21),
      bar(4, side > 0 ? -117 : -127, side * 24.5),
      place
        .clone()
        .addScaledVector(dir, 44)
        .add(v3(0, 0, side * 2)),
      place.clone().addScaledVector(dir, 13),
    ]);
    wire(
      place,
      beside(down, 60, side > 0 ? -1.1 : Math.PI + 1.1, 3),
      guide(side),
    );
  }
  // Guide below the bottom bracket, then along the chain stay
  const under = guide(0);
  addMesh(
    group,
    sweep(line(under.clone().setZ(-12), under.clone().setZ(12)), 3, {
      sides: 20,
    }),
    m.black,
  );
  const stay = chainStayOf(PACER, g);
  addStop(group, m, stay, REAR_STOP, REAR_ANGLE);
  wire(
    guide(1),
    beside(stay, 0.7 * stay.length, -1.4, 3),
    beside(stay, 0.45 * stay.length, -1.3, 4),
    beside(stay, REAR_STOP, REAR_ANGLE),
  );
}

/** Stop bolted on the down tube, with the barrel which adjusts the cable */
function addAdjuster(
  group: THREE.Group,
  m: Materials,
  tube: Tube,
  d: number,
  angle: number,
): void {
  const place = beside(tube, d, angle);
  const foot = beside(tube, d, angle, -1);
  const dir = heading(tube, d);
  const to = (a: number, b: number) =>
    line(
      place.clone().addScaledVector(dir, a),
      place.clone().addScaledVector(dir, b),
    );
  const out = place.clone().sub(foot).normalize();
  addMesh(
    group,
    sweep(line(foot, foot.clone().addScaledVector(out, 4)), 9, { sides: 32 }),
    m.polished,
  );
  addMesh(group, sweep(to(-5, 5), 5, { sides: 24 }), m.polished);
  addMesh(group, sweep(to(4, 15), 4.6, { sides: 8 }), m.anodized);
}
