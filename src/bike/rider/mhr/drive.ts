import * as THREE from "three";
import { v3 } from "../../shapes.ts";
import type { Grip } from "../grips.ts";
import { type Leg, REFERENCE, type UpperBody } from "../pose.ts";
import { Chain, type Goal } from "./chain.ts";
import type { Rig } from "./rig.ts";

/*
 * Puts the skeleton of MHR on the bike: from the joints of the rider to the
 * angles of the model
 */

/** Of the model at rest, cm */
const TALL = 172.6;
/** mm on the bike for 1 cm of the model, for a rider of the reference height */
export const UNIT = (REFERENCE / TALL) as number;

/** Longer arms, in dm: the ones of BODY */
const SIZES = { scale_uparms: 0.22, scale_lowarms: -0.05 };
/**
 * The low back is almost flat, with the pelvis tipped forwards, and the chest is
 * a bit round: turn of each vertebra of the model, from the pelvis up, rad
 */
const ROUND = [-0.3, 0.1, 0.7, 0.05];
const BENT = ROUND.reduce((sum, turn) => sum + turn);
/** Most which a bent spine gets longer, to keep the shoulders in place, dm */
const LONGER = 0.8;
/** Where the head looks: angle from the horizontal, down, rad */
const GAZE = 0.05;
/** How far the neck, then the head, go back, rad */
const RAISED = [0.8, 0.55];

const TRUNK = ["root", "c_spine0", "c_spine1", "c_spine2", "c_spine3"];
const ARM = {
  params: ["clavicle_ry", "clavicle_rz", "uparm_twist", "uparm_ry"]
    .concat(["uparm_rz", "elbow_bend", "lowarm_twist"])
    .concat(["wrist_ry", "wrist_rz"]),
  joints: ["clavicle", "uparm", "lowarm", "wrist_twist", "wrist"]
    .concat(["index1", "middle1", "ring1", "pinky0", "pinky1"])
    .concat(["thumb0", "thumb1"]),
  /** Of an arm which goes to a bar */
  usual: [0, 0.25, 0, 0, 0.9, 0.3, -0.4, 0, 0],
};
/** The arm may be stuck, mm: then it starts again from other angles, rad */
const STUCK = 20;
const STARTS: Record<string, number>[] = [
  { lowarm_twist: 0.3 },
  { lowarm_twist: 0.9 },
  { lowarm_twist: -1 },
  { uparm_twist: 0.7 },
  { uparm_twist: -0.7 },
  { uparm_ry: 0.6 },
  { uparm_ry: -0.6 },
];
const LEG = {
  params: ["upleg_twist", "upleg_ry", "upleg_rz", "knee_bend"].concat([
    "lowleg_twist",
    "foot_bend",
    "foot_lean0",
  ]),
  joints: ["upleg", "lowleg", "foot", "talocrural", "subtalar"].concat([
    "transversetarsal",
    "ball",
  ]),
  usual: [0, 0, -1.6, 1.2, 0, 0, 0],
};
/** How far an arm goes up in front of a round back; the model has 2, rad */
const RAISE = 2.5;
/** How far a thigh goes up to a pelvis tipped forwards; the model has 2.5 */
const FOLD = 3.1;
/** From the ankle to the ball of the foot, forwards, cm */
const FOOT = 13.7;
/** Spread of a finger, then its three bends, when it holds something */
const CURL = [0, 0.7, 0.9, 0.5];
const THUMB = [0, 0, 0, 0.1, 0.2, 0.2];
const FINGERS = ["index", "middle", "ring", "pinky"];

const side = (names: string[], of: "r" | "l") => names.map((n) => `${of}_${n}`);

/** A joint, and where it should be */
type Aim = [joint: string, at: THREE.Vector3];

export class Mover {
  readonly rig: Rig;
  /** mm for 1 cm */
  unit = UNIT;
  private readonly trunk: Chain;
  private readonly arm: Chain;
  private readonly fingers: Chain[];
  private readonly thumb: Chain;
  private readonly legs: [Chain, Chain];
  /** Parameters of the right side, each with the same one of the left side */
  private readonly pairs: [number, number][];

