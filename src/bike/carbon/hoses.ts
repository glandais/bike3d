import * as THREE from "three";
import type { BikeGeometry } from "../../geometry.ts";
import type { Materials } from "../materials.ts";
import { type Part, curveThrough, ellipse, rod, sweep } from "../shapes.ts";
import { barCenter } from "./stem.ts";

/** Place from the middle of the top of the head tube: see MouldedStem */
type Place = [u: number, v: number, z: number];

/** Hoses and housings outside of the frame, through some places */
export function addHoses(
  part: Part,
  m: Materials,
  g: BikeGeometry,
  hoses: Place[][],
): void {
  for (const places of hoses) {
    const path = curveThrough(
      places.map(([u, v, z]) => barCenter(g, [u, v]).setZ(z)),
    );
    part.solid(
      sweep(path, { section: ellipse(2.5, 2.5), segments: 64, radial: 14 }),
      m.black,
    );
    // Where it enters the frame
    const end = path.getPointAt(1);
    const dir = path.getTangentAt(1);
    part.solid(
      rod(
        end.clone().addScaledVector(dir, -7),
        end.clone().addScaledVector(dir, 5),
        4,
      ),
      m.rubber,
    );
  }
}

/** Holds two hoses together */
export function addTie(
  part: Part,
  m: Materials,
  g: BikeGeometry,
  [u, v, z]: Place,
  toward: [u: number, v: number],
): void {
  const place = barCenter(g, [u, v]).setZ(z);
  const dir = new THREE.Vector3()
    .subVectors(barCenter(g, toward), barCenter(g, [u, v]))
    .normalize();
  part.solid(
    rod(
      place.clone().addScaledVector(dir, -4.5),
      place.clone().addScaledVector(dir, 4.5),
      5.4,
    ),
    m.black,
  );
}
