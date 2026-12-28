import * as THREE from "three";
import type { Cockpit } from "../cockpit.ts";
import type { BikeGeometry } from "../geometry.ts";
import { createFlatBar } from "./flat-bar.ts";
import { createIntegratedCockpit } from "./integrated.ts";
import type { Materials } from "./materials.ts";
import { type StemShape, createStem, fitStem } from "./metal/stem.ts";
import { at } from "./shapes.ts";

/** Track bike without brakes: its stem with its drop bar, or another bar */
export function createTrackCockpit(
  m: Materials,
  g: BikeGeometry,
  cockpit: Cockpit,
  shape: StemShape,
  /** Its own bar, around a point */
  addDrops: (group: THREE.Group, bar: THREE.Vector3) => void,
): THREE.Group {
  if (cockpit.kind === "integrated") {
    const place = { top: at(g.s), base: shape.base };
    return createIntegratedCockpit(m, g, cockpit, place);
  }
  const { stem, bar } = createStem(m, g, fitStem(shape, cockpit));
  const group = new THREE.Group().add(stem);
  if (cockpit.kind === "flat") {
    const flat = createFlatBar(m, cockpit);
    flat.position.copy(bar);
    return group.add(flat);
  }
  addDrops(group, bar);
  return group;
}
