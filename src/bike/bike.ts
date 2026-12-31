import * as THREE from "three";
import type { Cockpit } from "../cockpit.ts";
import {
  computeGeometry,
  headTubeTop,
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
import { type Parts, ownParts } from "../parts.ts";
import { SADDLES, railHeight } from "../saddle.ts";
import type { Solid } from "../cad/outlines.ts";
import { modelOf } from "../cad/model.ts";
import { solidsOf } from "../cad/solids.ts";
import type { DrivetrainPose } from "../sim/pose.ts";
import type { RearDerailleur } from "../sim/road/drive.ts";
import type { Mechanism } from "../sim/road/mechanism.ts";
import { footAngle } from "../sim/foot.ts";
import type { RoadParts } from "../sim/road/parts.ts";
import { type ChainKind, ChainView } from "./chain.ts";
import { createStemPart } from "./cockpit-parts.ts";
import { createMaterials } from "./materials.ts";
import type { Finish, TrackModel } from "./metal/model.ts";
import { MotionBlur } from "./motion.ts";
import { copyMaterial, receiveOcclusion, type Shaded } from "./occlusion.ts";
import { createRoadCockpit } from "./road-cockpit.ts";
import type { RoadModel } from "./road-model.ts";
import {
  COVER,
  createHeadsetCover,
  createStem,
  handlebarCenter,
} from "./road/cockpit.ts";
import { caliperOf } from "./road/calipers.ts";
import { findBar } from "./rider/bar-place.ts";
import { seatOf } from "./rider/seat.ts";
import { type Contacts, type PedalAt, Rider } from "./rider/rider.ts";
import type { Posture, RiderSpec } from "./rider/rider.ts";
import type { ShoeKind } from "./rider/shoes.ts";
import { GpsScreen } from "./road/gps-screen.ts";
import { controlsOf } from "./road/hoods.ts";
import { COVER_EXITS, createRoadHoses } from "./road/hoses.ts";
import { FrontDerailleurView, RearDerailleurView } from "./road/derailleurs.ts";
import {
  createCassette,
  createRoadCrankset,
  PEDAL_FACE,
} from "./road/drivetrain.ts";
import { createRoadFork, createRoadFrame } from "./road/frame.ts";
import { AXLE as ROAD_AXLE } from "./road/pedal-parts.ts";
import { createRoadPedal } from "./road/pedal.ts";
import { AXLE as SPD_AXLE, createSpdPedal } from "./road/spd-pedal.ts";
import { preparedSkins } from "./road/prepare.ts";
import { createRoadWheel } from "./road/wheel.ts";
import { createCarbonTrackWheel } from "./track/carbon-wheel.ts";
import { createDiscCrankset } from "./track/disc-crankset.ts";
import { createPostPart, createSaddlePart, railsPlace } from "./seats.ts";
import { at } from "./shapes.ts";
import { type SkinRequest, type Skins, skinsOf } from "./skins.ts";
import {
  Merged,
  REPLACED,
  StandIn,
  type Rigid,
  rigidParts,
} from "./stand-ins.ts";
import { ROAD_MODELS } from "./road-models.ts";
import { TRACK_MODELS } from "./track-models.ts";
import {
  CRANK_FACE,
  PEDAL_Z,
  createTrackCrankset,
  createTrackPedal,
  createTrackSprocket,
} from "./track/drivetrain.ts";
import { createQuillCockpit } from "./track/cockpit.ts";
import { createRearAxle, createTrackFrame } from "./track/frame.ts";
import { createTrackWheel } from "./track/wheel.ts";

export interface BikeSpec {
  style: BikeStyle;
  model: BikeModel;
  params: GeometryParams;
  geometry: BikeGeometry;
  cockpit: Cockpit;
  /** The ones of the frame unless they are given */
  fitted?: Parts;
  /** The wanted one: see fitSaddle */
  saddleHeight: number;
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
  /** Null: nobody is on the bike */
  rider: RiderSpec | null;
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

/** Height of the rails of the saddle, along the seat tube */
const railsOf = (spec: BikeSpec): number =>
  railHeight(
    spec.style,
    spec.model,
    spec.params,
    spec.saddleHeight,
    partsOf(spec),
  );

/** What is on the bike, but for the drivetrain of a road bike */
const partsOf = ({ fitted, style, model, cockpit }: BikeSpec): Parts =>
  fitted ?? ownParts(style, model, cockpit.kind);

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

/** The surfaces of the frame, computed here when they are not known yet */
function frameSkins(spec: BikeSpec): Skins {
  const request = skinRequest(spec)!;
  return spec.skins ?? preparedSkins(request) ?? skinsOf(request);
}

interface Content<T> {
  objects: THREE.Object3D[];
  extra: T;
}

/** Holds a part, which is only built again when what it depends on changes */
class Slot<T = null> extends THREE.Group {
  private key = "";
  /** Built ahead, while the previous one is still shown */
  private ready: (Content<T> & { key: string }) | null = null;
  extra!: T;

  /** Neither shown nor built ahead */
  lacks(key: string): boolean {
    return key !== this.key && key !== this.ready?.key;
  }

  prepare(key: string, create: () => Content<T>): void {
    if (!this.lacks(key)) return;
    this.drop();
    this.ready = { key, ...create() };
  }

  build(key: string, create: () => Content<T>): void {
    if (key !== this.key) {
      const { objects, extra } =
        this.ready?.key === key ? this.ready : create();
      if (this.ready?.key === key) this.ready = null;
      free(this);
      this.clear();
      this.key = key;
      if (objects.length) this.add(...objects);
      this.extra = extra;
    }
    this.drop();
  }

  /** What was built ahead for a bike which is not wanted any more */
  private drop(): void {
    this.ready?.objects.forEach(free);
    this.ready = null;
  }
}

const only = (...objects: THREE.Object3D[]) => ({ objects, extra: null });

export type PartName =
  | "frame"
  | "seatpost"
  | "rearPads"
  | "rearAxle"
  | "cockpit"
  | "cables"
  | "saddle"
  | "frontWheel"
  | "rearWheel"
  | "crankset"
  | "sprocket"
  | "pedals"
  | "rearDerailleur"
  | "frontDerailleur";

/** A part of a bike, to build now or ahead */
export interface Part {
  name: PartName;
  /** Neither shown nor built ahead */
  missing: () => boolean;
  prepare: () => void;
  build: () => void;
}

function part<T>(
  name: PartName,
  slot: Slot<T>,
  key: unknown[],
  create: () => Content<T>,
): Part {
  const text = JSON.stringify(key);
  return {
    name,
    missing: () => slot.lacks(text),
    prepare: () => slot.prepare(text, create),
    build: () => slot.build(text, create),
  };
}

/** What the rider wears for each pedal */
const SHOES: Record<Parts["pedals"], ShoeKind> = {
  toeclips: "plain",
  clipless: "road",
  spd: "gravel",
};
/** From the face of the crank arm to the middle of the shoe */
const SHOE: Record<Parts["pedals"], number> = {
  toeclips: PEDAL_Z - CRANK_FACE,
  clipless: ROAD_AXLE,
  spd: SPD_AXLE,
};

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
  /** With their axles, which turn with the crank arms */
  private readonly pedals = [
    new Slot<THREE.Object3D>(),
    new Slot<THREE.Object3D>(),
  ];
  private readonly rearDerailleur = new Slot<RearDerailleurView | null>();
  private readonly frontDerailleur = new Slot<FrontDerailleurView | null>();
  private readonly rider = new Rider(this.materials);
  /** Only the one of the drivetrain is visible */
  private readonly chains: Record<ChainKind, ChainView> = {
    track: new ChainView(this.materials, "track"),
    flatTop: new ChainView(this.materials, "flatTop"),
    road: new ChainView(this.materials, "road"),
  };
  private readonly skeleton = new THREE.LineSegments(
    new THREE.BufferGeometry(),
    new THREE.LineBasicMaterial({ color: "#ff2d55", depthTest: false }),
  );
  /** Materials of the instances */
  private readonly copies = new Map<THREE.Material, THREE.Material>();
  private spec: BikeSpec | null = null;
  private previousWheel = 0;
  private previousPose: DrivetrainPose | null = null;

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
      this.rider,
      ...Object.values(this.chains).map(({ group }) => group),
      this.skeleton,
    );
    this.skeleton.renderOrder = 1;
    this.skeleton.frustumCulled = false;
  }

  /** The bike which is shown */
  get shown(): BikeSpec | null {
    return this.spec;
  }

  update(spec: BikeSpec): void {
    this.spec = spec;
    const { geometry: g, style } = spec;
    const m = this.materials;
    m.paint.color.set(spec.paint);
    m.jerseyBand.color.set(spec.paint);
    const real =
      style === "track" ? trackModel(spec.model) : roadModel(spec.model);
    Object.assign(m.paint, PAINT, real?.finish);

    for (const { build } of this.parts(spec)) build();
    this.crankset.position.copy(at(g.bb));
    this.frontWheel.position.copy(at(g.f));
    if (style === "track") this.placeTrack(spec);
    else this.placeRoad(spec);
    const shoes = SHOES[partsOf(spec).pedals];
    const rider = spec.rider && { ...spec.rider, shoes };
    this.rider.build(rider, this.contacts(spec), this.pedalOf(spec));
    this.rearDerailleur.visible = style === "road";
    this.frontDerailleur.visible = style === "road";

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
    this.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      [o.material].flat().forEach(receiveOcclusion);
      if (o instanceof THREE.InstancedMesh) {
        o.material = this.materialOfInstances(o.material);
      }
    });
  }

  /** Angles of the rider, if there is one */
  get posture(): Posture | null {
    return this.rider.posture;
  }

  /** What holds the rider, once the parts are placed */
  private contacts(spec: BikeSpec): Contacts | null {
    const bar = findBar(this.cockpit);
    if (!spec.rider || !bar) return null;
    this.updateMatrixWorld(true);
    const center = this.worldToLocal(bar.getWorldPosition(new THREE.Vector3()));
    const { above } = SADDLES[partsOf(spec).saddle];
    const saddle = this.saddle.position.clone();
    saddle.y += above;
    const shape = seatOf(this.saddle);
    const seat = shape && { shape, at: this.saddle.position.clone() };
    return { saddle, bar, center, seat };
  }

  /** The right pedal, in the middle of the shoe */
  private pedalOf(spec: BikeSpec): PedalAt {
    const { bb } = spec.geometry;
    const { crankLength } = spec.params;
    const { crankset, pedals } = partsOf(spec);
    const track = spec.style === "track" && crankset !== "solid";
    const z = (track ? CRANK_FACE : PEDAL_FACE) + SHOE[pedals];
    return (a) => {
      const p = new THREE.Vector3(
        bb.x + crankLength * Math.cos(a),
        bb.y + crankLength * Math.sin(a),
        z,
      );
      return { p, foot: footAngle(a) };
    };
  }

  /**
   * Parts which do not move relative to each other: they shade each other. The
   * tires turn without changing shape, so they shade the frame too.
   */
  shaded(): Shaded[] {
    const fixed = [
      this.frame,
      this.seatpost,
      this.rearPads,
      this.cockpit,
      this.cables,
      this.saddle,
    ];
    const wheels = [this.frontWheel, this.rearWheel];
    const group = (slots: THREE.Object3D[], around: THREE.Object3D[] = []) => {
      const meshes = (of: THREE.Object3D[]) =>
        of.flatMap((slot) => {
          const found: THREE.Mesh[] = [];
          slot.traverse((o) => {
            if (!(o instanceof THREE.Mesh)) return;
            // Bolts and spokes share the shape of a single one
            if (o instanceof THREE.InstancedMesh || o instanceof MotionBlur) {
              return;
            }
            // Those which are not drawn are in a merged one
            if (!o.layers.isEnabled(0)) return;
            found.push(o);
          });
          return found;
        });
      const receivers = meshes(slots);
      const all = [...slots, ...around];
      return {
        key: JSON.stringify([
          receivers.concat(meshes(around)).map(({ geometry }) => geometry.id),
          // Alone, a part looks the same everywhere
          all.length > 1 ? all.map(({ position }) => position.toArray()) : [],
        ]),
        receivers,
        // The markings are on the surface of the parts
        occluders: meshes(all)
          .filter(
            ({ material }) => ![material].flat().some((m) => m.transparent),
          )
          .map((mesh) => ({
            geometry: mesh instanceof Merged ? mesh.rough : mesh.geometry,
            matrixWorld: mesh.matrixWorld,
          })),
      };
    };
    this.updateMatrixWorld(true);
    const moving = [
      ...wheels,
      this.crankset,
      this.sprocket,
      ...this.pedals,
      ...[this.rearDerailleur, this.frontDerailleur].filter((o) => o.visible),
      ...this.rider.nodes.map(([, node]) => node),
    ];
    const { bending } = this.rider;
    return [
      group(fixed, wheels),
      ...moving.map((slot) => {
        const alone = group([slot]);
        if (slot !== bending?.mesh) return alone;
        const poses = () => this.rider.turnOfBody();
        return { ...alone, key: alone.key + bending.key, poses };
      }),
    ];
  }

  /**
   * A copy: three searches the program of a material again each time that it
   * goes from a mesh to instances, or back.
   */
  private materialOfInstances(material: THREE.Material): THREE.Material {
    const { copies } = this;
    // Already one of them
    if ([...copies.values()].includes(material)) return material;
    let copy = copies.get(material);
    if (!copy) {
      copy = copyMaterial(material);
      copies.set(material, copy);
    }
    return copy;
  }

  /** The meshes by what moves together; nothing else moves between two builds */
  rigid(): Rigid[] {
    const slots = [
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
      ...Object.values(this.chains).map(({ group }) => group),
    ];
    const joints = new Set<THREE.Object3D>([
      ...(this.rearDerailleur.extra?.joints ?? []),
      ...(this.frontDerailleur.extra?.joints ?? []),
      ...this.pedals.map(({ extra }) => extra),
    ]);
    // The spokes disappear when the wheel turns
    for (const wheel of [this.frontWheel, this.rearWheel]) {
      wheel.traverse((o) => {
        if (o instanceof MotionBlur)
          o.sharp.forEach((part) => joints.add(part));
      });
    }
    return [
      ...slots.flatMap((slot) => rigidParts(slot, joints)),
      ...this.rider.rigid(),
    ];
  }

  /** What a bike is made of; nothing changes until a part is built */
  parts(spec: BikeSpec): Part[] {
    return spec.style === "track"
      ? this.trackParts(spec)
      : this.roadParts(spec);
  }

  private trackParts(spec: BikeSpec): Part[] {
    const { params: p, chainring, sprocket } = spec;
    const m = this.materials;
    const model = trackModel(spec.model);
    const end = model?.trackEnd;
    const { wheels, crankset } = partsOf(spec);
    const carbon = wheels === "carbon";
    const solid = crankset === "solid";
    const wheel = (position: "front" | "rear") => () =>
      only(
        carbon
          ? createCarbonTrackWheel(m, position, p.tireWidth)
          : createTrackWheel(m, p.tireWidth),
      );
    const wheelKey = ["track", carbon, p.tireWidth];
    return [
      ...(model
        ? this.realFrameParts(spec, model)
        : this.steelFrameParts(spec)),
      part("rearAxle", this.rearAxle, ["track", end], () =>
        only(createRearAxle(m, end)),
      ),
      part("frontWheel", this.frontWheel, wheelKey, wheel("front")),
      part("rearWheel", this.rearWheel, wheelKey, wheel("rear")),
      part("sprocket", this.sprocket, ["track", sprocket], () =>
        only(createTrackSprocket(m, sprocket)),
      ),
      ...this.pedalParts(spec, solid ? PEDAL_FACE : CRANK_FACE),
      part(
        "crankset",
        this.crankset,
        ["track", solid, chainring, p.crankLength],
        () => {
          const create = solid ? createDiscCrankset : createTrackCrankset;
          return only(create(m, chainring, p.crankLength));
        },
      ),
    ];
  }

  /** face: outside of the crank arms, from the middle */
  private pedalParts(spec: BikeSpec, face: number): Part[] {
    const m = this.materials;
    const { pedals } = partsOf(spec);
    return this.pedals.map((slot, i) =>
      part("pedals", slot, [pedals, face], () => {
        const side = i ? -1 : 1;
        const clipless = pedals !== "toeclips";
        const create = pedals === "spd" ? createSpdPedal : createRoadPedal;
        const pedal = clipless ? create(m, side) : createTrackPedal(m);
        if (!clipless) pedal.view.scale.z = side;
        // Each one is drawn against its own crank arm
        pedal.view.position.z =
          side * (face - (clipless ? PEDAL_FACE : CRANK_FACE));
        return { objects: [pedal.view], extra: pedal.axle };
      }),
    );
  }

  private seatParts(spec: BikeSpec, g: BikeGeometry): Part[] {
    const m = this.materials;
    const { seatpost, saddle } = partsOf(spec);
    const rails = railsOf(spec);
    return [
      part("seatpost", this.seatpost, [seatpost, g, rails], () =>
        only(createPostPart(m, rails, g, seatpost)),
      ),
      part("saddle", this.saddle, [saddle], () =>
        only(createSaddlePart(m, saddle)),
      ),
    ];
  }

  private placeSaddle(spec: BikeSpec, g: BikeGeometry): void {
    const { seatpost } = partsOf(spec);
    this.saddle.position.copy(at(railsPlace(railsOf(spec), g, seatpost)));
  }

  private steelFrameParts(spec: BikeSpec): Part[] {
    const { params, geometry, travel } = trackFrame(spec);
    const m = this.materials;
    return [
      part("frame", this.frame, ["track", params, travel], () =>
        only(createTrackFrame(m, params, geometry, travel)),
      ),
      part("rearPads", this.rearPads, ["track"], () => only()),
      part("cockpit", this.cockpit, ["track", geometry, spec.cockpit], () =>
        only(createQuillCockpit(m, geometry, spec.cockpit)),
      ),
      part("cables", this.cables, ["track"], () => only()),
      ...this.seatParts(spec, geometry),
    ];
  }

  private realFrameParts(spec: BikeSpec, model: TrackModel): Part[] {
    const { geometry: g, travel, shift } = trackFrame(spec);
    const parts = partsOf(spec);
    const { stem, bar } = parts;
    const m = this.materials;
    return [
      part("frame", this.frame, [spec.model, g, travel], () =>
        only(model.frame(m, g, frameSkins(spec), travel)),
      ),
      part("rearPads", this.rearPads, [spec.model, g, travel, shift], () =>
        only(...(model.rearPads ? [model.rearPads(m, g, travel, -shift)] : [])),
      ),
      ...this.seatParts(spec, g),
      part(
        "cockpit",
        this.cockpit,
        [spec.model, g, spec.cockpit, stem, bar],
        () => only(model.cockpit(m, g, spec.cockpit, parts)),
      ),
      part(
        "cables",
        this.cables,
        model.cables
          ? [spec.model, g, travel, spec.cockpit, stem, bar]
          : ["track"],
        () =>
          only(
            ...(model.cables
              ? [model.cables(m, g, travel, spec.cockpit, parts)]
              : []),
          ),
      ),
    ];
  }

  private placeTrack(spec: BikeSpec): void {
    const { geometry: g, shift } = trackFrame(spec);
    this.frame.position.x = this.cables.position.x = shift;
    this.cockpit.position.x = this.seatpost.position.x = shift;
    this.placeSaddle(spec, g);
    this.saddle.position.x += shift;
    this.rearPads.position.x = shift;
  }

  private roadParts(spec: BikeSpec): Part[] {
    const { params: p, geometry: g, parts, mechanism, cockpit } = spec;
    const fitted = partsOf(spec);
    const { stem, bar } = fitted;
    const m = this.materials;
    const model = roadModel(spec.model);
    const { control } = parts;
    const single = parts.chainrings.length < 2;
    const controls = controlsOf(parts);
    // A flat bar has its own levers, only its shifters change
    const levers = cockpit.kind === "flat" ? controls.shifters : controls.hood;
    const hoses = model ? model.cables : createRoadHoses;
    // Inside of a one-piece cockpit
    const cables = cockpit.kind === "integrated" ? undefined : hoses;
    const discs = !model?.rimBrakes;
    const caliper = caliperOf(parts);
    // Those on the rims are the ones of the bike
    const brakes = discs ? caliper : null;
    const wheel = (position: "front" | "rear") => () =>
      only(createRoadWheel(m, position, p.tireWidth, discs));
    const wheelKey = ["road", p.tireWidth, discs];
    const port = model?.port?.(g, control);
    const braze = model?.braze;
    const held = {
      braze: braze && ((height: number) => braze(g, height)),
      tube: model?.seatTube,
      from: model?.frontWire?.(g),
    };
    return [
      part("rearAxle", this.rearAxle, ["road"], () => only()),
      part("rearPads", this.rearPads, ["road"], () => only()),
      part("frame", this.frame, ["road", spec.model, g, brakes], () => {
        const skins = frameSkins(spec);
        if (model) return only(model.frame(m, g, skins, caliper));
        return only(
          createRoadFrame(m, g, skins.frame, caliper),
          createRoadFork(m, g, skins.fork, caliper),
        );
      }),
      ...this.seatParts(spec, g),
      part(
        "cockpit",
        this.cockpit,
        ["road", spec.model, g, cockpit, levers, stem, bar],
        () =>
          only(
            model
              ? model.cockpit(m, g, this.gps, cockpit, controls, fitted)
              : this.customCockpit(spec),
          ),
      ),
      part(
        "cables",
        this.cables,
        [spec.model, g, control, cockpit, single, stem, bar],
        () =>
          only(
            ...(cables ? [cables(m, g, control, cockpit, single, fitted)] : []),
          ),
      ),
      part("frontWheel", this.frontWheel, wheelKey, wheel("front")),
      part("rearWheel", this.rearWheel, wheelKey, wheel("rear")),
      part("sprocket", this.sprocket, ["road", parts], () =>
        only(createCassette(m, parts)),
      ),
      ...this.pedalParts(spec, PEDAL_FACE),
      part(
        "rearDerailleur",
        this.rearDerailleur,
        [parts, mechanism, port],
        () => {
          const view = new RearDerailleurView(m, parts, mechanism, port);
          return { objects: [view], extra: view };
        },
      ),
      part(
        "frontDerailleur",
        this.frontDerailleur,
        // The hanger fits the seat tube around it
        [parts, g.seatAxis, held, braze?.(g, 140)],
        () => {
          if (parts.chainrings.length < 2) return { objects: [], extra: null };
          const view = new FrontDerailleurView(m, parts, g, held);
          return { objects: [view], extra: view };
        },
      ),
      part("crankset", this.crankset, ["road", parts, p.crankLength], () =>
        only(createRoadCrankset(m, parts, p.crankLength)),
      ),
    ];
  }

  private customCockpit(spec: BikeSpec): THREE.Group {
    const { geometry: g, cockpit, parts } = spec;
    const m = this.materials;
    const fitted = partsOf(spec);
    return createRoadCockpit(m, g, this.gps, cockpit, {
      parts: fitted,
      controls: controlsOf(parts),
      stem: () => {
        // Its cover comes with it
        if (fitted.stem === "road") {
          return {
            stem: createStem(m, g, cockpit),
            bar: at(handlebarCenter(g, cockpit)),
          };
        }
        const place = { base: COVER, covered: true };
        const other = createStemPart(m, g, cockpit, fitted.stem, place);
        const cover = createHeadsetCover(m, g, cockpit);
        return { ...other, stem: other.stem.add(cover) };
      },
      top: at(headTubeTop(g)),
      base: COVER,
      exits: COVER_EXITS,
      cover: () => createHeadsetCover(m, g, cockpit),
    });
  }

  private placeRoad(spec: BikeSpec): void {
    const { geometry: g } = spec;
    this.frame.position.x = this.seatpost.position.x = 0;
    this.cockpit.position.x = this.cables.position.x = 0;
    this.placeSaddle(spec, g);
    this.frontDerailleur.position.copy(at(g.bb));
  }

  /** What is shown, where it is, by layer of a drawing */
  solids(): Solid[] {
    this.blur(0);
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
        ...Object.values(this.chains).map(({ group }) => group),
      ].flatMap((o) => solidsOf("DRIVETRAIN", o)),
    ];
  }

  /** A copy of what is shown, for a glTF file */
  model(name: string): THREE.Group {
    this.blur(0);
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
      ["Chain", this.chains.track.group],
      ["Flat top chain", this.chains.flatTop.group],
      ["Road chain", this.chains.road.group],
      ...this.rider.nodes,
    ];
    return modelOf(
      name,
      parts.map(([name, object]) => ({ name, object })),
      new Map(
        Object.entries(this.materials).flatMap(([key, m]) =>
          [m, this.copies.get(m)].flatMap((of) => (of ? [[of, key]] : [])),
        ),
      ),
    );
  }

  /** The visible point of the bike at a place of the image, in the scene */
  pick(pointer: THREE.Vector2, camera: THREE.Camera): THREE.Vector3 | null {
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(pointer, camera);
    raycaster.layers.enable(REPLACED);
    const meshes: THREE.Object3D[] = [];
    this.traverseVisible((o) => {
      if (!(o instanceof THREE.Mesh) || o instanceof StandIn) return;
      // Out of date once the instances have moved
      if (o instanceof THREE.InstancedMesh) o.boundingSphere = null;
      meshes.push(o);
    });
    return raycaster.intersectObjects(meshes, false)[0]?.point ?? null;
  }

  /** Around the bike, in the scene: what turns stays inside */
  box(): THREE.Box3 {
    this.updateMatrixWorld(true);
    const box = new THREE.Box3();
    const one = new THREE.Box3();
    this.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || o instanceof MotionBlur) return;
      if (o instanceof THREE.InstancedMesh) o.boundingBox = null;
      if (o.castShadow) box.union(one.setFromObject(o));
    });
    return box;
  }

  /** angle: turned by the wheels since the last image */
  private blur(angle: number): void {
    for (const wheel of [this.frontWheel, this.rearWheel]) {
      wheel.traverse((o) => {
        if (o instanceof MotionBlur) o.show(angle);
      });
    }
  }

  /**
   * Moves the parts; returns the distance covered by the bike, in mm. moving:
   * its wheels are blurred.
   */
  move(
    pose: DrivetrainPose,
    derailleurs: Derailleurs,
    display: Display,
    moving: boolean,
  ): number {
    const { spec } = this;
    if (!spec) return 0;
    const { params: p, geometry: g, style } = spec;
    this.crankset.rotation.z = pose.crank;
    this.sprocket.rotation.z = pose.sprocket;
    this.rearWheel.rotation.z = pose.wheel;
    this.pedals.forEach((pedal, i) => {
      const a = pose.crank + i * Math.PI;
      pedal.position.set(
        g.bb.x + p.crankLength * Math.cos(a),
        g.bb.y + p.crankLength * Math.sin(a),
        0,
      );
      // The body follows the shoe, the axle is screwed in the crank arm
      const foot = footAngle(a);
      pedal.rotation.z = foot;
      pedal.extra.rotation.z = a - foot;
    });
    const pedalAt = this.pedalOf(spec);
    this.rider.pedal(
      [1, -1].map((side, i) => {
        const { p, foot } = pedalAt(pose.crank + i * Math.PI);
        return { p: p.setZ(side * p.z), foot };
      }),
    );
    if (style === "road") {
      this.rearDerailleur.extra?.move(derailleurs.rear, pose.pulleys);
      this.frontDerailleur.extra?.move(derailleurs.frontZ);
    }
    const turn = this.previousWheel - pose.wheel;
    const forward = Math.atan2(Math.sin(turn), Math.cos(turn));
    this.previousWheel = pose.wheel;
    this.frontWheel.rotation.z -= forward;
    // The same place again only means that the simulation is late
    if (!moving) this.blur(0);
    else if (turn !== 0 || pose !== this.previousPose) this.blur(forward);
    this.previousPose = pose;

    const { width, flatTop } = spec.parts.chain;
    const kind = style === "track" ? "track" : flatTop ? "flatTop" : "road";
    for (const [name, { group }] of Object.entries(this.chains))
      group.visible = name === kind;
    this.chains[kind].update(pose, {
      width: style === "road" ? width : undefined,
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
