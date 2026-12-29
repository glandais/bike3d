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
import type { Solid3 } from "../../sim/rod.ts";
import type { Materials } from "../materials.ts";
import { barOutlets, shifted } from "../road-cockpit.ts";
import type { Control } from "../road-model.ts";
import { at, v3 } from "../shapes.ts";
import { mergeMeshes } from "../tubes.ts";
import { COVER, CUSTOM_BAR, handlebarCenter } from "./cockpit.ts";

/** Of the bar above the head tube, on the custom bike as it is at first */
const USUAL_HEIGHT = 29;

interface CoverPlace {
  outlets: ReturnType<typeof barOutlets>;
  /** Middle of the bar */
  bar: THREE.Vector3;
  /** Holes of the cover around the spacers: angles from the front */
  holes: { brake: number; shift: number };
  /** From the steerer to these holes, and their height on the head tube */
  reach: number;
  height: number;
  /** Stem and spacers */
  solids: Solid3[];
}

/** From the bar to the cover of the headset, under the stem */
export function createCoverHoses(
  m: Materials,
  g: BikeGeometry,
  control: Control,
  single: boolean,
  { outlets, bar, holes, reach, height: lift, solids }: CoverPlace,
): THREE.Group {
  const group = new THREE.Group();
  const top = headTubeTop(g);
  const up = at(g.steerAxis).negate();
  const ahead = at(g.steerNormal);
  const loom = new Loom(group, m, [...outlets.solids, ...solids]);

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
      point: at(top).addScaledVector(out, reach).addScaledVector(up, lift),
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
  for (const side of [1, -1]) lay(side, holes.brake, 1.75, BRAKE);
  for (const side of shifted(control, single))
    lay(side, holes.shift, 2.35, SHIFT);
  return mergeMeshes(group);
}

export function createRoadHoses(
  m: Materials,
  g: BikeGeometry,
  control: Control,
  cockpit: Cockpit,
  single: boolean,
): THREE.Group {
  const top = headTubeTop(g);
  const bar = at(handlebarCenter(g, cockpit));
  const foot = at(along(top, g.steerAxis, -COVER - cockpit.spacers - 20));
  return createCoverHoses(m, g, control, single, {
    outlets: barOutlets(cockpit, bar, CUSTOM_BAR, COCKPITS.road.usual),
    bar,
    holes: { brake: 0.42, shift: 0.98 },
    reach: 23.4,
    height: 3.4,
    solids: [rounded([bar, foot], 17), rounded([at(top), foot], 20)],
  });
}
