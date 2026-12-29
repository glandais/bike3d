import * as THREE from "three";
import type { BikeGeometry } from "../../geometry.ts";
import { pitchRadius } from "../../sim/chain.ts";
import type { RearDerailleur } from "../../sim/road/drive.ts";
import {
  HOUSING,
  WIRE,
  cutHousing,
  type Limits,
} from "../../sim/road/housing.ts";
import { HANGER, type Mechanism } from "../../sim/road/mechanism.ts";
import type { RoadParts } from "../../sim/road/parts.ts";
import { SHIFT } from "../housings.ts";
import type { Materials } from "../materials.ts";
import {
  Part,
  addSocketHead,
  at,
  curveThrough,
  ellipse,
  rod,
  rodMatrix,
  sweep,
  v3,
  keep,
} from "../shapes.ts";
import {
  barrel,
  box as block,
  carve,
  melt,
  pill,
  polygonField,
  sculpt,
  slab,
} from "../sculpt.ts";
import { Linkage } from "./forging.ts";
import { createCage } from "./rear-cage.ts";
import { ModelFront } from "./front-models.ts";
import { type RearLook, rearLook } from "./rear-models.ts";

/** Where the housing leaves the dropout, behind and above the axle */
const PORT_AXIS = v3(-0.766, 0.643, 0.12).normalize();
const PORT = v3(-11.2, 9.4, 78.3);
/** Start of the housing on a frame, from the rear axle */
export interface Port {
  point: THREE.Vector3;
  axis: THREE.Vector3;
}
/** Straight part of the housing, in its ferrules */
const HELD = 8;

/** Replaceable hanger: a ring around the axle, and the thread of the bolt */
function hangerGeometry(): THREE.BufferGeometry {
  const { x, y } = HANGER;
  const length = Math.hypot(x, y);
  const [ux, uy] = [x / length, y / length];
  const outline = melt(
    5,
    barrel([0, 0, 71.6], [0, 0, 76.6], 12.4, 0.8),
    barrel([x, y, 71.6], [x, y, 77.4], 9.4, 0.8),
    slab(
      polygonField([
        [-uy * 8, ux * 8],
        [uy * 8, -ux * 8],
        [x + uy * 6.5, y - ux * 6.5],
        [x - uy * 6.5, y + ux * 6.5],
      ]),
      71.8,
      76.4,
      0.8,
    ),
    // Stop of the derailleur, behind the bolt
    pill([x - 9, y + 1, 74], [x - 10.5, y - 3, 74], 2.2),
  );
  return sculpt(outline, [-24, y - 14, 69, 18, 16, 80], 0.8);
}

/** Rear derailleur, relative to the rear axle. It is moved at each frame. */
export class RearDerailleurView extends Part {
  private readonly links: Part[];
  private readonly knuckle = new Part();
  private readonly cage = new Part();
  private readonly pulleys: [THREE.Object3D, THREE.Object3D];
  private readonly mechanism: Mechanism;
  private readonly port: Port;
  private readonly fixed: THREE.Vector3;
  private readonly stroke: THREE.Vector3;
  /** Axis of the pivots of the links */
  private readonly hinge: THREE.Vector3;
  /** Positions of the links along the stroke, from the middle of both */
  private readonly gaps: number[];
  /** Bare cable, from the body to a point of the outer link */
  private cable?: { wire: THREE.Mesh; start: THREE.Vector3; to: THREE.Vector3 };

