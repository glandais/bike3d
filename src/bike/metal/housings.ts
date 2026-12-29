import * as THREE from "three";
import { along, type BikeGeometry } from "../../geometry.ts";
import {
  type Held,
  Loom,
  clampSolid,
  column,
  rounded,
  tubeSolid,
} from "../housings.ts";
import type { Materials } from "../materials.ts";
import { at, v3 } from "../shapes.ts";
import type { HalfBar } from "./bars.ts";
import type { addRimBrakes } from "./brakes.ts";
import type { MetalTubes } from "./frame.ts";
import { type StemShape, stemBar, stemFoot } from "./stem.ts";

interface TrackCockpit {
  stem: StemShape;
  bar: HalfBar;
  /** Start of the housing on each side: at a lever, or out of the tape */
  outlet: (side: number) => Held;
  /** There is a metal end there */
  ferrule: boolean;
  /** Of the seatpost */
  post: number;
}

/** Housings of both brakes, all along the top tube at the rear */
export function addTrackHousings(
  group: THREE.Group,
  m: Materials,
  g: BikeGeometry,
  { head, seat, top, down, seatStays }: MetalTubes,
  { front, rear }: ReturnType<typeof addRimBrakes>,
  { stem, bar: half, outlet, ferrule, post }: TrackCockpit,
  {
    angle,
    from: first,
    to: last,
  }: {
    /** Around the top tube */
    angle: number;
    /** Along it, from the seat tube: where the housing is held */
    from: number;
    to: number;
  },
): void {
  const bar = stemBar(g, stem);
  const foot = stemFoot(g, stem);
  const loom = new Loom(group, m, [
    ...[head, seat, top, down, ...seatStays].map(tubeSolid),
    clampSolid(bar),
    rounded([bar, foot], 17.5),
    rounded([at(g.s), foot], 18.4),
    rounded([at(g.j), at(along(g.j, g.seatAxis, 80))], post + 1),
    // Clamp of the seatpost
    column(
      at(along(g.j, g.seatAxis, -9)),
      at(along(g.j, g.seatAxis, 9)),
      post + 8,
    ),
    ...[1, -1].map((z) =>
      rounded(
        half.map(([x, y, w]) => bar.clone().add(v3(x, y, z * w))),
        12,
      ),
    ),
  ]);
  const from = (u: number, v: number, z: number) =>
    bar
      .clone()
      .addScaledVector(at(g.steerNormal), u)
      .addScaledVector(at(g.steerAxis), -v)
      .setZ(z);
  const [right, left] = [1, -1].map(outlet);
  /** Straight out of it */
  const ahead = ({ point, direction }: Held) =>
    point.clone().addScaledVector(direction, 28);

  loom.lay({
    from: left,
    to: { point: front.cable, direction: front.entry.clone().negate() },
    route: [
      ahead(left),
      from(56, -58, -8),
      from(24, -106, 26),
      front.cable.clone().addScaledVector(front.entry, 50),
    ],
    ferrules: [ferrule, true],
  });

  // Held along the top tube
  const on = (d: number): Held => {
    const t = d / top.length;
    const { axis, out } = top.point(t, angle);
    const next = top.point(t - 0.01, angle);
    const point = axis.clone().add(out);
    return {
      point: point.clone().addScaledVector(out, 2.6 / out.length()),
      direction: next.axis.add(next.out).sub(point).normalize(),
    };
  };
  const [start, end] = [on(last), on(first)];
  const off = on(first).point.sub(top.point(first / top.length, angle).axis);
  off.normalize();
  const lead = loom.bend({
    from: right,
    to: start,
    route: [
      ahead(right),
      from(48, -46, 6),
      from(6, -66, -34),
      start.point
        .clone()
        .addScaledVector(start.direction, -46)
        .addScaledVector(off, 4)
        .setZ(-16),
    ],
  });
  const straight = Array.from(
    { length: 40 },
    (_, i) => on(last + ((first - last) * i) / 39).point,
  );
  const tail = loom.bend({
    from: end,
    to: { point: rear.cable, direction: rear.entry.clone().negate() },
    // On the left of the seat tube
    route: [
      at(along(g.j, g.seatAxis, off.y > 0 ? -4 : -50))
        .add(v3(2))
        .setZ(-post - 14),
      rear.cable.clone().addScaledVector(rear.entry, 50),
    ],
  });
  const before = right.hidden ? [right.hidden] : [];
  loom.draw([...before, ...lead, ...straight.slice(1), ...tail.slice(1)], {
    ferrules: [ferrule, true],
  });
}
