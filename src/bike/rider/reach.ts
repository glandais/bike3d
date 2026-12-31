import * as THREE from "three";
import type { Hands } from "../../rider.ts";
import { v3 } from "../shapes.ts";
import type { Holds } from "./bar-place.ts";
import { type Grip, gripOf, wristBend } from "./grips.ts";
import { ELBOW_OUT, type UpperBody, poseUpperBody } from "./pose.ts";

/*
 * Arms and hands together: the hand goes in line with its forearm, whose elbow
 * goes where the wrist is bent the least, as nobody rides with bent wrists
 */

interface Reach {
  holds: Holds;
  /** Middle of the bar */
  center: THREE.Vector3;
  hands: Hands;
  /** Wanted, degrees */
  lean: number;
  /** Middle of the hips */
  hip: THREE.Vector3;
  scale: number;
}

export interface Reached {
  pose: UpperBody;
  grip: Grip;
}

/** Of the elbows, outwards for 1 down */
const ELBOWS = Array.from({ length: 12 }, (_, i) => -0.15 + 0.1 * i);
/** Degrees of the wrist for an elbow which is as far as 1 from its usual place */
const UNUSUAL = 12;
/** The hand moves the forearm, which turns the hand: it settles quickly */
const ROUNDS = 5;

export function reachBar(reach: Reach): Reached {
  const { holds, center, hands, lean, hip, scale } = reach;
  const gripFor = gripOf(holds, hands, scale);
  const settle = (out: number): Reached => {
    let forearm = v3(1, -0.4).normalize();
    for (let round = 1; ; round++) {
      const grip = gripFor(forearm);
      const wrist = grip.wrist.clone().add(center);
      const rest = grip.rest?.clone().add(center);
      const held = { hands, lean, hip, wrist, rest, scale, out };
      const pose = poseUpperBody(held);
      forearm = pose.wrist.clone().sub(pose.elbow).normalize();
      if (round < ROUNDS) continue;
      // The fists of forearms which lie on the bar go with them
      const by = pose.wrist.clone().sub(grip.wrist);
      const at = v3();
      const move = (p: THREE.Vector3) => p.clone().add(by);
      return {
        pose,
        grip: {
          wrist: pose.wrist,
          knuckles: grip.knuckles.map(move),
          thumb: move(grip.thumb),
          palm: grip.palm.clone().translate(by),
          fingers: grip.fingers.map(({ on, curled }) => ({
            on: (p) => on(at.copy(p).sub(by)),
            curled,
          })),
          under: (p) => grip.under(at.copy(p).sub(by)),
        },
      };
    }
  };
  // The bar sets where the elbows of level forearms are
  if (hands === "level" || hands === "paws") return settle(ELBOW_OUT);
  const cost = ({ pose, grip }: Reached, out: number) =>
    wristBend(grip, pose.wrist.clone().sub(pose.elbow)) +
    UNUSUAL * Math.abs(out - ELBOW_OUT);
  return ELBOWS.map((out) => ({ out, reached: settle(out) })).reduce((a, b) =>
    cost(b.reached, b.out) < cost(a.reached, a.out) ? b : a,
  ).reached;
}