  constructor(
    m: Materials,
    parts: RoadParts,
    mechanism: Mechanism,
    port: Port = { point: PORT, axis: PORT_AXIS },
  ) {
    super();
    this.port = port;
    this.mechanism = mechanism;
    this.fixed = v3(...mechanism.fixed);
    this.stroke = v3(...mechanism.stroke);
    this.hinge = v3(...mechanism.along)
      .cross(this.stroke)
      .normalize();
    const look = rearLook(parts);
    const linkage = new Linkage(
      mechanism,
      look.links(mechanism.scale),
      parts.cassette[0].z,
      parts.cassette[parts.cassette.length - 1].z,
    );
    const { length, scale, tilt, bolt } = mechanism;
    const { width } = parts.chain;
    const key = [parts.derailleur, parts.control, scale, linkage.travel, width];
    const same = (name: string, create: () => Part) =>
      keep(JSON.stringify([name, ...key]), create);
    if (bolt === HANGER) this.solid(hangerGeometry(), m.brushed);
    const body = same("body", () => look.body(m, linkage));
    body.position.set(bolt.x, bolt.y, 0);
    body.rotation.z = tilt;
    this.add(body);
    this.gaps = look.links(scale).map(({ gap }) => gap);
    this.links = this.gaps.map((_, i) =>
      same(`link ${i}`, () => look.link(m, i, length)),
    );
    const knuckle = same("knuckle", () =>
      look.knuckle(m, linkage, width / 2 + 5.8),
    );
    knuckle.rotation.z = tilt;
    this.knuckle.add(knuckle);
    const cage = createCage(m, look.shape, look.cage(m), mechanism, parts);
    this.cage.add(cage.part);
    this.pulleys = cage.pulleys;
    this.add(this.knuckle, this.cage, ...this.links);
    if (look.cable) this.addCable(m, look.cable);
    if (look.plug) this.addWire(m, look.plug);
  }

  /** What move() moves */
  get joints(): THREE.Object3D[] {
    const { knuckle, cage, links, pulleys, cable } = this;
    return [
      knuckle,
      cage,
      ...links,
      ...pulleys,
      ...(cable ? [cable.wire] : []),
    ];
  }

  /** From the axes of the body, around the bolt, to the ones of the frame */
  private onBody({ x, y, z }: THREE.Vector3): THREE.Vector3 {
    const { scale, tilt, bolt } = this.mechanism;
    return v3(x * scale, y * scale, z)
      .applyAxisAngle(v3(0, 0, 1), tilt)
      .add(at(bolt));
  }

  /**
   * Housing or wire which turns behind the wheel, from the dropout to an end
   * of the body; out: axis of that end, away from it
   */
  private addLoop(
    m: Materials,
    end: THREE.Vector3,
    out: THREE.Vector3,
    radius: number,
    limits: Limits,
  ): void {
    const { point, axis } = this.port;
    const port = point.clone().addScaledVector(axis, HELD);
    const held = end.clone().addScaledVector(out, HELD);
    const { points } = cutHousing(
      { point: port.toArray(), direction: axis.toArray() },
      { point: held.toArray(), direction: out.clone().negate().toArray() },
      limits,
    );
    // Straight in the ferrules
    const curve = curveThrough([point, ...points.map((p) => v3(...p)), end]);
    this.solid(
      sweep(curve, { section: ellipse(radius), segments: 96, radial: 12 }),
      m.housing,
    );
    const sleeve = (
      p: THREE.Vector3,
      dir: THREE.Vector3,
      [a, b]: [number, number],
      r: number,
    ) =>
      rod(
        p.clone().addScaledVector(dir, a),
        p.clone().addScaledVector(dir, b),
        r,
      );
    this.solid(sleeve(end, out, [-3, HELD - 2], radius + 0.8), m.black);
    this.solid(sleeve(point, axis, [-3, HELD - 2], 3.1), m.black);
    // Boss of the frame around it
    this.solid(sleeve(point, axis, [-5, 2], 4.2), m.paint);
  }

  /** Housing, then the bare cable */
  private addCable(
    m: Materials,
    { from, back, to }: NonNullable<RearLook["cable"]>,
  ): void {
    const { scale } = this.mechanism;
    const start = this.onBody(from);
    const end = this.onBody(back);
    this.addLoop(m, end, end.clone().sub(start).normalize(), SHIFT, HOUSING);
    const wire = this.solid(new THREE.CylinderGeometry(1, 1, 1, 10), m.steel);
    wire.matrixAutoUpdate = false;
    this.cable = { wire, start, to: v3(to.x * scale, to.y * scale, to.z) };
  }

