import * as THREE from "three";
import type { Hands } from "../../rider.ts";
import type { Materials } from "../materials.ts";
import type { Rigid } from "../stand-ins.ts";
import { castAlone, rigidParts } from "../stand-ins.ts";
import { Part, v3 } from "../shapes.ts";
import type { BarPlace } from "./bar-place.ts";
import {
  BODY,
  type Leg,
  REFERENCE,
  type UpperBody,
  angleAt,
  poseLeg,
} from "./pose.ts";
import { addGlasses } from "./gear.ts";
import { addHelmet } from "./helmet.ts";
import type { RiderModel } from "./mhr/model.ts";
import { reachBar } from "./reach.ts";
import type { Seat } from "./seat.ts";
import { type ShoeKind, createShoe, SOLES } from "./shoes.ts";
import { Skull } from "./skull.ts";

/** What is asked to the rider of a bike */
export interface RiderSpec {
  /** mm */
  height: number;
  hands: Hands;
  /** Wanted angle of the trunk, degrees */
  lean: number;
  /** Loaded once, when it is wanted */
  model: RiderModel;
  /** Which suit the pedals; default: for the road */
  shoes?: ShoeKind;
}

/** What the bike gives to the body, in its axes */
export interface Contacts {
  /** On the top of the saddle, at the middle of its clamp */
  saddle: THREE.Vector3;
  bar: BarPlace;
  /** Where the bar is, from its middle */
  center: THREE.Vector3;
  /** Shape of the saddle, and where the middle of its rails is */
  seat?: { shape: Seat; at: THREE.Vector3 } | null;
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

/** Middle of the head in the body at rest, where the helmet is drawn, mm */
const HEAD = v3(36, 1633);

/**
 * Angles of the cranks at which the body shades itself. Odd, so that each one is
 * seen from all around: see viewDirection
 */
const TURNS = 7;

/** Someone on the bike, whose legs follow the pedals */
export class Rider extends THREE.Group {
  private readonly materials: Materials;
  private key = "";
  private body: THREE.Mesh | null = null;
  /** What it wears and which does not bend */
  private head: Part | null = null;
  /** Right, then left, for each kind which was worn */
  private readonly pairs = new Map<ShoeKind, [Part, Part]>();
  private shoes: [Part, Part] | null = null;
  private pose: UpperBody | null = null;
  private spec: RiderSpec | null = null;
  private pedalAt: PedalAt | null = null;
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
    const { saddle, bar, center, seat } = contacts;
    const { hands, lean, height, model } = spec;
    this.spec = { ...spec };
    this.pedalAt = pedal;
    const scale = this.scaling;
    this.body ??= this.dress(model);
    this.head ??= this.equip(model);
    const { head } = this;
    const shoes = this.pair(spec.shoes ?? "road");
    if (this.shoes !== shoes) this.key = "";
    this.shoes = shoes;
    const { holds } = bar;
    const asked = [hands, lean, height];
    if (model.seat?.shape !== seat?.shape) this.key = "";
    model.seat = seat ?? null;
    const key = JSON.stringify([
      ...[asked, saddle, center, holds.half, holds.lever, seat?.at],
    ]);
    if (key !== this.key) {
      this.key = key;
      const [behind, above] = BODY.seat;
      const hip = saddle.clone().add(v3(-behind, above).multiplyScalar(scale));
      const reach = { holds, center, hands, lean, hip, scale };
      const { pose, grip } = reachBar(reach);
      this.pose = pose;
      model.mover.hold(pose, grip, scale);
      [0, Math.PI].forEach((turn, i) => {
        const { p, foot } = pedal(turn);
        this.stretch(i, p.setZ(i ? -p.z : p.z), foot);
      });
      model.update();
      model.mover
        .follow("c_head")
        .multiply(new THREE.Matrix4().setPosition(HEAD))
        .decompose(head.position, head.quaternion, head.scale);
    }
    for (const shoe of shoes) shoe.scale.setScalar(scale);
    this.clear();
    this.add(this.body, head, ...shoes);
    this.posture = this.measure(pedal);
  }

