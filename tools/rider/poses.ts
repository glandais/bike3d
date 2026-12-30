import { reachBar } from "../../src/bike/rider/reach.ts";
import { BODY, poseLeg } from "../../src/bike/rider/pose.ts";
import type { Mover } from "../../src/bike/rider/mhr/drive.ts";
import type { Rig } from "../../src/bike/rider/mhr/rig.ts";
import type { Holds } from "../../src/bike/rider/bar-place.ts";
import { CUSTOM_BAR } from "../../src/bike/road/cockpit.ts";
import { HOODS } from "../../src/bike/road/hoods.ts";
import { v3 } from "../../src/bike/shapes.ts";
import { HANDS } from "../../src/rider.ts";
import { footAngle } from "../../src/sim/foot.ts";

/** A usual drop bar, and a flat one */
const BARS: Holds[] = [
  {
    half: CUSTOM_BAR.points,
    radius: 15,
    lever: { hood: HOODS.di2, bar: CUSTOM_BAR },
  },
  {
    half: [
      [0, 0, 0],
      [0, 0, 180],
      [-12, 4, 370],
    ],
    radius: 15.4,
    flat: true,
  },
];

/** What a rider does: all the places of the hands, leans and angles of a crank */
export function samplePoses<T>(mover: Mover, read: (rig: Rig) => T): T[] {
  const out: T[] = [];
  const hip = v3(-274, 725);
  for (const holds of BARS) {
    for (const hands of HANDS) {
      if (holds.flat && hands === "drops") continue;
      const free = hands !== "level" && hands !== "paws";
      for (const lean of free ? [20, 34, 48, 62] : [28]) {
        const center = v3(holds.flat ? 430 : 470, holds.flat ? 680 : 600);
        const { pose, grip } = reachBar({
          holds,
          center,
          hands,
          lean,
          hip,
          scale: 1,
        });
        mover.hold(pose, grip, 1);
        for (let turn = 0; turn < 8; turn++) {
          [0, 1].forEach((i) => {
            const a = (turn * Math.PI) / 4 + i * Math.PI;
            const side = i ? -1 : 1;
            const pedal = v3(172 * Math.cos(a), 172 * Math.sin(a), side * 118);
            const from = pose.hip.clone().setZ(side * BODY.hip);
            mover.step(i, poseLeg(from, pedal, footAngle(a), 1));
          });
          mover.rig.update();
          out.push(read(mover.rig));
        }
      }
    }
  }
  return out;
}
