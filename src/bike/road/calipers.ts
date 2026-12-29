import * as THREE from "three";
import type { RoadParts } from "../../sim/road/parts.ts";
import { type Point, along } from "../../geometry.ts";
import type { Materials } from "../materials.ts";
import {
  type Part,
  at,
  curveThrough,
  ellipse,
  keep,
  sweep,
} from "../shapes.ts";
import type { CaliperShape } from "./caliper-parts.ts";
import { SHIMANO } from "./caliper-shimano.ts";
import { SRAM } from "./caliper-sram.ts";
import { USUAL } from "./caliper-usual.ts";
import { FRONT_ROTOR_Z } from "./rotors.ts";
import { MOUNT, PISTON } from "./skins.ts";

/** Campagnolo has the usual one, for want of photos of its own */
export const CALIPERS = {
  shimano: SHIMANO,
  sram: SRAM,
  usual: USUAL,
} satisfies Record<string, CaliperShape>;

export type CaliperName = keyof typeof CALIPERS;

/** The disc brakes come with the groupset, whatever the bike */
export const caliperOf = ({ style }: Pick<RoadParts, "style">): CaliperName =>
  style === "sram" || style === "shimano" ? style : "usual";

/**
 * Flat mount caliper around a rotor, and its hose. dir: from the axle, along
 * the stay or the blade which carries it; the caliper is on its left. inlet:
 * where the hose goes in the blade.
 */
export function addCaliper(
  part: Part,
  m: Materials,
  name: CaliperName,
  axle: Point,
  dir: Point,
  rotorZ: number,
  inlet?: THREE.Vector3,
): void {
  const normal = { x: -dir.y, y: dir.x };
  const front = rotorZ === FRONT_ROTOR_Z;
  const shape = CALIPERS[name];
  const caliper = keep(`caliper ${name} ${front}`, () => shape.build(m, front));
  const place = (x: number, y: number, z: number) =>
    at(along(along(axle, dir, x), normal, y), rotorZ + z);
  caliper.position.copy(place(PISTON.x, MOUNT, 0));
  caliper.rotation.z = Math.atan2(dir.y, dir.x);
  part.add(caliper);

  const points = shape.hose[front ? "front" : "rear"].map(([x, y, z]) =>
    place(PISTON.x + x, MOUNT + y, z),
  );
  if (inlet) points.push(inlet);
  part.solid(
    sweep(curveThrough(points), {
      section: ellipse(2.5),
      segments: 28,
      radial: 10,
    }),
    m.housing,
  );
}
