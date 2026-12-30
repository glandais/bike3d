import * as THREE from "three";
import { type Cockpit, COCKPITS } from "../../cockpit.ts";
import { type BikeGeometry, distance, headTubeTop } from "../../geometry.ts";
import { carbonFork, carbonFrame } from "../carbon/skins.ts";
import { barCenter } from "../carbon/stem.ts";
import {
  BRAKE,
  type Held,
  Loom,
  SHIFT,
  addClasp,
  addGrommet,
  rounded,
  tubeSolid,
} from "../housings.ts";
import { type CockpitParts, stemPlace } from "../cockpit-parts.ts";
import type { Materials } from "../materials.ts";
import { fitStem, stemBar } from "../metal/stem.ts";
import { barOutlets } from "../road-cockpit.ts";
import type { Control } from "../road-model.ts";
import type { Exits } from "../road/tape.ts";
import { at, v3 } from "../shapes.ts";
import { addMesh, line, mergeMeshes, sweep } from "../tubes.ts";
import { STEM } from "./cockpit.ts";
import { TEAMMACHINE } from "./shape.ts";

/**
 * From the end of the down tube to the plate where the hoses go in, farther
 * when the head tube is short
 */
const plateOf = (crown: number) => 92 + 1.1 * Math.max(0, 135 - crown);

/** Where they leave the tape */
export const EXITS: Exits = { brake: 1.75, shift: 2.25 };

/**
 * They all pass on the left of the head tube: into the fork for the front
 * brake, and behind it into the top of the down tube for the other ones
 */
export function createHoses(
  m: Materials,
  g: BikeGeometry,
  control: Control,
  cockpit: Cockpit,
  single: boolean,
  parts: CockpitParts,
): THREE.Group {
  const group = new THREE.Group();
  const { head, down, top } = carbonFrame(TEAMMACHINE, g);
  const { all: fork, middle } = carbonFork(TEAMMACHINE, g);
  const { bar, foot } = stemPlace(g, cockpit, parts.stem, STEM.base);
  const { usual } = COCKPITS.teammachine;
  const { solids, outlet, lead } = barOutlets(cockpit, bar, parts, control);
  const loom = new Loom(group, m, [
    ...[head, down, top, ...fork].map(tubeSolid),
    ...solids,
    rounded([bar, foot], 17),
    rounded([at(headTubeTop(g)), foot], 19),
  ]);
  /** From its own bar to this one */
  const moved = bar.clone().sub(stemBar(g, fitStem(STEM, usual)));
  /**
   * From the middle of the top of the head tube, for its own bar: the closer to
   * the bar, the more it moves with it
   */
  const from = (u: number, v: number, z: number) => {
    const near = Math.min(1, u / 70) * Math.min(1, Math.max(0, 1 + v / 60));
    return barCenter(g, [u, v]).addScaledVector(moved, near).setZ(z);
  };
  const crown = distance(headTubeTop(g), g.c);

  // Shoulder of the left blade
  const shoulder = middle(30, -34);
  const axis = v3(-0.1, -0.86, 0.5).normalize();
  const place = shoulder.clone().addScaledVector(axis, -7);
  const front: Held = { point: place, direction: axis };
  const left = outlet(-1, EXITS.brake);
  loom.lay({
    from: left,
    to: front,
    route: [
      ...lead(left),
      from(72, -10, -44),
      from(46, -0.4 * crown, -42),
      from(30, -0.8 * crown, -42),
    ],
  });
  addGrommet(group, m, front);

  // Plate with holes, side by side
  const d = down.length - plateOf(crown);
  const { axis: inside, out } = down.point(d / down.length, Math.PI / 2);
  const up = out.clone().normalize();
  const dir = down.point(1, 0).axis.sub(down.point(0, 0).axis).normalize();
  const surface = inside.add(out);
  const plate = (a: number) =>
    surface.clone().addScaledVector(dir, a).addScaledVector(up, 0.4);
  addMesh(
    group,
    sweep(line(plate(-16), plate(14)), () => [9.5, 1.6], {
      sides: 32,
      roundness: 0.5,
    }),
    m.molded,
  );
  const hole = (z: number): Held => ({
    point: surface.clone().addScaledVector(up, 3.4).setZ(z),
    direction: dir
      .clone()
      .multiplyScalar(-0.82)
      .addScaledVector(up, -0.42)
      .add(v3(0, 0, 0.39)),
  });
  type Hole = [side: number, z: number, radius: number];
  const holes: Hole[] =
    control === "cable"
      ? [
          [1, 6, BRAKE],
          [1, 0, SHIFT],
          ...(single ? [] : [[-1, -6, SHIFT] as Hole]),
        ]
      : [[1, 0, BRAKE]];
  const laid = holes.map(([side, z, radius], i) => {
    const to = hole(z);
    addGrommet(group, m, to, radius);
    const shifter = radius === SHIFT;
    const start = outlet(side, EXITS[shifter ? "shift" : "brake"], shifter);
    return loom.lay({
      from: start,
      to,
      route: [
        ...lead(start),
        ...(side > 0 ? [from(74 - 6 * i, -10 - 5 * i, 24)] : []),
        from(62 - 6 * i, -18 - 5 * i, -26),
        from(8 - 6 * i, -52 - 2 * i, -36),
        to.point
          .clone()
          .addScaledVector(dir, 34)
          .addScaledVector(up, 14)
          .setZ(-26),
      ],
      radius,
    });
  });
  // Small clip which holds two of them together
  if (laid.length > 1) addClasp(group, m, laid[0], laid[1], 0.5);
  return mergeMeshes(group);
}
