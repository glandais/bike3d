import * as THREE from "three";
import type { BarShape, HoodShape } from "../road/cockpit.ts";
import type { Solid } from "../sculpt.ts";

type Triple = [x: number, y: number, z: number];

/** What the hands hold, on the right half of a bar */
export interface Holds {
  /** From the stem to the end */
  half: Triple[];
  /** Where the hands are the most: on the grips, or on the drops */
  radius: number;
  /**
   * Half sizes, ahead and upwards, at a distance from the stem along a bar of
   * this length, mm; default: the radius everywhere
   */
  girth?: (at: number, length: number) => [ahead: number, up: number];
  flat?: boolean;
  /** solids: the hood, then its blade and paddles, in the axes of the lever */
  lever?: {
    hood: HoodShape;
    bar: BarShape;
    solids: () => [hood: Solid, blade: Solid];
  };
}

/** Half a bar, and how thick it is along it */
export type HalfTube = Required<Pick<Holds, "half" | "girth">>;

/** Tells where a bar is, among the parts of a cockpit: it is not drawn */
export class BarPlace extends THREE.Object3D {
  readonly holds: Holds;

  constructor(holds: Holds, center?: THREE.Vector3) {
    super();
    this.holds = holds;
    if (center) this.position.copy(center);
  }
}

/** A bare bar, thinner after the stem, then its tape or its grips */
export const thinner =
  (
    clamp: number,
    [bare, ...taper]: [radius: number, from: number, to: number],
    [covered, start]: [radius: number, start: (length: number) => number],
  ): NonNullable<Holds["girth"]> =>
  (at, length) => {
    const thin = THREE.MathUtils.smoothstep(at, ...taper);
    const r =
      at > start(length) ? covered : THREE.MathUtils.lerp(clamp, bare, thin);
    return [r, r];
  };

export function findBar(cockpit: THREE.Object3D): BarPlace | null {
  let found: BarPlace | null = null;
  cockpit.traverse((o) => {
    if (o instanceof BarPlace) found = o;
  });
  return found;
}