  constructor(rig: Rig) {
    this.rig = rig;
    this.trunk = new Chain(
      rig,
      ["root_ty", "root_tz", "root_rx"],
      [...TRUNK, "l_upleg", "r_upleg", "r_clavicle", "r_uparm"].concat([
        "l_clavicle",
        "l_uparm",
      ]),
    );
    this.arm = new Chain(rig, side(ARM.params, "r"), side(ARM.joints, "r"));
    this.fingers = FINGERS.map((name) => {
      const joints = ["1", "2", "3", "_null"].map((n) => name + n);
      const params = ["1_ry", "1_rz", "2_rz", "3_rz"].map((n) => name + n);
      return new Chain(rig, side(params, "r"), side(joints, "r"));
    });
    this.thumb = new Chain(
      rig,
      side(
        ["thumb0_ry", "thumb0_rz", "thumb1_ry", "thumb1_rz"].concat([
          "thumb2_rz",
          "thumb3_rz",
        ]),
        "r",
      ),
      side(["thumb0", "thumb1", "thumb2", "thumb3", "thumb_null"], "r"),
    );
    const leg = (of: "r" | "l") =>
      new Chain(rig, side(LEG.params, of), side(LEG.joints, of));
    this.legs = [leg("r"), leg("l")];
    this.pairs = Object.keys(rig.param).flatMap((name): [number, number][] => {
      const other = rig.param[name.replace(/^r_/, "l_")];
      const arm = /^r_(clavicle|uparm|elbow|lowarm|wrist|thumb|index)/;
      const hand = /^r_(middle|ring|pinky)/;
      return arm.test(name) || hand.test(name)
        ? [[rig.param[name], other]]
        : [];
    });
    for (const s of ["r", "l"]) {
      rig.data.limits[2 * rig.param[`${s}_uparm_rz`] + 1] = RAISE;
      rig.data.limits[2 * rig.param[`${s}_upleg_rz`]] = -FOLD;
    }
    for (const [name, size] of Object.entries(SIZES)) this.put(name, size);
    rig.update();
  }

  private put(name: string, value: number): void {
    this.rig.set(this.rig.param[name], value);
  }

  /** From the axes of the bike to the ones of the model */
  private at(p: THREE.Vector3): [number, number, number] {
    return [-p.z / this.unit, p.y / this.unit, p.x / this.unit];
  }

  /** Where a joint is, in the axes of the bike */
  joint(name: string): THREE.Vector3 {
    const { places, joint } = this.rig;
    const i = joint[name] * 3;
    return v3(places[i + 2], places[i + 1], -places[i]).multiplyScalar(
      this.unit,
    );
  }

  /** What a joint does to a point of the body at rest, which is in mm there */
  follow(name: string): THREE.Matrix4 {
    this.rig.updateBones();
    const b = this.rig.bones.subarray(this.rig.joint[name] * 12);
    const k = this.unit / 10;
    // The same turn between both axes, before and after
    return new THREE.Matrix4().set(
      ...[k * b[10], k * b[9], -k * b[8], this.unit * b[11]],
      ...([k * b[6], k * b[5], -k * b[4], this.unit * b[7]] as const),
      ...([-k * b[2], -k * b[1], k * b[0], -this.unit * b[3]] as const),
      ...([0, 0, 0, 1] as const),
    );
  }

  private goal(name: string, p: THREE.Vector3, weight: number): Goal {
    return { joint: this.rig.joint[name], at: this.at(p), weight };
  }

  /** A finger on the bar; its bones aim further from it if they go through it */
  private close(
    chain: Chain,
    aims: Aim[],
    usual: number[],
    { clear }: Grip,
  ): void {
    for (let turn = 0; ; turn++) {
      chain.solve(
        aims.map(([name, p]) => this.goal(name, p, 1)),
        usual,
      );
      if (!clear || turn === 10) return;
      let inside = false;
      for (const [name, aim] of aims) {
        const p = this.joint(name);
        const by = clear(p).sub(p);
        if (by.length() < 1) continue;
        inside = true;
        aim.addScaledVector(by, 0.8);
      }
      if (!inside) return;
    }
  }

  /** Makes the bent back as long as wanted, from the hips to the shoulders, mm */
  private lengthen(wanted: number): void {
    const { rig } = this;
    const long = (by: number) => {
      this.put("scale_spine_length", by);
      rig.update();
      const [hip, shoulder] = ["r_upleg", "r_uparm"].map((n) => this.joint(n));
      return Math.hypot(shoulder.x - hip.x, shoulder.y - hip.y);
    };
    const [least, most] = [long(0), long(LONGER)];
    const share = (wanted - least) / (most - least);
    long(LONGER * THREE.MathUtils.clamp(share, 0, 1));
  }

