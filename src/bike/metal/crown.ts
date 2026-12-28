import * as THREE from "three";
import type { BikeGeometry } from "../../geometry.ts";
import type { Materials } from "../materials.ts";
import { at, v3 } from "../shapes.ts";
import { addMesh, plate, rounded, sleeve } from "../tubes.ts";
import { type CrownFork, bladePoint } from "./forks.ts";

export interface CrownLugs {
  /** From the crown along the blades: length of the sockets, and their points */
  length: number;
  point: number;
  /** Points ahead and behind too */
  corners?: number;
  thickness?: number;
  /** Outline of the flat ends of the blades around the axle, and its radii */
  tip?: [x: number, y: number, r: number][];
}

const TIP: NonNullable<CrownLugs["tip"]> = [
  [-7, 38, 3],
  [6, 38, 3],
  [8, 16, 6],
  [10.5, 4, 4],
  [10.5, -8, 3],
  [5, -11, 1.4],
  [4.8, 0, 4.4],
  [-4.8, 0, 4.4],
  [-5, -11, 1.4],
  [-10.5, -8, 3],
  [-10.5, 4, 4],
  [-8, 16, 6],
];

/** Pointed sockets of the crown around the blades, and their flat ends */
export function addCrown(
  group: THREE.Group,
  g: BikeGeometry,
  { paint }: Materials,
  shape: CrownFork,
  { length, point, corners = 0, thickness = 1.8, tip = TIP }: CrownLugs,
): void {
  const start = shape.top ? shape.top + 0.3 : shape.crown.below + 2;
  const size = (sizes: CrownFork["fore"]) => sizes[0][1];
  for (const side of [1, -1]) {
    const blade = bladePoint(g, shape, side);
    const origin = blade.at(start);
    const axis = blade
      .at(start + 30)
      .sub(origin)
      .normalize();
    const { body } = sleeve(origin, axis, v3(0, 0, 1), {
      radius: [size(shape.lateral), size(shape.fore)],
      thickness,
      sides: 72,
      edge: (a) =>
        length +
        point * Math.abs(Math.cos(a)) ** 7 +
        corners * Math.abs(Math.sin(a)) ** 9,
    });
    addMesh(group, body, paint);

    // Around the axle, seen from the side; the slot is open downwards
    const outline = rounded(tip);
    const [z0, z1] = [50, 56].map((z) => side * z).sort((a, b) => a - b);
    const end = blade
      .at(blade.length - 30)
      .sub(at(g.f))
      .setZ(0)
      .normalize();
    const place = new THREE.Matrix4()
      .makeBasis(v3(end.y, -end.x), end, v3(0, 0, 1))
      .setPosition(at(g.f));
    addMesh(group, plate(outline, z0, z1, 0.8, 10).applyMatrix4(place), paint);
  }
}
