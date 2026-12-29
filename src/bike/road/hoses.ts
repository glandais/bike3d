import * as THREE from "three";
import { type Cockpit, COCKPITS } from "../../cockpit.ts";
import { along, type BikeGeometry, headTubeTop } from "../../geometry.ts";
import {
  BRAKE,
  type Held,
  Loom,
  SHIFT,
  addGrommet,
  rounded,
} from "../housings.ts";
import type { Materials } from "../materials.ts";
import { barOutlets } from "../road-cockpit.ts";
import type { Control } from "../road-model.ts";
import { at, v3 } from "../shapes.ts";
import { mergeMeshes } from "../tubes.ts";
import { COVER, CUSTOM_BAR, handlebarCenter } from "./cockpit.ts";

/** Holes of the cover of the headset, around the spacers: from the front */
const HOLES = { brake: 0.42, shift: 0.98 };

/** Of the bar above the head tube, on the bike as it is at first */
const USUAL_HEIGHT = 29;

/** From the bar to the cover of the headset, under the stem */
export function createRoadHoses(
  m: Materials,
  g: BikeGeometry,
  control: Control,
  cockpit: Cockpit,
  single: boolean,
): THREE.Group {
  const group = new THREE.Group();
  const top = headTubeTop(g);
  const bar = at(handlebarCenter(g, cockpit));
  const { usual } = COCKPITS.road;
  const outlets = barOutlets(cockpit, bar, CUSTOM_BAR, usual);
  const up = at(g.steerAxis).negate();
  const ahead = at(g.steerNormal);
  const foot = at(along(top, g.steerAxis, -COVER - cockpit.spacers - 20));
  const loom = new Loom(group, m, [
    outlets.solid,
    rounded([bar, foot], 15.5),
    rounded([at(top), foot], 19.2),
  ]);

  const height = bar.clone().sub(at(top)).dot(up);
  /** 1 when the bar is close to the head tube: they come from the front */
  const low = THREE.MathUtils.clamp((USUAL_HEIGHT - height) / 28, 0, 1);
  const slope = THREE.MathUtils.lerp(0.9, -0.3, low);
  const hole = (angle: number): Held => {
    const out = ahead
      .clone()
      .multiplyScalar(Math.cos(angle))
      .add(v3(0, 0, Math.sin(angle)));
    return {
      point: at(top).addScaledVector(out, 23.4).addScaledVector(up, 3.4),
      direction: out
        .multiplyScalar(-Math.cos(slope))
        .addScaledVector(up, -Math.sin(slope)),
    };
  };
  const lay = (side: number, angle: number, around: number, radius: number) => {
    const to = hole(side * angle);
    const from = outlets.outlet(side, around, radius === SHIFT);
    const under = radius === BRAKE ? 0 : -7;
    loom.lay({
      from,
      to,
      route: [
        ...outlets.lead(from),
        bar
          .clone()
          .addScaledVector(up, Math.max(-22, 8 - height) + under)
          .addScaledVector(ahead, -14 + 2 * under)
          .setZ(side * (44 - under)),
        to.point.clone().addScaledVector(to.direction, -26),
      ],
      radius,
    });
    addGrommet(group, m, to, radius);
  };
  for (const side of [1, -1]) {
    lay(side, HOLES.brake, 1.75, BRAKE);
    if (control === "cable" && (side > 0 || !single))
      lay(side, HOLES.shift, 2.35, SHIFT);
  }
  return mergeMeshes(group);
}
