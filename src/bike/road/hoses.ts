import * as THREE from "three";
import { along, type BikeGeometry, headTubeTop } from "../../geometry.ts";
import {
  BRAKE,
  type Held,
  Loom,
  SHIFT,
  addGrommet,
  barSolid,
  rounded,
  tapeEnd,
} from "../housings.ts";
import type { Materials } from "../materials.ts";
import type { Control } from "../road-model.ts";
import { at, v3 } from "../shapes.ts";
import { mergeMeshes } from "../tubes.ts";
import { CUSTOM_BAR, handlebarCenter } from "./cockpit.ts";

/** Holes of the cover of the headset, around the spacers: from the front */
const HOLES = { brake: 0.42, shift: 0.98 };

/** From the bar to the cover of the headset, under the stem */
export function createRoadHoses(
  m: Materials,
  g: BikeGeometry,
  control: Control,
): THREE.Group {
  const group = new THREE.Group();
  const top = headTubeTop(g);
  const bar = at(handlebarCenter(g));
  const up = at(g.steerAxis).negate();
  const ahead = at(g.steerNormal);
  const foot = at(along(top, g.steerAxis, -40));
  const loom = new Loom(group, m, [
    barSolid(bar, CUSTOM_BAR),
    rounded([bar, foot], 15.5),
    rounded([at(top), foot], 19.2),
  ]);

  const hole = (angle: number): Held => {
    const out = ahead
      .clone()
      .multiplyScalar(Math.cos(angle))
      .add(v3(0, 0, Math.sin(angle)));
    return {
      point: at(top).addScaledVector(out, 23.4).addScaledVector(up, 3.4),
      direction: out.multiplyScalar(-0.62).addScaledVector(up, -0.78),
    };
  };
  const lay = (side: number, angle: number, around: number, radius: number) => {
    const to = hole(side * angle);
    const from = tapeEnd(bar, CUSTOM_BAR, side, around);
    const low = radius === BRAKE ? 0 : -7;
    loom.lay({
      from,
      to,
      route: [
        bar
          .clone()
          .addScaledVector(up, -22 + low)
          .addScaledVector(ahead, -14 + 2 * low)
          .setZ(side * (44 - low)),
        to.point.clone().addScaledVector(to.direction, -26),
      ],
      radius,
    });
    addGrommet(group, m, to, radius);
  };
  for (const side of [1, -1]) {
    lay(side, HOLES.brake, 1.75, BRAKE);
    if (control === "cable") lay(side, HOLES.shift, 2.35, SHIFT);
  }
  return mergeMeshes(group);
}
