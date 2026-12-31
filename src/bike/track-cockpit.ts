import * as THREE from "three";
import type { Cockpit } from "../cockpit.ts";
import type { BikeGeometry } from "../geometry.ts";
import {
  type CockpitParts,
  TRACK_DROPS,
  createStemPart,
  dropsOf,
  flatOf,
  stemPlace,
} from "./cockpit-parts.ts";
import { createFlatBar } from "./flat-bar.ts";
import { BRAKE, type Held, tapeEnd } from "./housings.ts";
import { createIntegratedCockpit } from "./integrated.ts";
import type { Materials } from "./materials.ts";
import type { HalfBar } from "./metal/bars.ts";
import { addLevers, leverCable } from "./metal/brakes.ts";
import type { StemShape } from "./metal/stem.ts";
import { BarPlace } from "./rider/bar-place.ts";
import { createHandlebar } from "./road/cockpit.ts";
import { CUSTOM_HOOD } from "./road/hoods.ts";
import { at } from "./shapes.ts";
import { mergeMeshes } from "./tubes.ts";

/** Where the housing of a brake leaves the tape, see Exits */
const EXIT = 1.9;

/** Stem and bar of a track bike, with the levers of its brakes if it has some */
export function createTrackCockpit(
  m: Materials,
  g: BikeGeometry,
  cockpit: Cockpit,
  parts: CockpitParts,
  /** Height of the stem above the head tube, without spacers */
  base: number,
  brakes = false,
): THREE.Group {
  if (cockpit.kind === "integrated") {
    return createIntegratedCockpit(m, g, cockpit, { top: at(g.s), base });
  }
  const { stem, bar } = createStemPart(m, g, cockpit, parts.stem, { base });
  const group = new THREE.Group().add(stem);
  const addDrops = TRACK_DROPS[parts.bar];
  const flat = flatOf(parts.bar, cockpit);
  if (cockpit.kind === "flat" && flat) {
    const pieces = new THREE.Group();
    flat.add(pieces, m, bar, flat.half);
    if (brakes) addLevers(pieces, m, bar, flat.half, flat.levers);
    const { half, girth } = flat;
    const holds = { half, radius: 15.4, girth, flat: true };
    const place = new BarPlace(holds, bar);
    return group.add(mergeMeshes(pieces), place);
  }
  if (cockpit.kind === "drop" && addDrops) {
    const { half, girth } = addDrops(group, m, bar, cockpit);
    return group.add(new BarPlace({ half, radius: 14.5, girth }, bar));
  }
  const other =
    cockpit.kind === "flat"
      ? createFlatBar(m, cockpit)
      : createHandlebar(
          m,
          null,
          dropsOf(parts.bar, cockpit),
          brakes ? CUSTOM_HOOD : undefined,
          () => (brakes ? [{ angle: EXIT, radius: BRAKE }] : []),
        );
  other.position.copy(bar);
  return group.add(other);
}

/** Where the housings of the brakes start: see addTrackHousings */
export function trackLevers(
  g: BikeGeometry,
  cockpit: Cockpit,
  parts: CockpitParts,
  base: number,
): {
  stem: StemShape;
  bar: HalfBar;
  outlet: (side: number) => Held;
  ferrule: boolean;
} {
  const { shape: stem, bar } = stemPlace(g, cockpit, parts.stem, base);
  const flat = cockpit.kind === "flat" ? flatOf(parts.bar, cockpit) : null;
  if (flat) {
    const { half, levers } = flat;
    const outlet = (side: number) => leverCable(half, bar, levers, side);
    return { stem, bar: half, outlet, ferrule: true };
  }
  const drops = dropsOf(parts.bar, cockpit);
  const outlet = (side: number) => tapeEnd(bar, drops, side, EXIT);
  return { stem, bar: drops.points, outlet, ferrule: false };
}
