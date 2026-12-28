import * as THREE from "three";
import {
  computeGeometry,
  type BikeGeometry,
  type BikeStyle,
  type GeometryParams,
} from "../geometry.ts";
import type {
  AxleSlot,
  BikeModel,
  RealRoadBike,
  RealTrackBike,
} from "../state.ts";
import type { Solid } from "../cad/outlines.ts";
import { modelOf } from "../cad/model.ts";
import { solidsOf } from "../cad/solids.ts";
import type { DrivetrainPose } from "../sim/pose.ts";
import type { RearDerailleur } from "../sim/road/drive.ts";
import type { Mechanism } from "../sim/road/mechanism.ts";
import type { RoadParts } from "../sim/road/parts.ts";
import { CHAIN_WIDTH, ChainView } from "./chain.ts";
import { createMaterials } from "./materials.ts";
import type { Finish, TrackModel } from "./metal/model.ts";
import type { RoadModel } from "./road-model.ts";
import {
  createHandlebar,
  createSaddle,
  createSeatpost,
  createStem,
  handlebarCenter,
  saddlePosition,
} from "./road/cockpit.ts";
import { GpsScreen } from "./road/gps-screen.ts";
import { createRoadHoses } from "./road/hoses.ts";
import { FrontDerailleurView, RearDerailleurView } from "./road/derailleurs.ts";
import {
  createCassette,
  createRoadCrankset,
  createRoadPedal,
} from "./road/drivetrain.ts";
import { createRoadFork, createRoadFrame } from "./road/frame.ts";
import { preparedSkins } from "./road/prepare.ts";
import { createRoadWheel } from "./road/wheel.ts";
import { createCarbonTrackWheel } from "./track/carbon-wheel.ts";
import { createDiscCrankset } from "./track/disc-crankset.ts";
import { at } from "./shapes.ts";
import { type SkinRequest, type Skins, sameSkins, skinsOf } from "./skins.ts";
import { ROAD_MODELS } from "./road-models.ts";
import { TRACK_MODELS } from "./track-models.ts";
import {
  createTrackCrankset,
  createTrackPedal,
  createTrackSprocket,
} from "./track/drivetrain.ts";
import { createRearAxle, createTrackFrame } from "./track/frame.ts";
import { createTrackWheel } from "./track/wheel.ts";

