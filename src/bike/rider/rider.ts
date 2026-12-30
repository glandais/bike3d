import * as THREE from "three";
import type { Hands } from "../../rider.ts";
import type { Materials } from "../materials.ts";
import type { Rigid } from "../stand-ins.ts";
import { rigidParts } from "../stand-ins.ts";
import type { Part } from "../shapes.ts";
import { v3 } from "../shapes.ts";
import type { BarPlace } from "./bar-place.ts";
import {
  createHead,
  createShin,
  createShoe,
  createThigh,
  createUpperBody,
  placeLimb,
} from "./body.ts";
import { gripOf } from "./grips.ts";
import {
  BODY,
  type Leg,
  REFERENCE,
  type UpperBody,
  angleAt,
  poseLeg,
  poseUpperBody,
} from "./pose.ts";

/** What is asked to the rider of a bike */
export interface RiderSpec {
  /** mm */
  height: number;
  hands: Hands;
  /** Wanted angle of the trunk, degrees */
  lean: number;
}

/** What the bike gives to the body, in its axes */
export interface Contacts {
  /** On the top of the saddle, at the middle of its clamp */
  saddle: THREE.Vector3;
  bar: BarPlace;
  /** Where the bar is, from its middle */
  center: THREE.Vector3;
}

/** Angles of the body, degrees: 180 is a straight limb */
export interface Posture {
  lean: number;
  elbow: number;
  /** Of the most bent knee, and of the straightest one, over a turn */
  knee: [least: number, most: number];
}

/** Where a pedal is for an angle of its crank arm: its place, and the foot */
export type PedalAt = (crank: number) => { p: THREE.Vector3; foot: number };

/** A mannequin on the bike, whose legs follow the pedals */
export class Rider extends THREE.Group {
  private readonly materials: Materials;
  private body: Part | null = null;
  private key = "";
  /** They are the same for all the riders, but for their scale */
  private limbs: { head: Part; legs: [Part, Part, Part][] } | null = null;
  private pose: UpperBody | null = null;
  private spec: RiderSpec | null = null;
  posture: Posture | null = null;

  constructor(materials: Materials) {
    super();
    this.materials = materials;
  }

  private get scaling(): number {
    return (this.spec?.height ?? REFERENCE) / REFERENCE;
  }

  /** Null: nobody. pedal: of the right leg, to know how its knee bends */
  build(spec: RiderSpec | null, contacts: Contacts | null, pedal: PedalAt) {
    if (!spec || !contacts) {
      this.clear();
      this.spec = this.posture = null;
      return;
    }
    const { saddle, bar, center } = contacts;
    const { hands, lean } = spec;
    this.spec = { ...spec };
    const scale = this.scaling;
    const m = this.materials;
    this.limbs ??= {
      head: createHead(m),
      legs: [1, -1].map(() => [createThigh(m), createShin(m), createShoe(m)]),
    };
    const { head, legs } = this.limbs;
    const { holds } = bar;
    const key = JSON.stringify([spec, saddle, center, holds.half, holds.lever]);
    if (key !== this.key || !this.body) {
      this.key = key;
      const [behind, above] = BODY.seat;
      const hip = saddle.clone().add(v3(-behind, above).multiplyScalar(scale));
      const grip = gripOf(holds, hands);
      const rest = grip.rest?.clone().add(center);
      const wrist = grip.wrist.clone().add(center);
      const pose = poseUpperBody({ hands, lean, hip, wrist, rest, scale });
      // The fists of forearms which lie on the bar go with them
      const by = rest ? pose.wrist.clone().sub(grip.wrist) : center.clone();
      const move = (p: THREE.Vector3) => p.clone().add(by);
      const placed = {
        wrist: pose.wrist,
        fingers: grip.fingers.map((path) => path.map(move)),
        thumb: grip.thumb.map(move),
      };
      this.dropBody();
      const upper = createUpperBody(m, pose, placed, scale);
      this.body = upper.body;
      this.pose = pose;
      head.position.copy(upper.head.position);
      head.rotation.z = upper.head.gaze;
    }
    for (const part of [head, ...legs.flat()]) part.scale.setScalar(scale);
    this.add(this.body, head, ...legs.flat());
    this.posture = this.measure(pedal);
    [0, Math.PI].forEach((turn, i) => {
      const { p, foot } = pedal(turn);
      this.moveLeg(i, p.setZ(i ? -p.z : p.z), foot);
    });
  }

  private dropBody(): void {
    this.body?.removeFromParent();
    this.body?.traverse((o) => {
      if (o instanceof THREE.Mesh) o.geometry.dispose();
    });
  }

  private measure(pedal: PedalAt): Posture {
    const { shoulder, elbow, wrist, lean } = this.pose!;
    const knees = Array.from({ length: 72 }, (_, i) => {
      const { p, foot } = pedal((i * Math.PI) / 36);
      const { hip, knee, ankle } = this.leg(0, p, foot);
      return angleAt(hip, knee, ankle);
    });
    return {
      lean,
      elbow: angleAt(shoulder, elbow, wrist),
      knee: [Math.min(...knees), Math.max(...knees)],
    };
  }

  /** i: 0 for the right one */
  private leg(i: number, pedal: THREE.Vector3, foot: number): Leg {
    const scale = this.scaling;
    const side = i ? -1 : 1;
    const hip = this.pose!.hip.clone().setZ(side * BODY.hip * scale);
    return poseLeg(hip, pedal, foot, scale);
  }

  /** pedal: in the middle of the shoe */
  moveLeg(i: number, pedal: THREE.Vector3, angle: number): void {
    if (!this.limbs || !this.spec) return;
    const { hip, knee, ankle, foot } = this.leg(i, pedal, angle);
    const [thigh, shin, shoe] = this.limbs.legs[i];
    const front = v3(1, 0.4);
    placeLimb(thigh, hip, knee, front);
    placeLimb(shin, knee, ankle, front);
    shoe.position.copy(ankle);
    shoe.rotation.z = foot;
  }

  /** Each one moves alone, with its name in a model */
  get nodes(): [name: string, node: THREE.Object3D][] {
    if (!this.spec || !this.limbs || !this.body) return [];
    const { head, legs } = this.limbs;
    return [
      ["Rider", this.body],
      ["Head", head],
      ...["Right", "Left"].flatMap((side, i) =>
        ["thigh", "shin", "shoe"].map((name, j): [string, THREE.Object3D] => [
          `${side} ${name}`,
          legs[i][j],
        ]),
      ),
    ];
  }

  rigid(): Rigid[] {
    return this.nodes.flatMap(([, node]) => rigidParts(node, new Set()));
  }
}
