import * as THREE from "three";
import {
  computeGeometry,
  type BikeGeometry,
  type BikeStyle,
  type GeometryParams,
} from "../geometry.ts";
import type { AxleSlot } from "../state.ts";
import type { DrivetrainPose } from "../sim/pose.ts";
import type { RearDerailleur } from "../sim/road/drive.ts";
import type { Mechanism } from "../sim/road/mechanism.ts";
import type { RoadParts } from "../sim/road/parts.ts";
import { CHAIN_WIDTH, ChainView } from "./chain.ts";
import { createMaterials } from "./materials.ts";
import {
  createHandlebar,
  createSaddle,
  createSeatpost,
  createStem,
  handlebarCenter,
  saddlePosition,
} from "./road/cockpit.ts";
import { GpsScreen } from "./road/gps-screen.ts";
import { FrontDerailleurView, RearDerailleurView } from "./road/derailleurs.ts";
import {
  createCassette,
  createRoadCrankset,
  createRoadPedal,
} from "./road/drivetrain.ts";
import { createRoadFork, createRoadFrame } from "./road/frame.ts";
import { preparedSkins } from "./road/prepare.ts";
import { type Skins, computeSkins } from "./road/skins.ts";
import { createRoadWheel } from "./road/wheel.ts";
import { at } from "./shapes.ts";
import {
  createTrackCrankset,
  createTrackPedal,
  createTrackSprocket,
} from "./track/drivetrain.ts";
import { createRearAxle, createTrackFrame } from "./track/frame.ts";
import { createTrackWheel } from "./track/wheel.ts";

export interface BikeSpec {
  style: BikeStyle;
  params: GeometryParams;
  geometry: BikeGeometry;
  /** Teeth, for a track bike */
  chainring: number;
  /** Track ends, for a track bike */
  slot: AxleSlot;
  /** Teeth, for a track bike */
  sprocket: number;
  /** For a road bike */
  parts: RoadParts;
  /** Rear derailleur of a road bike */
  mechanism: Mechanism;
  paint: string;
  /** Surfaces of the road frame, when they are already computed */
  skins?: Skins;
}

/** Where the derailleurs of the road bike are */
export interface Derailleurs {
  rear: RearDerailleur;
  frontZ: number;
}

export interface Display {
  frame: boolean;
  wheels: boolean;
  /** Load of the chain and lines of the geometry */
  debug: boolean;
  /** Highlights the first pin of the chain */
  marked: boolean;
}

function free(object: THREE.Object3D) {
  object.traverse((o) => {
    if (o instanceof THREE.InstancedMesh) o.dispose();
    if (o instanceof THREE.Mesh) o.geometry.dispose();
  });
}

/** Holds a part, which is only built again when what it depends on changes */
class Slot<T = null> extends THREE.Group {
  private key = "";
  extra!: T;

  build(
    key: unknown[],
    create: () => { objects: THREE.Object3D[]; extra: T },
  ): void {
    const text = JSON.stringify(key);
    if (text === this.key) return;
    this.key = text;
    free(this);
    this.clear();
    const { objects, extra } = create();
    if (objects.length) this.add(...objects);
    this.extra = extra;
  }
}

const only = (...objects: THREE.Object3D[]) => ({ objects, extra: null });

/**
 * The whole bike, in mm. The origin is on the ground below the bottom bracket,
 * x: forward, y: up, z: drive side.
 */
export class Bike extends THREE.Group {
  private readonly materials = createMaterials();
  readonly gps = new GpsScreen();
  private readonly frame = new Slot();
  private readonly seatpost = new Slot();
  private readonly rearAxle = new Slot();
  private readonly cockpit = new Slot();
  private readonly saddle = new Slot();
  private readonly frontWheel = new Slot();
  private readonly rearWheel = new Slot();
  private readonly crankset = new Slot();
  private readonly sprocket = new Slot();
  private readonly pedals = [new Slot(), new Slot()];
  private readonly rearDerailleur = new Slot<RearDerailleurView | null>();
  private readonly frontDerailleur = new Slot<FrontDerailleurView | null>();
  private readonly chain = new ChainView(this.materials);
  private readonly flatTopChain = new ChainView(this.materials, true);
  private readonly skeleton = new THREE.LineSegments(
    new THREE.BufferGeometry(),
    new THREE.LineBasicMaterial({ color: "#ff2d55", depthTest: false }),
  );
  private spec: BikeSpec | null = null;
  private previousWheel = 0;