  /** scale: of the rider, over the reference. Gives what is left, in mm */
  hold(pose: UpperBody, grip: Grip, scale: number): number {
    const { rig } = this;
    this.unit = UNIT * scale;
    const goal = this.goal.bind(this);
    const flat = (p: THREE.Vector3) => p.clone().setZ(0);
    ROUND.forEach((turn, i) => this.put(`spine${i}_rz_flexible`, turn));
    for (const p of this.arm.params) rig.set(p, 0);
    for (const [r, l] of this.pairs) rig.set(l, rig.values[r]);
    this.lengthen(flat(pose.shoulder).distanceTo(flat(pose.hip)));
    const across = (p: THREE.Vector3, name: string) =>
      p.clone().setZ(this.joint(name).z);
    const upright = (["r", "l"] as const).flatMap((s) => [
      goal(`${s}_upleg`, across(pose.hip, `${s}_upleg`), 1),
      goal(`${s}_uparm`, across(pose.shoulder, `${s}_uparm`), 0.3),
    ]);
    const start = Math.PI / 2 - THREE.MathUtils.degToRad(pose.lean) - BENT;
    // From the same place, whatever the position before
    this.put("root_ty", 0);
    this.put("root_tz", 0);
    this.put("root_rx", start);
    this.trunk.solve(upright, [0, 0, start]);
    const pitch = rig.values[rig.param.root_rx] + BENT;
    const raise = pitch - GAZE;
    const most = RAISED[0] + RAISED[1];
    const share = Math.min(raise / most, 1);
    this.put("neck_bend", -RAISED[0] * share);
    this.put("head_bend", -RAISED[1] * share);

    const { fingers, thumb } = grip;
    const holding = [
      goal("r_wrist", pose.wrist, 3),
      goal("r_lowarm", pose.elbow, 0.5),
      ...FINGERS.map((name, i) => goal(`r_${name}1`, fingers[i][0], 1)),
    ];
    const from = (start: Record<string, number>) => {
      this.arm.params.forEach((p, i) =>
        rig.set(p, start[ARM.params[i]] ?? ARM.usual[i]),
      );
      return this.arm.solve(holding, ARM.usual, 60);
    };
    let left = from({});
    if (left * this.unit > STUCK) {
      const tried = [{}, ...STARTS].map((start) => ({
        start,
        left: from(start),
      }));
      left = from(tried.sort((a, b) => a.left - b.left)[0].start);
    }
    fingers.forEach((path, i) => {
      const name = `r_${FINGERS[i]}`;
      this.fingers[i].params.forEach((p, k) => rig.set(p, CURL[k]));
      rig.update();
      // Its bones are straight: each one goes to where the path is that far
      const points = new THREE.CatmullRomCurve3(path).getSpacedPoints(60);
      const last = points[60].clone().sub(points[59]);
      let at = 0;
      let from = this.joint(`${name}1`);
      const aims = [2, 3, 0].map((n, k): Aim => {
        const next = n ? `${name}${n}` : `${name}_null`;
        const long = this.joint(`${name}${k + 1}`).distanceTo(this.joint(next));
        while (at < 60 && points[at].distanceTo(from) < long) at++;
        const to = points[at].clone();
        // Straight on when the path is too short
        if (at === 60) {
          const left = long - from.distanceTo(to);
          to.addScaledVector(last, Math.max(0, left) / last.length());
        }
        from = to;
        return [next, to];
      });
      this.close(this.fingers[i], aims, CURL, grip);
    });
    this.thumb.params.forEach((p, k) => rig.set(p, THUMB[k]));
    const tips = ["r_thumb2", "r_thumb3", "r_thumb_null"];
    const aims = tips.map((name, k): Aim => [name, thumb[k + 1].clone()]);
    this.close(this.thumb, aims, THUMB, grip);
    for (const [r, l] of this.pairs) rig.set(l, rig.values[r]);
    rig.update();
    return left * this.unit;
  }

  /** i: 0 for the right one. The joints of the leg only */
  step(i: number, { knee, ankle, foot }: Leg): number {
    const { rig } = this;
    const toe = FOOT * this.unit;
    const s = i ? "l" : "r";
    const ball = ankle
      .clone()
      .add(v3(toe, -0.38 * toe).applyAxisAngle(v3(0, 0, 1), foot));
    const goal = (name: string, p: THREE.Vector3, weight: number) =>
      this.goal(`${s}_${name}`, p, weight);
    const goals = [
      goal("foot", ankle, 3),
      goal("ball", ball, 1),
      goal("lowleg", knee, 0.4),
    ];
    const chain = this.legs[i];
    const bent = rig.values[rig.param[`${s}_knee_bend`]];
    // From a straight leg, it would not find how to bend
    const reset = () =>
      chain.params.forEach((p, k) => rig.set(p, LEG.usual[k]));
    if (bent < 0.1) reset();
    let left = chain.solve(goals, LEG.usual, 12);
    if (left > 2) {
      reset();
      left = chain.solve(goals, LEG.usual, 40);
    }
    return left * this.unit;
  }
}
