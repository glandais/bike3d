import * as THREE from "three";
import type { Cockpit } from "../../cockpit.ts";
import { along, type BikeGeometry } from "../../geometry.ts";
import { Loom, SHIFT, column, rounded, tubeSolid } from "../housings.ts";
import { type CockpitParts, stemPlace } from "../cockpit-parts.ts";
import type { Materials } from "../materials.ts";
import { addRimBrakes } from "../metal/brakes.ts";
import { chainStayOf, metalTubes } from "../metal/skins.ts";
import { barOutlets, shifted } from "../road-cockpit.ts";
import type { Control } from "../road-model.ts";
import type { Tube } from "../road/blend.ts";
import type { Port } from "../road/derailleurs.ts";
import type { Exits } from "../road/tape.ts";
import { ROAD_BRAKE_RIM } from "../road/wheel.ts";
import { at, v3 } from "../shapes.ts";
import { addMesh, curve, line, mergeMeshes, sweep } from "../tubes.ts";
import { STEM } from "./cockpit.ts";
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

/**
 * Start of the last housing, towards the rear derailleur, or of the wire of an
 * electric one, which comes out of the chain stay
 */
export function rearPort(g: BikeGeometry, control: Control): Port {
  const stay = chainStayOf(PACER, g);
  const d = REAR_STOP;
  const axis = heading(stay, d).negate();
  // It passes outside of the dropout
  axis.z += 0.12;
  if (control === "wire") axis.y -= 0.35;
  const gap = control === "wire" ? -1 : GAP;
  return {
    point: beside(stay, d - 5, REAR_ANGLE, gap),
    axis: axis.normalize(),
  };
}

/** From the bottom bracket to a cable around its shell */
const AROUND = 23.5;

/**
 * Where the cable of the front derailleur leaves the shell, behind the seat
 * tube, from the bottom bracket
 */
export const frontWire = ({ seatAxis: { x, y } }: BikeGeometry) =>
  v3(-y * AROUND, x * AROUND, 5);

/** Where the housings leave the tape */
export const EXITS: Exits = { brake: 1.9, shift: 1.1 };

/** Brakes and derailleurs, whose cables are outside of the frame */
export function createCables(
  m: Materials,
  g: BikeGeometry,
  control: Control,
  cockpit: Cockpit,
  single: boolean,
  parts: CockpitParts,
): THREE.Group {
  const group = new THREE.Group();
  const { head, top, down, seat, seatStays } = metalTubes(PACER, g, 0);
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
  const { bar, foot } = stemPlace(g, cockpit, parts.stem, STEM.base);
  const { solids, outlet, lead } = barOutlets(
    cockpit,
    bar,
    parts,
    control,
    true,
  );
  const flat = cockpit.kind === "flat";
  const from = (u: number, v: number, z: number) =>
    bar
      .clone()
      .addScaledVector(at(g.steerNormal), u)
      .addScaledVector(at(g.steerAxis), -v)
      .setZ(z);
  const steerer = at(g.s);
  const loom = new Loom(group, m, [
    ...[head, top, down, seat].map(tubeSolid),
    ...seatStays.map(tubeSolid),
    ...solids,
    // Stem, spacers and seatpost
    rounded([bar, foot], 18),
    rounded([steerer, foot], 19),
    rounded([at(g.j), at(along(g.j, g.seatAxis, 60))], 15),
    column(at(along(g.j, g.seatAxis, -9)), at(along(g.j, g.seatAxis, 9)), 21.6),
  ]);
  const arm = rounded(
    [front.bolt.clone().addScaledVector(front.out, 18), front.cable],
    13,
  );

  // Front brake: behind the other ones, from the left lever
  const left = outlet(-1, EXITS.brake);
  loom.lay({
    from: left,
    to: { point: front.cable, direction: front.entry.clone().negate() },
    route: [
      ...lead(left),
      from(16, -22, -40),
      from(22, -42, 10),
      from(-8, -90, 38),
      front.cable.clone().addScaledVector(front.entry, 45),
    ],
    ferrules: [flat, true],
  });

  // Rear brake: bare above the top tube, between two stops
  const above = Math.PI / 2;
  const ends = [84, top.length - 82];
  for (const d of ends) addStop(group, m, top, d, above);
  wire(beside(top, ends[0], above), beside(top, ends[1], above));
  // Rubber rings, which keep the cable away from the paint
  const long = ends[1] - ends[0];
  for (const part of [0.36, 0.5, 0.64]) {
    const d = ends[0] + part * long;
    const dir = heading(top, d).multiplyScalar(1.6);
    const place = beside(top, d, above);
    addMesh(
      group,
      sweep(line(place.clone().sub(dir), place.clone().add(dir)), 2.4, {
        sides: 16,
      }),
      m.rubber,
    );
  }
  const right = outlet(1, EXITS.brake);
  loom.lay({
    from: right,
    to: {
      point: beside(top, ends[1] + 7, above),
      direction: heading(top, ends[1]).negate(),
    },
    route: [
      ...lead(right),
      from(24, -14, 20),
      from(16, -34, -34),
      from(-46, -56, -42),
      beside(top, ends[1] + 52, above, 14).setZ(-26),
    ],
    ferrules: [flat, true],
  });
  loom.lay({
    from: {
      point: beside(top, ends[0] - 7, above),
      direction: heading(top, ends[0]).negate(),
    },
    to: { point: rear.cable, direction: rear.entry.clone().negate() },
    route: [
      beside(top, ends[0] - 40, above, 9).setZ(-12),
      at(g.j).add(v3(-4, -8, -27)),
      rear.cable.clone().addScaledVector(rear.entry, 45),
    ],
    ferrules: [true, true],
  });
  const sides = shifted(control, single);
  if (!sides.length) return mergeMeshes(group);

  // Derailleurs: each one goes around the front of the head tube and back
  const stop = down.length - 86;
  const guide = (side: number) => at(g.bb).add(v3(-2, -23.5, side * 7));
  for (const side of sides) {
    const angle = side > 0 ? -0.35 : Math.PI + 0.35;
    const place = beside(down, stop, angle);
    const dir = heading(down, stop);
    const outer = side > 0 ? 0 : 9;
    addAdjuster(group, m, down, stop, angle);
    const start = outlet(side, EXITS.shift, true);
    loom.lay({
      from: start,
      to: {
        point: place.clone().addScaledVector(dir, 13),
        direction: dir.clone().negate(),
      },
      route: [
        ...lead(start),
        // The shifter of a flat bar already leads it to the middle
        ...(flat ? [] : [from(26 + outer, -10, side * 22)]),
        from(38 + outer, -52, -side * 32),
        from(8 + outer, -108, -side * 20),
        place
          .clone()
          .addScaledVector(dir, 74)
          .add(v3(8, 0, side * 8)),
      ],
      radius: SHIFT,
      ferrules: [false, true],
      avoid: [arm],
    });
    wire(
      place,
      beside(down, 60, side > 0 ? -1.1 : Math.PI + 1.1, 3),
      guide(side),
    );
  }
  if (!single) {
    // Behind the shell, up to the front derailleur
    const end = frontWire(g);
    const last = Math.atan2(end.y, end.x);
    const first = Math.atan2(-AROUND, -2);
    const turn = (last - first - 2 * Math.PI) % (2 * Math.PI);
    wire(
      ...Array.from({ length: 9 }, (_, i) => {
        const a = first + (i / 8) * turn;
        const z = THREE.MathUtils.lerp(-7, end.z, i / 8);
        return at(g.bb).add(v3(AROUND * Math.cos(a), AROUND * Math.sin(a), z));
      }),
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
  return mergeMeshes(group);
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
