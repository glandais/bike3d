import * as THREE from "three";
import type { BarSizes, Cockpit } from "../cockpit.ts";
import type { BikeGeometry } from "../geometry.ts";
import { createFlatBar, flatOutlet, flatPoints } from "./flat-bar.ts";
import { type Held, Loom, barSolid, tapeEnd } from "./housings.ts";
import { createIntegratedCockpit } from "./integrated.ts";
import type { Materials } from "./materials.ts";
import { type BarShape, createHandlebar, fitBar } from "./road/cockpit.ts";
import type { GpsScreen } from "./road/gps-screen.ts";
import { type Controls, HOODS } from "./road/hoods.ts";
import { at, v3 } from "./shapes.ts";
import { mergeMeshes } from "./tubes.ts";

/* Cockpit of a road bike: its own bar or another one */

interface OwnParts {
  /** Bar of the bike, and its sizes */
  bar: BarShape;
  usual: BarSizes;
  /** Levers or shifters of the groupset */
  controls: Controls;
  /** With its spacers */
  stem: () => { stem: THREE.Object3D; bar: THREE.Vector3 };
  /** Under a one-piece cockpit: top of the head tube, and where it sits */
  top: THREE.Vector3;
  base: number;
  /** What remains of the headset without the stem, with the spacers */
  cover?: () => THREE.Object3D;
}

export function createRoadCockpit(
  m: Materials,
  g: BikeGeometry,
  gps: GpsScreen,
  cockpit: Cockpit,
  { bar: shape, usual, controls, stem: create, top, base, cover }: OwnParts,
): THREE.Group {
  const group = new THREE.Group();
  const hood = HOODS[controls.hood];
  if (cockpit.kind === "integrated") {
    if (cover) group.add(cover());
    const place = { top, base, spacers: !cover, hood, gps };
    return group.add(createIntegratedCockpit(m, g, cockpit, place));
  }
  const { stem, bar: center } = create();
  const bar =
    cockpit.kind === "flat"
      ? createFlatBar(m, cockpit, {
          road: { gps, gears: controls.gears },
        })
      : createHandlebar(m, gps, fitBar(shape, usual, cockpit), hood);
  bar.position.copy(center);
  return group.add(stem, bar);
}

/** Where the hoses and the housings leave a bar */
export function barOutlets(
  cockpit: Cockpit,
  center: THREE.Vector3,
  own: BarShape,
  usual: BarSizes,
) {
  const flat = cockpit.kind === "flat";
  const shape = flat ? own : fitBar(own, usual, cockpit);
  return {
    solid: barSolid(center, {
      points: flat ? flatPoints(cockpit) : shape.points,
    }),
    /** angle: around a drop bar, see tapeEnd */
    outlet: (side: number, angle: number, shifter = false): Held =>
      flat
        ? flatOutlet(cockpit, center, side, shifter)
        : tapeEnd(center, shape, side, angle),
    /** Start of the route: straight out of the lever of a flat bar */
    lead: ({ point, direction }: Held): THREE.Vector3[] =>
      flat ? [point.clone().addScaledVector(direction, 28)] : [],
  };
}

/** From the bar into the stem, close under the bar; into: its place there */
export function createStemHoses(
  m: Materials,
  g: BikeGeometry,
  { solid, outlet, lead }: ReturnType<typeof barOutlets>,
  into: THREE.Vector3,
  below: THREE.Vector3,
): THREE.Group {
  const group = new THREE.Group();
  const loom = new Loom(group, m, [solid]);
  for (const side of [1, -1]) {
    const from = outlet(side, 1.9);
    loom.lay({
      from,
      to: {
        point: into.clone().setZ(side * 8),
        direction: at(g.steerNormal)
          .multiplyScalar(-0.62)
          .addScaledVector(at(g.steerAxis), -0.38)
          .add(v3(0, 0, -0.68 * side))
          .normalize(),
      },
      route: [...lead(from), below.clone().setZ(side * 38)],
    });
  }
  return mergeMeshes(group);
}
