import * as THREE from "three";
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
  barSolid,
  rounded,
  tapeEnd,
  tubeSolid,
} from "../housings.ts";
import type { Materials } from "../materials.ts";
import { stemBar, stemFoot } from "../metal/stem.ts";
import type { Control } from "../road-model.ts";
import { at, v3 } from "../shapes.ts";
import { addMesh, line, mergeMeshes, sweep } from "../tubes.ts";
import { BAR, STEM } from "./cockpit.ts";
import { TEAMMACHINE } from "./shape.ts";

/**
 * From the end of the down tube to the plate where the hoses go in, farther
 * when the head tube is short
 */
const plateOf = (crown: number) => 92 + 1.1 * Math.max(0, 135 - crown);

/**
 * They all pass on the left of the head tube: into the fork for the front
 * brake, and behind it into the top of the down tube for the other ones
 */
export function createHoses(
  m: Materials,
  g: BikeGeometry,
  control: Control,
): THREE.Group {
  const group = new THREE.Group();
  const { head, down, top } = carbonFrame(TEAMMACHINE, g);
  const { all: fork, middle } = carbonFork(TEAMMACHINE, g);
  const bar = stemBar(g, STEM);
  const foot = stemFoot(g, STEM);
  const loom = new Loom(group, m, [
    ...[head, down, top, ...fork].map(tubeSolid),
    barSolid(bar, BAR),
    rounded([bar, foot], 17),
    rounded([at(headTubeTop(g)), foot], 19),
  ]);
  /** From the middle of the top of the head tube */
  const from = (u: number, v: number, z: number) =>
    barCenter(g, [u, v]).setZ(z);
  const crown = distance(headTubeTop(g), g.c);

  // Shoulder of the left blade
  const shoulder = middle(30, -34);
  const axis = v3(-0.1, -0.86, 0.5).normalize();
  const place = shoulder.clone().addScaledVector(axis, -7);
  const front: Held = { point: place, direction: axis };
  loom.lay({
    from: tapeEnd(bar, BAR, -1, 1.7),
    to: front,
    route: [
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
  const holes: [side: number, z: number, radius: number][] =
    control === "cable"
      ? [
          [1, 6, BRAKE],
          [1, 0, SHIFT],
          [-1, -6, SHIFT],
        ]
      : [[1, 0, BRAKE]];
  const laid = holes.map(([side, z, radius], i) => {
    const to = hole(z);
    addGrommet(group, m, to, radius);
    return loom.lay({
      from: tapeEnd(bar, BAR, side, 1.75 + 0.35 * i),
      to,
      route: [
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