  constructor() {
    super();
    this.add(
      this.frame,
      this.seatpost,
      this.rearAxle,
      this.cockpit,
      this.saddle,
      this.frontWheel,
      this.rearWheel,
      this.crankset,
      this.sprocket,
      ...this.pedals,
      this.rearDerailleur,
      this.frontDerailleur,
      this.chain.group,
      this.flatTopChain.group,
      this.skeleton,
    );
    this.skeleton.renderOrder = 1;
    this.skeleton.frustumCulled = false;
  }

  /** The surfaces of its frame take time to compute, better done elsewhere */
  needsSkins({ style, geometry }: BikeSpec): boolean {
    if (style !== "road" || this.spec?.style !== "road") return false;
    return JSON.stringify(geometry) !== JSON.stringify(this.spec.geometry);
  }

  update(spec: BikeSpec): void {
    this.spec = spec;
    const { params: p, geometry: g, style, chainring } = spec;
    const m = this.materials;
    m.paint.color.set(spec.paint);

    this.crankset.position.copy(at(g.bb));
    this.frontWheel.position.copy(at(g.f));
    if (style === "track") this.updateTrack(spec);
    else this.updateRoad(spec);
    this.rearDerailleur.visible = style === "road";
    this.frontDerailleur.visible = style === "road";
    const rings = style === "track" ? chainring : spec.parts;
    this.crankset.build([style, rings, p.crankLength], () =>
      only(
        style === "track"
          ? createTrackCrankset(m, chainring, p.crankLength)
          : createRoadCrankset(m, spec.parts, p.crankLength),
      ),
    );

    this.skeleton.geometry.setFromPoints(
      [
        [g.r, g.bb],
        [g.r, g.j],
        [g.j, g.bb],
        [g.j, g.s],
        [g.bb, g.h],
        [g.s, g.c],
        [g.c, g.f],
      ].flatMap(([a, b]) => [at(a), at(b)]),
    );
    this.position.set(-g.bb.x, g.wheelRadius, 0);
  }

  private updateTrack(spec: BikeSpec): void {
    const { params: p, geometry: g, sprocket, slot } = spec;
    const m = this.materials;
    // The frame is the same wherever the wheel is in the track ends
    const rearmost = { ...p, chainStay: slot.max };
    const frameGeometry = computeGeometry(rearmost);
    const foremost = computeGeometry({ ...p, chainStay: slot.min });
    const travel = frameGeometry.bb.x - foremost.bb.x;
    this.frame.build(["track", rearmost, travel], () =>
      only(createTrackFrame(m, rearmost, frameGeometry, travel)),
    );
    this.frame.position.x = g.bb.x - frameGeometry.bb.x;
    this.rearAxle.build(["track"], () => only(createRearAxle(m)));
    this.cockpit.build(["track"], () => only());
    this.saddle.build(["track"], () => only());
    this.seatpost.build(["track"], () => only());
    for (const wheel of [this.frontWheel, this.rearWheel]) {
      wheel.build(["track", p.tireWidth], () =>
        only(createTrackWheel(m, p.tireWidth)),
      );
    }
    this.sprocket.build(["track", sprocket], () =>
      only(createTrackSprocket(m, sprocket)),
    );
    this.pedals.forEach((slot, i) =>
      slot.build(["track"], () => {
        const pedal = createTrackPedal(m);
        pedal.scale.z = i ? -1 : 1;
        return only(pedal);
      }),
    );
  }

