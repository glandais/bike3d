import * as THREE from "three";
import type { BarShape, HoodShape } from "../road/cockpit.ts";

type Triple = [x: number, y: number, z: number];

/** What the hands hold, on the right half of a bar */
export interface Holds {
  /** From the stem to the end */
  half: Triple[];
  radius: number;
  flat?: boolean;
  lever?: { hood: HoodShape; bar: BarShape };
}

/** Tells where a bar is, among the parts of a cockpit: it is not drawn */
export class BarPlace extends THREE.Object3D {
  readonly holds: Holds;

  constructor(holds: Holds, center?: THREE.Vector3) {
    super();
    this.holds = holds;
    if (center) this.position.copy(center);
  }
}

export function findBar(cockpit: THREE.Object3D): BarPlace | null {
  let found: BarPlace | null = null;
  cockpit.traverse((o) => {
    if (o instanceof BarPlace) found = o;
  });
  return found;
}