export interface BikeSpec {
  style: BikeStyle;
  model: BikeModel;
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
  /** Surfaces of a carbon frame, when they are already computed */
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

/** Usual look of the paint, which a model may change */
const PAINT: Finish = { metalness: 0.4, roughness: 0.4 };

function free(object: THREE.Object3D) {
  object.traverse((o) => {
    if (o instanceof THREE.InstancedMesh) o.dispose();
    if (o instanceof THREE.Mesh) o.geometry.dispose();
  });
}

/** Frame of a track bike: the same wherever the wheel is in the track ends */
function trackFrame({ model, params, geometry, slot }: BikeSpec) {
  const rearmost = { ...params, chainStay: slot.max };
  const frame = computeGeometry(rearmost);
  const real = trackModel(model)?.geometry;
  const foremost = computeGeometry({ ...params, chainStay: slot.min });
  return {
    params: rearmost,
    geometry: real?.(params, frame) ?? frame,
    /** Of the wheel, from the rear of the track ends to their front */
    travel: frame.bb.x - foremost.bb.x,
    /** Of the frame, from the wheel at the rear to the wheel where it is */
    shift: geometry.bb.x - frame.bb.x,
  };
}

const trackModel = (model: BikeModel): TrackModel | undefined =>
  TRACK_MODELS[model as RealTrackBike];

const roadModel = (model: BikeModel): RoadModel | undefined =>
  ROAD_MODELS[model as RealRoadBike];

/** Which slow surfaces a bike needs, if any */
export function skinRequest(spec: BikeSpec): SkinRequest | null {
  if (spec.style === "road") {
    const model = spec.model === "custom" ? "road" : spec.model;
    return { model, geometry: spec.geometry, travel: 0 };
  }
  if (spec.model === "custom") return null;
  const { geometry, travel } = trackFrame(spec);
  return { model: spec.model, geometry, travel };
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
  private readonly rearPads = new Slot();
  private readonly rearAxle = new Slot();
  private readonly cockpit = new Slot();
  private readonly cables = new Slot();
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
      this.rearPads,
      this.rearAxle,
      this.cockpit,
      this.cables,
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

  /** Surfaces of a new frame, which take time: better computed elsewhere */
  needsSkins(spec: BikeSpec): SkinRequest | null {
    const next = skinRequest(spec);
    const shown = this.spec && skinRequest(this.spec);
    if (!next || next.model !== shown?.model) return null;
    return sameSkins(next, shown) ? null : next;
  }

  update(spec: BikeSpec): void {
    this.spec = spec;
    const { params: p, geometry: g, style, chainring } = spec;
    const m = this.materials;
    m.paint.color.set(spec.paint);
    const real =
      style === "track" ? trackModel(spec.model) : roadModel(spec.model);
    Object.assign(m.paint, PAINT, real?.finish);

    this.crankset.position.copy(at(g.bb));
    this.frontWheel.position.copy(at(g.f));
    if (style === "track") this.updateTrack(spec);
    else this.updateRoad(spec);
    this.rearDerailleur.visible = style === "road";
    this.frontDerailleur.visible = style === "road";
    const rings = style === "track" ? chainring : spec.parts;
    const modern = style === "track" && trackModel(spec.model)?.modern;
    this.crankset.build([style, modern, rings, p.crankLength], () => {
      if (style === "road") {
        return only(createRoadCrankset(m, spec.parts, p.crankLength));
      }
      const create = modern ? createDiscCrankset : createTrackCrankset;
      return only(create(m, chainring, p.crankLength));
    });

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
    const { params: p, sprocket } = spec;
    const m = this.materials;
    const model = trackModel(spec.model);
    if (model) this.updateRealFrame(spec, model);
    else this.updateSteelFrame(spec);
    this.cables.build(["track"], () => only());
    const end = model?.trackEnd;
    this.rearAxle.build(["track", end], () => only(createRearAxle(m, end)));
    const modern = model?.modern;
    for (const position of ["front", "rear"] as const) {
      const wheel = position === "front" ? this.frontWheel : this.rearWheel;
      wheel.build(["track", modern, p.tireWidth], () =>
        only(
          modern
            ? createCarbonTrackWheel(m, position, p.tireWidth)
            : createTrackWheel(m, p.tireWidth),
        ),
      );
    }
    this.sprocket.build(["track", sprocket], () =>
      only(createTrackSprocket(m, sprocket)),
    );
    this.pedals.forEach((slot, i) =>
      slot.build(["track", modern], () => {
        if (modern) return only(createRoadPedal(m, i ? -1 : 1));
        const pedal = createTrackPedal(m);
        pedal.scale.z = i ? -1 : 1;
        return only(pedal);
      }),
    );
  }

  /** Everything is on the frame: seatpost, saddle, stem and bar */
  private updateSteelFrame(spec: BikeSpec): void {
    const { params, geometry, travel, shift } = trackFrame(spec);
    this.frame.build(["track", params, travel], () =>
      only(createTrackFrame(this.materials, params, geometry, travel)),
    );
    this.frame.position.x = shift;
    this.rearPads.build(["track"], () => only());
    for (const slot of [this.cockpit, this.saddle, this.seatpost]) {
      slot.build(["track"], () => only());
    }
  }

  private updateRealFrame(spec: BikeSpec, model: TrackModel): void {
    const { params: p, geometry: g, travel, shift } = trackFrame(spec);
    const m = this.materials;
    this.frame.build([spec.model, g, travel], () => {
      const request = skinRequest(spec)!;
      const skins = spec.skins ?? preparedSkins(request) ?? skinsOf(request);
      return only(model.frame(m, g, skins, travel));
    });
    this.rearPads.build([spec.model, g, travel, shift], () =>
      only(...(model.rearPads ? [model.rearPads(m, g, travel, -shift)] : [])),
    );
    this.seatpost.build([spec.model, p], () => only(model.seatpost(m, p, g)));
    this.cockpit.build([spec.model, g], () => only(model.cockpit(m, g)));
    this.saddle.build([spec.model], () => only(model.saddle(m)));
    this.saddle.position.copy(at(model.saddlePosition(p, g)));
    this.saddle.position.x += shift;
    this.cockpit.position.set(shift, 0, 0);
    for (const slot of [this.frame, this.seatpost, this.rearPads])
      slot.position.x = shift;
  }

  private updateRoad(spec: BikeSpec): void {
    const { params: p, geometry: g, parts, mechanism } = spec;
    const m = this.materials;
    this.frame.position.x = this.seatpost.position.x = 0;
    this.rearAxle.build(["road"], () => only());
    this.rearPads.build(["road"], () => only());
    const model = roadModel(spec.model);
    this.frame.build(["road", spec.model, g], () => {
      const request = skinRequest(spec)!;
      const skins = spec.skins ?? preparedSkins(request) ?? skinsOf(request);
      if (model) return only(model.frame(m, g, skins));
      return only(
        createRoadFrame(m, g, skins.frame),
        createRoadFork(m, g, skins.fork),
        createStem(m, g),
      );
    });
    if (model) {
      this.seatpost.build([spec.model, p], () => only(model.seatpost(m, p, g)));
      this.cockpit.build([spec.model, g], () =>
        only(model.cockpit(m, g, this.gps)),
      );
      this.cockpit.position.set(0, 0, 0);
      this.saddle.build([spec.model], () => only(model.saddle(m)));
      this.saddle.position.copy(at(model.saddlePosition(p, g)));
    } else {
      this.seatpost.build(["road", p], () => only(createSeatpost(m, p, g)));
      this.cockpit.build(["road"], () => only(createHandlebar(m, this.gps)));
      this.cockpit.position.copy(at(handlebarCenter(g)));
      this.saddle.build(["road"], () => only(createSaddle(m)));
      this.saddle.position.copy(at(saddlePosition(p, g)));
    }
    const { control } = parts;
    const cables = model ? model.cables : createRoadHoses;
    this.cables.build([spec.model, g, control], () =>
      only(...(cables ? [cables(m, g, control)] : [])),
    );
    const discs = !model?.rimBrakes;
    this.frontWheel.build(["road", p.tireWidth, discs], () =>
      only(createRoadWheel(m, "front", p.tireWidth, discs)),
    );
    this.rearWheel.build(["road", p.tireWidth, discs], () =>
      only(createRoadWheel(m, "rear", p.tireWidth, discs)),
    );
    this.sprocket.build(["road", parts], () => only(createCassette(m, parts)));
    this.pedals.forEach((slot, i) =>
      slot.build(["road"], () => only(createRoadPedal(m, i ? -1 : 1))),
    );
    const port = model?.port?.(g);
    this.rearDerailleur.build([parts, mechanism, port], () => {
      const view = new RearDerailleurView(m, parts, mechanism, port);
      return { objects: [view], extra: view };
    });
    const { seatAxis } = g;
    this.frontDerailleur.position.copy(at(g.bb));
    const held = { braze: model?.braze, tube: model?.seatTube };
    this.frontDerailleur.build([parts, seatAxis, held], () => {
      if (parts.chainrings.length < 2) return { objects: [], extra: null };
      const view = new FrontDerailleurView(m, parts, g, held);
      return { objects: [view], extra: view };
    });
  }

  /** What is shown, where it is, by layer of a drawing */
  solids(): Solid[] {
    return [
      ...[this.frame, this.rearPads].flatMap((o) => solidsOf("FRAME", o)),
      ...[this.seatpost, this.saddle, this.cockpit, this.cables].flatMap((o) =>
        solidsOf("COCKPIT", o),
      ),
      ...[this.frontWheel, this.rearWheel, this.rearAxle].flatMap((o) =>
        solidsOf("WHEELS", o),
      ),
      ...[
        this.crankset,
        this.sprocket,
        ...this.pedals,
        this.rearDerailleur,
        this.frontDerailleur,
        this.chain.group,
        this.flatTopChain.group,
      ].flatMap((o) => solidsOf("DRIVETRAIN", o)),
    ];
  }

  /** A copy of what is shown, for a glTF file */
  model(name: string): THREE.Group {
    const parts: [string, THREE.Object3D][] = [
      ["Frame", this.frame],
      ["Rear brake pads", this.rearPads],
      ["Seatpost", this.seatpost],
      ["Saddle", this.saddle],
      ["Cockpit", this.cockpit],
      ["Cables", this.cables],
      ["Front wheel", this.frontWheel],
      ["Rear wheel", this.rearWheel],
      ["Rear axle", this.rearAxle],
      ["Crankset", this.crankset],
      ["Sprockets", this.sprocket],
      ["Right pedal", this.pedals[0]],
      ["Left pedal", this.pedals[1]],
      ["Rear derailleur", this.rearDerailleur],
      ["Front derailleur", this.frontDerailleur],
      ["Chain", this.chain.group],
      ["Flat top chain", this.flatTopChain.group],
    ];
    return modelOf(
      name,
      parts.map(([name, object]) => ({ name, object })),
      new Map(Object.entries(this.materials).map(([key, m]) => [m, key])),
    );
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
    this.frame.visible = this.rearPads.visible = display.frame;
    this.rearAxle.visible = display.wheels;
    this.cockpit.visible = this.saddle.visible = display.frame;
    this.seatpost.visible = this.cables.visible = display.frame;
    this.frontWheel.visible = this.rearWheel.visible = display.wheels;
    this.skeleton.visible = display.debug;
    return forward * g.wheelRadius;
  }
}