  /** Electric wire, plugged in the body */
  private addWire(
    m: Materials,
    { end, out }: NonNullable<RearLook["plug"]>,
  ): void {
    const turned = out.clone().applyAxisAngle(v3(0, 0, 1), this.mechanism.tilt);
    this.addLoop(m, this.onBody(end), turned, 1.3, WIRE);
  }

  move(rear: RearDerailleur, angles: [number, number]): void {
    const { fixed, stroke, hinge } = this;
    const pivot = v3(...rear.pivot);
    this.knuckle.position.set(rear.axle.x, rear.axle.y, rear.z);
    const along = pivot.clone().sub(fixed).normalize();
    const across = along.clone().cross(hinge);
    this.links.forEach((link, i) => {
      link.matrixAutoUpdate = false;
      link.matrix
        .makeBasis(along, hinge, across)
        .setPosition(fixed.clone().addScaledVector(stroke, this.gaps[i]));
      link.matrixWorldNeedsUpdate = true;
    });
    if (this.cable) {
      const { wire, start, to } = this.cable;
      const clamp = to.clone().applyMatrix4(this.links[0].matrix);
      wire.matrix.copy(rodMatrix(start, clamp, 0.7));
    }
    this.cage.position.copy(this.knuckle.position);
    this.cage.rotation.z = rear.cageAngle;
    this.pulleys.forEach((pulley, i) => {
      pulley.rotation.z = angles[i] - rear.cageAngle;
    });
  }
}

/** Front derailleur, relative to the bottom bracket */
export class FrontDerailleurView extends Part {
  private readonly model: ModelFront;
  /** Bare cable, from the frame */
  private readonly wire?: THREE.Mesh;
  private readonly start: THREE.Vector3;

  private readonly braze: boolean;
  private readonly tube: number;

  /**
   * braze: held by a hanger of the frame, without a clamp; tube: radius of the
   * seat tube in this clamp; from: start of the cable, when it is not in the
   * seat tube
   */
  constructor(
    m: Materials,
    parts: RoadParts,
    g: BikeGeometry,
    {
      braze = false,
      tube = 16.6,
      from,
    }: { braze?: boolean; tube?: number; from?: THREE.Vector3 } = {},
  ) {
    super();
    this.braze = braze;
    this.tube = tube;
    const { chainrings } = parts;
    const ring = chainrings[chainrings.length - 1];
    const radius = pitchRadius(ring.teeth) + 6;
    const center = chainrings.reduce((s, c) => s + c.z, 0) / chainrings.length;
    const middle = center - 9;
    this.model = new ModelFront(m, parts, radius, middle);
    this.add(this.model);
    this.addClamp(
      m,
      g,
      radius + 40,
      this.model.mount,
      parts.derailleur === "classic" ? m.polished : m.black,
    );
    this.start =
      from ?? this.model.exit ?? v3(g.seatAxis.x * 45, g.seatAxis.y * 45, 12);
    if (this.model.cableEnd()) {
      this.wire = this.solid(new THREE.CylinderGeometry(1, 1, 1, 10), m.steel);
      this.wire.matrixAutoUpdate = false;
      this.model.stretch(this.wire, this.start);
    }
    if (parts.control === "wire") this.addWire(m, g, radius + 40, middle);
  }

  /**
   * Electric wire: plugged in the inner face of the body, it enters the seat
   * tube just behind, above the clamp and away from the tire. height: of the
   * clamp; middle: z of the body
   */
  private addWire(
    m: Materials,
    { seatAxis: { x, y } }: BikeGeometry,
    height: number,
    middle: number,
  ): void {
    const { tube } = this;
    // Along the seat tube from the clamp, behind its axis, and sideways
    const on = (up: number, back: number, z: number) =>
      v3(x * (height + up) - y * back, y * (height + up) + x * back, z);
    const plug = [on(30, 17, middle - 9), on(30, 17, middle - 16)] as const;
    // Radius in the section of the tube
    const hole = (up: number, r: number) => on(up, 0.77 * r, 0.64 * r);
    const curve = curveThrough([
      ...plug,
      on(25, 19.5, middle - 19),
      on(18.5, 19.2, middle - 20),
      hole(13.6, tube + 3.4),
      hole(12.5, tube - 5),
    ]);
    this.solid(
      sweep(curve, { section: ellipse(1.3), segments: 40, radial: 10 }),
      m.housing,
    );
    this.solid(rod(...plug, 2.3), m.black);
    // Grommet of the frame
    this.solid(rod(hole(12.5, tube - 5), hole(13.4, tube + 3), 2.9), m.black);
  }