  private updateRoad(spec: BikeSpec): void {
    const { params: p, geometry: g, parts, mechanism } = spec;
    const m = this.materials;
    this.frame.position.x = 0;
    this.rearAxle.build(["road"], () => only());
    this.frame.build(["road", g], () => {
      const { frame, fork } = spec.skins ?? preparedSkins(g) ?? computeSkins(g);
      return only(
        createRoadFrame(m, g, frame),
        createRoadFork(m, g, fork),
        createStem(m, g),
      );
    });
    this.seatpost.build(["road", p], () => only(createSeatpost(m, p, g)));
    this.cockpit.build(["road"], () => only(createHandlebar(m, this.gps)));
    this.cockpit.position.copy(at(handlebarCenter(g)));
    this.saddle.build(["road"], () => only(createSaddle(m)));
    this.saddle.position.copy(at(saddlePosition(p, g)));
    this.frontWheel.build(["road", p.tireWidth], () =>
      only(createRoadWheel(m, "front", p.tireWidth)),
    );
    this.rearWheel.build(["road", p.tireWidth], () =>
      only(createRoadWheel(m, "rear", p.tireWidth)),
    );
    this.sprocket.build(["road", parts], () => only(createCassette(m, parts)));
    this.pedals.forEach((slot, i) =>
      slot.build(["road"], () => only(createRoadPedal(m, i ? -1 : 1))),
    );
    this.rearDerailleur.build([parts, mechanism], () => {
      const view = new RearDerailleurView(m, parts, mechanism);
      return { objects: [view], extra: view };
    });
    const { seatAxis } = g;
    this.frontDerailleur.position.copy(at(g.bb));
    this.frontDerailleur.build([parts, seatAxis], () => {
      if (parts.chainrings.length < 2) return { objects: [], extra: null };
      const view = new FrontDerailleurView(m, parts, g);
      return { objects: [view], extra: view };
    });
  }

  /** The visible point of the bike at a place of the image, in the scene */
  pick(pointer: THREE.Vector2, camera: THREE.Camera): THREE.Vector3 | null {
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(pointer, camera);
    const meshes: THREE.Object3D[] = [];
    this.traverseVisible((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      // Out of date once the instances have moved
      if (o instanceof THREE.InstancedMesh) o.boundingSphere = null;
      meshes.push(o);
    });
    return raycaster.intersectObjects(meshes, false)[0]?.point ?? null;
  }

  /** Moves the parts; returns the distance covered by the bike, in mm */
  move(
    pose: DrivetrainPose,
    derailleurs: Derailleurs,
    display: Display,
  ): number {
    const { spec } = this;
    if (!spec) return 0;
    const { params: p, geometry: g, style } = spec;
    this.crankset.rotation.z = pose.crank;
    this.sprocket.rotation.z = pose.sprocket;
    this.rearWheel.rotation.z = pose.wheel;
    this.pedals.forEach((pedal, i) => {
      // Feet stay level
      const a = pose.crank + i * Math.PI;
      pedal.position.set(
        g.bb.x + p.crankLength * Math.cos(a),
        g.bb.y + p.crankLength * Math.sin(a),
        0,
      );
    });
    if (style === "road") {
      this.rearDerailleur.extra?.move(derailleurs.rear, pose.pulleys);
      this.frontDerailleur.extra?.move(derailleurs.frontZ);
    }
    const turn = this.previousWheel - pose.wheel;
    const forward = Math.atan2(Math.sin(turn), Math.cos(turn));
    this.previousWheel = pose.wheel;
    this.frontWheel.rotation.z -= forward;

    const { width, flatTop } = spec.parts.chain;
    const flat = style === "road" && flatTop;
    this.chain.group.visible = !flat;
    this.flatTopChain.group.visible = flat;
    (flat ? this.flatTopChain : this.chain).update(pose, {
      narrow: style === "road" ? width / CHAIN_WIDTH : 1,
      colored: display.debug,
      marked: display.marked || display.debug,
    });
    this.frame.visible = display.frame;
    this.rearAxle.visible = display.wheels;
    this.cockpit.visible = this.saddle.visible = display.frame;
    this.seatpost.visible = display.frame;
    this.frontWheel.visible = this.rearWheel.visible = display.wheels;
    this.skeleton.visible = display.debug;
    return forward * g.wheelRadius;
  }
}