  private dress({ geometry, layers }: RiderModel): THREE.Mesh {
    const m = this.materials;
    const cloth: Record<string, THREE.Material> = {
      skin: m.riderSkin,
      jersey: m.riderJersey,
      sock: m.riderJersey,
      band: m.jerseyBand,
      shorts: m.riderShorts,
      zip: m.riderShorts,
    };
    const body = new THREE.Mesh(
      geometry,
      layers.map((name) => cloth[name]),
    );
    body.castShadow = body.receiveShadow = true;
    castAlone(body);
    return body;
  }

  private pair(kind: ShoeKind): [Part, Part] {
    const m = this.materials;
    const shoes = this.pairs.get(kind) ?? [
      createShoe(m, kind, 1),
      createShoe(m, kind, -1),
    ];
    this.pairs.set(kind, shoes);
    return shoes;
  }

  private equip({ geometry, layers }: RiderModel): Part {
    const m = this.materials;
    const head = new Part();
    const { start, count } = geometry.groups[layers.indexOf("skin")];
    const skin = geometry.index!.array.subarray(start, start + count);
    const { array } = geometry.attributes.place;
    const skull = new Skull(array, skin, HEAD);
    addHelmet(head, m, skull);
    addGlasses(head, m, skull);
    return head;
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
    return poseLeg(hip, pedal, foot, scale, SOLES[this.spec!.shoes ?? "road"]);
  }

  /** The skeleton of a leg, and its shoe; the body waits */
  private stretch(i: number, pedal: THREE.Vector3, angle: number): void {
    if (!this.spec || !this.shoes) return;
    const leg = this.leg(i, pedal, angle);
    this.spec.model.mover.step(i, leg);
    const shoe = this.shoes[i];
    shoe.position.copy(leg.ankle);
    shoe.rotation.z = leg.foot;
  }

  /** pedals: right, then left, in the middle of each shoe */
  pedal(pedals: { p: THREE.Vector3; foot: number }[]): void {
    if (!this.spec) return;
    pedals.forEach(({ p, foot }, i) => this.stretch(i, p, foot));
    this.spec.model.update(true);
  }

  /** The body, which bends, and what changes its shape but for the pedalling */
  get bending(): { mesh: THREE.Mesh; key: string } | null {
    return this.spec && this.body && { mesh: this.body, key: this.key };
  }

  /** Copies of the body all along a turn of the cranks; it stays where it is */
  turnOfBody(): THREE.BufferGeometry[] {
    const { spec, pedalAt } = this;
    if (!spec || !pedalAt) return [];
    const { mover, geometry } = spec.model;
    const { rig } = mover;
    const values = rig.values.slice();
    // Not the one of the body, which would be thrown away with them
    const index = geometry.index!.clone();
    const copies = Array.from({ length: TURNS }, (_, k) => {
      for (const i of [0, 1]) {
        const { p, foot } = pedalAt((2 * Math.PI * k) / TURNS + i * Math.PI);
        mover.step(i, this.leg(i, p.setZ(i ? -p.z : p.z), foot));
      }
      spec.model.update(true);
      const copy = new THREE.BufferGeometry().setIndex(index);
      for (const name of ["position", "normal"])
        copy.setAttribute(name, geometry.getAttribute(name).clone());
      return copy;
    });
    values.forEach((value, param) => rig.set(param, value));
    spec.model.update(true);
    return copies;
  }

  /** Each one moves alone, with its name in a model */
  get nodes(): [name: string, node: THREE.Object3D][] {
    if (!this.spec || !this.head || !this.shoes || !this.body) return [];
    const { head, shoes } = this;
    return [
      ["Rider", this.body],
      ["Helmet", head],
      ["Right shoe", shoes[0]],
      ["Left shoe", shoes[1]],
    ];
  }

  /** The body bends: it is not one of them */
  rigid(): Rigid[] {
    return this.nodes
      .slice(1)
      .flatMap(([, node]) => rigidParts(node, new Set()));
  }
}