  /** What move() moves */
  get joints(): THREE.Object3D[] {
    const { wire, model } = this;
    return [...(wire ? [wire] : []), ...model.joints];
  }

  /** Clamp of the seat tube, with the arm which holds the body */
  private addClamp(
    m: Materials,
    g: BikeGeometry,
    height: number,
    body: THREE.Vector3,
    metal: THREE.Material,
  ): void {
    const { x, y } = g.seatAxis;
    // z: along the tube, x: towards the drive side
    const frame = new THREE.Matrix4()
      .makeBasis(v3(0, 0, 1), v3(-y, x, 0), v3(x, y, 0))
      .setPosition(x * height, y * height, 0);
    const held = body.clone().applyMatrix4(frame.clone().invert());
    const { plate: half } = this.model;
    const part = keep(
      `clamp ${this.braze} ${this.tube} ${half} ${held.toArray().map((c) => c.toFixed(2))}`,
      () => {
        const clamp = new Part();
        const out = v3(held.x, held.y, 0).normalize();
        // Ears of the screw, on the other side
        const back = out.clone().multiplyScalar(-1);
        const side = v3(-back.y, back.x, 0);
        const ear = (d: number, k: number) =>
          back.clone().multiplyScalar(d).addScaledVector(side, k);
        const on = (p: THREE.Vector3): [number, number, number] => [
          p.x,
          p.y,
          0,
        ];
        const plate = block(held.toArray(), [2.4, 5.5, half], 1.2);
        if (this.braze) {
          const arm = pill(
            on(out.clone().multiplyScalar(10)),
            held.toArray(),
            5.5,
          );
          const reach = Math.hypot(held.x, held.y) + 10;
          const low = Math.min(0, held.z) - 14;
          const high = Math.max(0, held.z) + 14;
          clamp.solid(
            sculpt(
              melt(2.5, arm, plate),
              [-reach, -reach, low, reach, reach, high],
              0.8,
            ),
            metal,
          );
          return clamp;
        }
        const solid = carve(
          0.6,
          melt(
            2.5,
            barrel([0, 0, -6], [0, 0, 6], this.tube + 3.6, 1.4),
            barrel(on(ear(23.5, -5)), on(ear(23.5, 5)), 5, 0.8),
            pill(on(out.clone().multiplyScalar(19)), held.toArray(), 5),
            // Behind the body
            plate,
          ),
          barrel([0, 0, -20], [0, 0, 20], this.tube, 0.2),
          // Slot between the ears
          (px, py, pz) =>
            Math.max(
              Math.abs(px * side.x + py * side.y) - 0.7,
              15 - (px * back.x + py * back.y),
              Math.abs(pz) - 12,
            ),
        );
        const reach = Math.max(30, Math.hypot(held.x, held.y) + 8);
        const low = Math.min(-9, held.z - 11);
        const high = Math.max(9, held.z + 11);
        clamp.solid(
          sculpt(solid, [-reach, -reach, low, reach, reach, high], 0.8),
          metal,
        );
        addSocketHead(clamp, ear(23.5, 5), side, [3.6, 2.6], [m.steel, m.pit]);
        return clamp;
      },
    );
    // Set, not applied: the part may come from a previous derailleur
    frame.decompose(part.position, part.quaternion, part.scale);
    this.add(part);
  }

  /** z: lateral position of the cage */
  move(z: number): void {
    this.model.move(z);
    if (this.wire) this.model.stretch(this.wire, this.start);
  }
}
