import * as THREE from "three";
import type { Cockpit } from "../cockpit.ts";
import type { BikeGeometry } from "../geometry.ts";
import { type CockpitParts, dropsOf } from "./cockpit-parts.ts";
import { createFlatBar, flatOutlet, flatPoints } from "./flat-bar.ts";
import {
  BRAKE,
  type Held,
  Loom,
  SHIFT,
  addGrommet,
  barSolid,
  clampSolid,
  tapeEnd,
} from "./housings.ts";
import { createIntegratedCockpit } from "./integrated.ts";
import type { Materials } from "./materials.ts";
import { createHandlebar } from "./road/cockpit.ts";
import type { GpsScreen } from "./road/gps-screen.ts";
import type { Control } from "./road-model.ts";
import { type Controls, HOODS } from "./road/hoods.ts";
import { mountSolid } from "./road/mount.ts";
import type { Exits, Taped } from "./road/tape.ts";
import { at, v3 } from "./shapes.ts";
import { mergeMeshes } from "./tubes.ts";

/* Cockpit of a road bike: its own bar or another one */

interface OwnParts {
  parts: CockpitParts;
  /** Levers or shifters of the groupset */
  controls: Controls;
  /** With its spacers */
  stem: () => { stem: THREE.Object3D; bar: THREE.Vector3 };
  /** Under a one-piece cockpit: top of the head tube, and where it sits */
  top: THREE.Vector3;
  base: number;
  /** What remains of the headset without the stem, with the spacers */
  cover?: () => THREE.Object3D;
  /** Where the housings leave the tape, if they are not hidden in the bar */
  exits?: Exits;
  /** See RoadModel: the levers of a flat bar pull a cable */
  rimBrakes?: boolean;
}

export function createRoadCockpit(
  m: Materials,
  g: BikeGeometry,
  gps: GpsScreen,
  cockpit: Cockpit,
  own: OwnParts,
): THREE.Group {
  const { parts, controls, stem: create, top, base, cover } = own;
  const { rimBrakes = false, exits } = own;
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
          road: { gps, shifters: controls.shifters, rimBrakes },
        })
      : createHandlebar(m, gps, dropsOf(parts.bar, cockpit), hood, (side) =>
          exits ? tapedHoses(exits, controls, side) : [],
        );
  bar.position.copy(center);
  return group.add(stem, bar);
}

/** Hose of the brake, and housing of a shifter with a cable */
function tapedHoses(
  { brake, shift }: Exits,
  { shifters }: Controls,
  side: number,
): Taped[] {
  const gears = side > 0 ? shifters.right : shifters.left;
  const housing = shifters.kind === "trigger" && gears > 0;
  return [
    { angle: brake, radius: BRAKE },
    ...(housing ? [{ angle: shift, radius: SHIFT }] : []),
  ];
}

/** Where the hoses and the housings leave a bar */
export function barOutlets(
  cockpit: Cockpit,
  center: THREE.Vector3,
  { bar: name }: Pick<CockpitParts, "bar">,
  control: Control,
  rimBrakes = false,
) {
  const flat = cockpit.kind === "flat";
  const shape = dropsOf(name, cockpit);
  const bar = barSolid(center, {
    points: flat ? flatPoints(cockpit) : shape.points,
  });
  return {
    solids: [bar, clampSolid(center), mountSolid(center)],
    /** For the hoses which go in the stem, close under its clamp */
    bare: [bar, mountSolid(center)],
    /** angle: around a drop bar, see tapeEnd */
    outlet: (side: number, angle: number, shifter = false): Held =>
      flat
        ? flatOutlet(cockpit, center, side, {
            shifter,
            rimBrakes,
            cable: control === "cable",
          })
        : tapeEnd(center, shape, side, angle, shifter ? SHIFT : BRAKE),
    /** Start of the route: straight out of the lever of a flat bar */
    lead: ({ point, direction }: Held): THREE.Vector3[] =>
      flat ? [point.clone().addScaledVector(direction, 28)] : [],
  };
}

/** Of the ones which go into the stem, behind its clamp */
export const STEM_EXITS: Exits = { brake: 1.9, shift: 2.5 };

/** Sides whose lever pulls a derailleur, with a cable: right first */
export const shifted = (control: Control, single: boolean): number[] =>
  control === "cable" ? (single ? [1] : [1, -1]) : [];

/**
 * From the bar into the stem, through holes behind its clamp; under: places on
 * the lower side of the stem, for the brakes then for the derailleurs
 */
export function createStemHoses(
  m: Materials,
  g: BikeGeometry,
  { bare, outlet, lead }: ReturnType<typeof barOutlets>,
  under: [brake: THREE.Vector3, shift: THREE.Vector3],
  below: THREE.Vector3,
  control: Control,
  single: boolean,
): THREE.Group {
  const group = new THREE.Group();
  const loom = new Loom(group, m, bare);
  const lay = (side: number, shifter: boolean) => {
    const from = outlet(side, STEM_EXITS[shifter ? "shift" : "brake"], shifter);
    const radius = shifter ? SHIFT : BRAKE;
    const hole: Held = {
      point: under[shifter ? 1 : 0].clone().setZ(side * 9),
      direction: at(g.steerNormal)
        .multiplyScalar(-0.5)
        .addScaledVector(at(g.steerAxis), -0.62)
        .add(v3(0, 0, -0.6 * side))
        .normalize(),
    };
    const { point, direction } = hole;
    loom.lay({
      from,
      // Its end is hidden in the stem
      to: { point: point.clone().addScaledVector(direction, 9), direction },
      route: [
        ...lead(from),
        below
          .clone()
          .addScaledVector(at(g.steerNormal), shifter ? -8 : 0)
          .setZ(side * 38),
      ],
      radius,
    });
    addGrommet(group, m, hole, radius);
  };
  for (const side of [1, -1]) lay(side, false);
  for (const side of shifted(control, single)) lay(side, true);
  return mergeMeshes(group);
}
