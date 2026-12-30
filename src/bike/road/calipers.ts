import * as THREE from "three";
import type { RoadParts } from "../../sim/road/parts.ts";
import { type Point, along } from "../../geometry.ts";
import { BRAKE } from "../housings.ts";
import type { Materials } from "../materials.ts";
import {
  type Part,
  at,
  curveThrough,
  ellipse,
  keep,
  splined,
  sweep,
} from "../shapes.ts";
import { sweep as tubeAround } from "../tubes.ts";
import { type Tube, blendedDistance } from "./blend.ts";
import { type CaliperShape, throughBolts } from "./caliper-parts.ts";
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
 * the stay or the blade which carries it; the caliper is on its left. into:
 * this stay or this blade, then what melts into it: the hose goes in there.
 */
export function addCaliper(
  part: Part,
  m: Materials,
  name: CaliperName,
  axle: Point,
  dir: Point,
  rotorZ: number,
  into: Tube[],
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

  if (!front) {
    const bolts = throughBolts(m, (x, y, z) => {
      const p = place(PISTON.x + x, MOUNT + y, z);
      return blendedDistance(into, p.x, p.y, p.z);
    });
    bolts.position.copy(caliper.position);
    bolts.rotation.copy(caliper.rotation);
    part.add(bolts);
  }

  const start = shape.hose.map(([x, y, z]) =>
    place(PISTON.x + x, MOUNT + y, z),
  );
  // Then to the middle of the tube
  const [d, length] = front ? [160, 14] : [174, 30];
  const ends = [d, d + length].map((far) => axisAt(into[0], axle, dir, far));
  const hose = curveThrough([...start, ...ends]);
  const inside = ({ x, y, z }: THREE.Vector3) => blendedDistance(into, x, y, z);
  const size = hose.getLength();
  let hole = 0.25 * size;
  while (hole < size - 1 && inside(hose.getPointAt(hole / size)) > 0) hole++;
  part.solid(
    sweep(hose, { section: ellipse(BRAKE), segments: 28, radial: 10 }),
    m.housing,
  );
  // Rubber around the hole, which the hose reaches nearly along the tube
  const around = Array.from({ length: 15 }, (_, i) =>
    hose.getPointAt(Math.min(1, (hole - 6 + 1.6 * i) / size)),
  );
  const swell = splined([0, 0.7], [0.3, 2.3], [0.6, 2.2], [1, 0.2]);
  part.solid(
    tubeAround(around, (t) => [BRAKE + swell(t), BRAKE + swell(t)], {
      sides: 20,
    }),
    m.rubber,
  );
}

/** Middle of the left side of a tube, that far from an axle along it */
function axisAt(
  tube: Tube,
  axle: Point,
  dir: Point,
  far: number,
): THREE.Vector3 {
  const axes = Array.from(
    { length: 241 },
    (_, i) => tube.point(i / 240, 0).axis,
  );
  const gap = ({ x, y }: THREE.Vector3) =>
    Math.abs((x - axle.x) * dir.x + (y - axle.y) * dir.y - far);
  return axes
    .filter(({ z }) => z < 0)
    .reduce((best, p) => (gap(p) < gap(best) ? p : best));
}
