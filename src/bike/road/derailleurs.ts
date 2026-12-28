import * as THREE from "three";
import type { BikeGeometry, Point } from "../../geometry.ts";
import { pitchRadius } from "../../sim/chain.ts";
import {
  FRONT_CAGE,
  FRONT_CAGE_X,
  type RearDerailleur,
} from "../../sim/road/drive.ts";
import {
  HOUSING,
  WIRE,
  cutHousing,
  type Limits,
} from "../../sim/road/housing.ts";
import { HANGER, type Mechanism } from "../../sim/road/mechanism.ts";
import type { RoadParts } from "../../sim/road/parts.ts";
import type { Materials } from "../materials.ts";
import {
  Part,
  addSocketHead,
  at,
  capsule,
  circlePath,
  curveThrough,
  disc,
  ellipse,
  plate,
  rod,
  rodMatrix,
  sweep,
  v3,
  keep,
} from "../shapes.ts";
import { teethShape } from "../teeth.ts";
import { decal } from "../decals.ts";
import {
  barrel,
  box as block,
  carve,
  corner,
  melt,
  pill,
  polygonField,
  sculpt,
  slab,
} from "../sculpt.ts";
import { SHAPES, knuckleSize, type Outline } from "./derailleur-shapes.ts";
import { Linkage, addBolt, common, forged, scaled, under } from "./forging.ts";
import { createCage } from "./rear-cage.ts";
import { ModelFront } from "./front-models.ts";
import { REAR_LOOKS, type RearLook } from "./rear-models.ts";

const { smoothstep } = THREE.MathUtils;

/** Where the housing leaves the dropout, behind and above the axle */
const PORT_AXIS = v3(-0.766, 0.643, 0.12).normalize();
const PORT = v3(-11.2, 9.4, 78.3);
/** Straight part of the housing, in its ferrules */
const HELD = 8;

/** Barrel adjuster of the Shimano derailleurs, see RearLook */
const SHIMANO_CABLE = {
  from: v3(-66.4, -8.2, 84),
  back: v3(-76, -1, 84),
  to: v3(9, -4, 7),
};

/** Connector of the wire, in the top of the motor behind its pivot */
const PLUG = v3(-58, -19, 80);
const PLUG_AXIS = v3(-0.34, 0.94, 0).normalize();

/** Half distance between the two links, along the stroke */
const LINK_GAP = 8;

/** Links of Shimano, from the outside: position and half width along the hinges */
const LINKS: { shift: number; width: number; metal: keyof Materials }[] = [
  { shift: 1, width: 11, metal: "anodized" },
  { shift: -5, width: 7, metal: "black" },
];

/** Wide forged link which hides the others, x: along it, z: outwards */
function addOuterLink(link: Part, m: Materials, length: number): void {
  const outline = polygonField(
    [
      [-7, -10],
      [-8, 9],
      [-3, 13.5],
      [length * 0.4, 15],
      [length - 2, 14],
      [length + 5, 9],
      [length + 5, -9],
      [length - 1, -13.5],
      [length * 0.45, -10.5],
      [0, -12.5],
    ],
    2.5,
  );
  const body = melt(
    3,
    slab(outline, -1.6, 4.4, 2.2),
    barrel([0, -12, 0], [0, 13, 0], 5.4, 1),
    barrel([length, -13, 0], [length, 13, 0], 5.4, 1),
  );
  const shaped = carve(
    3,
    body,
    // Hollow along its upper edge
    pill([-6, 15, 17], [length + 8, 9.5, 16.4], 13.4),
  );
  link.solid(sculpt(shaped, [-14, -17, -8, length + 12, 19, 9], 0.9), m.crank);
  const half = length / 2 - 1;
  link.add(
    decal("BIKE3D", (x, y) => v3(half + x, y - 5.6, 4.55), {
      height: 6.5,
      color: "#a9acb0",
      font: "italic 800 $px sans-serif",
    }),
  );
  for (const x of [0, length]) {
    link.solid(rod(v3(x, -13.8, 0), v3(x, 13.8, 0), 2.4), m.steel);
  }
}

/**
 * Fixed body with its motor: a faceted housing, then the arm which comes from
 * the axle and holds the pivots of the links, with a hollow side
 */
function motorGeometry(): THREE.BufferGeometry {
  const housing = common(
    2,
    slab(polygonField(SHAPES.shimano.bodyWire as Outline), 71, 93, 2.5),
    // Facets towards the rear, the bottom and the top
    under(0.42, 0, 119),
    under(0, 0.5, 115.5),
    under(0, -0.45, 80),
  );
  const arm = common(
    1.5,
    slab(
      polygonField([
        [-40, -8],
        [-22, -8],
        [-15, -26],
        [-14, -52],
        [-25, -56],
        [-38, -40],
        [-52, -24],
      ]),
      76,
      98,
      2,
    ),
    under(0.35, 0.1, 109.5),
  );
  const shape = carve(
    1.6,
    melt(2, housing, arm, barrel([-31, -15, 76], [-31, -15, 96], 12.8, 1.2)),
    pill([-34, -31, 103], [-20, -46, 101], 9),
  );
  return sculpt(shape, [-88, -66, 68, -8, 2, 101], 1);
}

/** Moving body over the spring of the cage: flat facets around a dome */
function knuckleGeometry(z0: number, top: number): THREE.BufferGeometry {
  const outline = polygonField(SHAPES.shimano.knuckle as Outline);
  const shape = common(
    2.5,
    slab(outline, z0, top, 2.5),
    under(-0.55, 0, top + 4.5),
    under(0, 0.5, top + 5.5),
    under(-0.25, -0.5, top + 6.5),
  );
  return sculpt(shape, [-26, -27, z0 - 3, 26, 27, top + 3], 1);
}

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
  private readonly fixed: THREE.Vector3;
  private readonly stroke: THREE.Vector3;
  /** Axis of the pivots of the links */
  private readonly hinge: THREE.Vector3;
  /** Positions of the links along the stroke, from the middle of both */
  private readonly gaps: number[] = [-LINK_GAP, LINK_GAP];
  /** Bare cable, from the body to a point of the outer link */
  private cable?: { wire: THREE.Mesh; start: THREE.Vector3; to: THREE.Vector3 };

  constructor(m: Materials, parts: RoadParts, mechanism: Mechanism) {
    super();
    this.mechanism = mechanism;
    this.fixed = v3(...mechanism.fixed);
    this.stroke = v3(...mechanism.stroke);
    this.hinge = v3(...mechanism.along)
      .cross(this.stroke)
      .normalize();
    const look = REAR_LOOKS[parts.derailleur];
    if (look) {
      const linkage = new Linkage(
        mechanism,
        look.links(mechanism.scale),
        parts.cassette[0].z,
        parts.cassette[parts.cassette.length - 1].z,
      );
      const { length, scale, tilt, bolt } = mechanism;
      const { width } = parts.chain;
      const key = [parts.derailleur, scale, linkage.travel, width];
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
      return;
    }
    // The other ones have their own shapes, in rear-models.ts
    this.addBody(m, parts);
    this.links = LINKS.map(({ width, metal, shift }, i) => {
      const link = new Part();
      if (i === 0) {
        addOuterLink(link, m, mechanism.length);
        return link;
      }
      const end = { x: mechanism.length, y: shift };
      const outline = capsule({ x: 0, y: shift }, end, width, width * 0.94);
      // Two thin bars, one on each side of an opening
      const opening = capsule(
        { x: 11, y: shift },
        { x: mechanism.length - 11, y: shift },
        3.4,
        3.4,
      );
      outline.holes.push(new THREE.Path(opening.getPoints(12).reverse()));
      link.solid(plate(outline, -2, 2, 1), m[metal]);
      for (const x of [0, mechanism.length]) {
        const barrel = (half: number) =>
          rod(v3(x, shift - half), v3(x, shift + half), 5.2);
        link.solid(barrel(width * 0.95), m[metal]);
      }
      // Spring of the parallelogram, seen between the links
      const turns = 9;
      const span = mechanism.length - 12;
      const coil = curveThrough(
        Array.from({ length: turns * 10 + 1 }, (_, k) => {
          const a = (k * Math.PI) / 5;
          const x = 6 + (span * k) / (turns * 10);
          return v3(x, 3.4 * Math.cos(a) - 12, 7 + 3.4 * Math.sin(a));
        }),
      );
      link.solid(
        sweep(coil, { section: ellipse(0.75), segments: 220, radial: 8 }),
        m.steel,
      );
      for (const x of [2, mechanism.length - 2]) {
        link.solid(rod(v3(x, -12, 1), v3(x, -12, 12), 1.6), m.steel);
      }
      // Lever setting the spring, screwed behind the link
      const lever = capsule({ x: 1, y: shift }, { x: 16, y: 1 }, 4.4, 3);
      link.solid(plate(lever, -6.6, -4.8, 0.5), m.polished);
      for (const [x, y, r] of [
        [1, shift, 2.8],
        [16, 1, 2],
      ]) {
        link.solid(rod(v3(x, y, -6), v3(x, y, -1), r * 0.8), m.steel);
        addSocketHead(
          link,
          v3(x, y, -6.6),
          v3(0, 0, -1),
          [r, 1.3],
          [m.steel, m.black],
        );
      }
      return link;
    });
    this.addKnuckle(m, parts);
    this.pulleys = this.addCage(m, parts);
    this.add(this.knuckle, this.cage, ...this.links);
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
    const port = PORT.clone().addScaledVector(PORT_AXIS, HELD);
    const held = end.clone().addScaledVector(out, HELD);
    const { points } = cutHousing(
      { point: port.toArray(), direction: PORT_AXIS.toArray() },
      { point: held.toArray(), direction: out.clone().negate().toArray() },
      limits,
    );
    // Straight in the ferrules
    const curve = curveThrough([PORT, ...points.map((p) => v3(...p)), end]);
    this.solid(
      sweep(curve, { section: ellipse(radius), segments: 96, radial: 12 }),
      m.rubber,
    );
    const sleeve = (
      p: THREE.Vector3,
      axis: THREE.Vector3,
      [a, b]: [number, number],
      r: number,
    ) =>
      rod(
        p.clone().addScaledVector(axis, a),
        p.clone().addScaledVector(axis, b),
        r,
      );
    this.solid(sleeve(end, out, [-3, HELD - 2], radius + 0.8), m.black);
    this.solid(sleeve(PORT, PORT_AXIS, [-3, HELD - 2], 3.1), m.black);
    // Boss of the frame around it
    this.solid(sleeve(PORT, PORT_AXIS, [-5, 2], 4.2), m.paint);
  }

  /** Housing, then the bare cable */
  private addCable(
    m: Materials,
    { from, back, to }: NonNullable<RearLook["cable"]>,
  ): void {
    const { scale } = this.mechanism;
    const start = this.onBody(from);
    const end = this.onBody(back);
    this.addLoop(m, end, end.clone().sub(start).normalize(), 2.3, HOUSING);
    const wire = this.solid(new THREE.CylinderGeometry(1, 1, 1, 10), m.steel);
    wire.matrixAutoUpdate = false;
    this.cable = { wire, start, to: v3(to.x * scale, to.y * scale, to.z) };
  }

  /** Electric wire, plugged in the top of the motor */
  private addWire(m: Materials): void {
    const end = this.onBody(PLUG);
    const out = PLUG_AXIS.clone().applyAxisAngle(
      v3(0, 0, 1),
      this.mechanism.tilt,
    );
    this.addLoop(m, end, out, 1.3, WIRE);
  }

  /** Pins of the links, on what they hinge */
  private addHinges(part: Part, m: Materials, middle: THREE.Vector3) {
    LINKS.forEach(({ shift, width }, i) => {
      const center = middle
        .clone()
        .addScaledVector(this.stroke, i ? LINK_GAP : -LINK_GAP)
        .addScaledVector(this.hinge, shift);
      const end = (d: number) => center.clone().addScaledVector(this.hinge, d);
      part.solid(rod(end(-width - 2.5), end(width + 2.5), 3.4), m.black);
      part.solid(rod(end(-width - 3.2), end(width + 3.2), 1.9), m.steel);
    });
  }

  /** What is screwed on the frame and carries the fixed pivots */
  private addBody(m: Materials, parts: RoadParts): void {
    const { control } = parts;
    const { scale, tilt } = this.mechanism;
    this.solid(hangerGeometry(), m.brushed);
    // Its parts turn around the bolt
    const body = new Part();
    body.position.set(HANGER.x, HANGER.y, 0);
    body.rotation.z = tilt;
    this.add(body);
    const origin = { x: 0, y: 0 };

    const { bodyCable, panel } = SHAPES.shimano;
    const axle = { x: -31, y: -15 };
    body.solid(plate(capsule(origin, axle, 9.5, 13), 77.5, 87, 2), m.anodized);
    body
      .solid(disc(13.5, 86, 97, { chamfer: 2 }), m.anodized)
      .position.copy(at(axle));
    addBolt(body, m, origin, 88, 7.5);
    addBolt(body, m, axle, 98, 8.5);
    if (control === "cable") {
      body.solid(
        forged(scaled(bodyCable, scale), 74, 93, { bevel: 4 }),
        m.anodized,
      );
    } else {
      body.add(
        keep(`motor ${scale}`, () => {
          const motor = new Part();
          motor.solid(motorGeometry().scale(scale, scale, 1), m.crank);
          // Inner side: screws of the cover, and the housing of the gears
          for (const [x, y] of [
            [-64, -26],
            [-46, -47],
            [-30, -14],
          ]) {
            const p = v3(x * scale, y * scale, 71.1);
            addSocketHead(
              motor,
              p,
              v3(0, 0, -1),
              [2.3, 1.1],
              [m.steel, m.black],
            );
          }
          motor.solid(
            disc(8.5, 69.4, 72, { chamfer: 0.8 }).translate(
              -47 * scale,
              -28 * scale,
              0,
            ),
            m.crank,
          );
          return motor;
        }),
      );
      body.solid(
        forged(scaled(panel, scale), 88, 91.2, { bevel: 0.8, radius: 2 }),
        m.molded,
      );
      // Screws of the stops, one above the other
      for (const [x, y] of [
        [-41, -51.5],
        [-31, -53.5],
      ]) {
        const p = { x: x * scale, y: y * scale };
        body.solid(rod(at(p, 84), at(p, 95), 1.7), m.steel);
        addBolt(body, m, p, 97, 2.7, m.black);
      }
    }
    this.addHinges(this, m, this.fixed);
    if (control === "wire") this.addWire(m);
    if (control === "cable") this.addCable(m, SHIMANO_CABLE);
  }

  /** Between the moving pivots and the cage, with its spring; z = 0: pulleys */
  private addKnuckle(m: Materials, parts: RoadParts): void {
    const { chain } = parts;
    const { knuckle: offset, scale, tilt } = this.mechanism;
    const pivots = v3(-offset[0], -offset[1], -offset[2]);
    this.addHinges(this.knuckle, m, pivots);
    const body = new Part();
    body.rotation.z = tilt;
    this.knuckle.add(body);
    const z0 = chain.width / 2 + 4.5;
    const top = Math.max(z0 + 20, pivots.z + LINK_GAP + 5);
    body.add(
      keep(`knuckle ${[scale, z0, top]}`, () => {
        const knuckle = new Part();
        const size = knuckleSize("shimano", scale);
        knuckle.solid(knuckleGeometry(z0, top).scale(size, size, 1), m.crank);
        return knuckle;
      }),
    );
  }

  /** Plates and pulleys, along x from the axle of the cage */
  private addCage(m: Materials, parts: RoadParts): [THREE.Mesh, THREE.Mesh] {
    const { cageLength, pulleyTeeth, chain } = parts;
    const { offset } = this.mechanism;
    const start = { x: offset, y: 0 };
    const end = { x: offset + cageLength, y: 0 };
    const gap = chain.width / 2 + 1.2;
    const { cage, holes, reach } = SHAPES.shimano;
    // The traced cage takes the length of this one
    const fit = (outline: Outline): Outline =>
      outline.map(([x, y]) => [
        x < 0 ? x : x < reach ? (x * end.x) / reach : x - reach + end.x,
        y,
      ]);
    this.cage.solid(
      forged(fit(cage), gap, gap + 4, {
        bevel: 1.4,
        radius: 7,
        holes: (holes as Outline[]).map(fit),
      }),
      m.molded,
    );
    const inner = capsule(start, end, 10, 10);
    const window = capsule(
      { x: start.x + cageLength * 0.32, y: 0 },
      { x: start.x + cageLength * 0.7, y: 0 },
      5,
      5,
    );
    inner.holes.push(new THREE.Path(window.getPoints(12).reverse()));
    this.cage.solid(plate(inner, -gap - 1.8, -gap, 0.4), m.black);
    return [start, end].map((p, i) => {
      const pulley = this.cage.solid(pulleyGeometry(pulleyTeeth[i]), m.black);
      pulley.position.set(p.x, p.y, 0);
      this.cage
        .solid(disc(5.5, -2.6, 2.6, { chamfer: 0.5 }), m.brushed)
        .position.copy(pulley.position);
      this.cage
        .solid(disc(2.4, -gap - 2.6, gap + 0.5), m.steel)
        .position.copy(pulley.position);
      if (i) addBolt(this.cage, m, p, gap + 4.2, 4.2);
      return pulley;
    }) as [THREE.Mesh, THREE.Mesh];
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

/** Spokes of a pulley; the big ones are lighter */
function pulleyGeometry(teeth: number): THREE.BufferGeometry {
  const shape = teethShape(teeth);
  shape.holes.push(circlePath(0, 0, 5));
  const root = pitchRadius(teeth) - 6.5;
  const count = 5;
  const half = Math.PI / count;
  for (let k = 0; k < count && root > 10; k++) {
    const a = 2 * half * k;
    const hole = new THREE.Path();
    hole.absarc(0, 0, root, a - half * 0.72, a + half * 0.72, false);
    hole.absarc(0, 0, 8, a + half * 0.5, a - half * 0.5, true);
    hole.closePath();
    shape.holes.push(hole);
  }
  return plate(shape, -1, 1, 0.3, 8);
}

/** Angle from the middle of the cage, and height above the teeth */
type Arc = [number, number][];
const OUTER: Arc = [
  [-0.17, 1],
  [0, 0],
  [0.3, 0],
  [0.62, 0],
  [0.74, 1],
  [0.76, 6],
  [0.7, 9],
  [0.4, 15],
  [0.15, 24],
  [-0.05, 27],
  [-0.14, 25],
  [-0.2, 14],
];
const INNER: Arc = [
  [-0.2, -10],
  [0, -12],
  [0.3, -9],
  [0.62, -2],
  [0.74, 1],
  [0.76, 6],
  [0.62, 10],
  [0.3, 20],
  [0, 27],
  [-0.14, 25],
  [-0.22, 8],
];

/** Openings which make it lighter */
const WINDOWS: Arc[] = [
  [
    [0.44, 5.8],
    [0.6, 5],
    [0.6, 7],
    [0.44, 9],
  ],
  [
    [0.24, 7],
    [0.38, 6.2],
    [0.38, 10],
    [0.24, 13],
  ],
];

/** Front derailleur, relative to the bottom bracket */
export class FrontDerailleurView extends Part {
  private readonly cage = new Part();
  private readonly links: THREE.Mesh[] = [];
  private readonly low: Point = { x: 0, y: 0 };
  private readonly high: Point = { x: 0, y: 0 };
  private readonly linkZ: number;
  private readonly model?: ModelFront;
  /** Bare cable, from the bottom bracket */
  private readonly wire?: THREE.Mesh;
  private readonly start = v3(0, 0, 12);

  constructor(m: Materials, parts: RoadParts, g: BikeGeometry) {
    super();
    const { style, control, chainrings } = parts;
    const ring = chainrings[chainrings.length - 1];
    const radius = pitchRadius(ring.teeth) + 6;
    const center = chainrings.reduce((s, c) => s + c.z, 0) / chainrings.length;
    this.linkZ = center - 9;
    if (control === "wireless" || parts.derailleur === "classic") {
      const { width } = parts.chain;
      this.model = new ModelFront(
        m,
        parts.derailleur,
        radius,
        width,
        this.linkZ,
      );
      this.add(this.model);
      this.addClamp(
        m,
        g,
        radius + 40,
        at(this.model.mount, this.linkZ - 11),
        parts.derailleur === "classic" ? m.polished : m.black,
      );
      if (this.model.cableEnd()) {
        this.start.set(g.seatAxis.x * 45, g.seatAxis.y * 45, 12);
        this.wire = this.solid(
          new THREE.CylinderGeometry(1, 1, 1, 10),
          m.steel,
        );
        this.wire.matrixAutoUpdate = false;
      }
      return;
    }
    const middle = Math.acos(-FRONT_CAGE_X / radius);
    const onRing = (a: number, height: number): Point => ({
      x: (radius + height) * Math.cos(middle + a),
      y: (radius + height) * Math.sin(middle + a),
    });
    const outline = (arc: Arc): Outline => {
      const points: Outline = [];
      arc.forEach(([a, h], i) => {
        const [b, k] = arc[(i + 1) % arc.length];
        const steps = Math.max(1, Math.round(Math.abs(b - a) / 0.07));
        for (let s = 0; s < steps; s++) {
          const p = onRing(
            a + ((b - a) * s) / steps,
            h + ((k - h) * s) / steps,
          );
          points.push([p.x, p.y]);
        }
      });
      return points;
    };
    const side = FRONT_CAGE + parts.chain.width / 2;
    const metal = style === "shimano" ? m.polished : m.brushed;
    /** Stamped outer face: a lower channel, a fold, then a rounded flank */
    const pressed = (a: number, h: number) => {
      const above = h - (14.5 - 13.5 * a);
      return (
        side +
        2.2 +
        2.8 * smoothstep(above, -3.2, 3) -
        0.022 * Math.max(above, 0) ** 2 -
        // Folded towards the bike in front
        4 * smoothstep(-a, 0.02, 0.22) -
        0.09 * Math.max(6 - h, 0)
      );
    };
    if (style === "shimano") {
      this.cage.add(
        keep(`cage ${[radius, middle, side]}`, () => {
          const edge = polygonField(outline(OUTER), 1);
          const holes = WINDOWS.map((w) => polygonField(outline(w), 0.6));
          const points = outline(OUTER);
          const xs = points.map(([x]) => x);
          const ys = points.map(([, y]) => y);
          const plate = new Part();
          plate.solid(
            sculpt(
              (x, y, z) => {
                const a = Math.atan2(y, x) - middle;
                const h = Math.hypot(x, y) - radius;
                let d = edge(x, y);
                for (const hole of holes) d = Math.min(d, -hole(x, y));
                const off = Math.abs(z - pressed(a, h) + 1.1) * 0.8;
                return corner(0.7 - d, off - 1.1 + 0.7) - 0.7;
              },
              [
                Math.min(...xs) - 2,
                Math.min(...ys) - 2,
                side - 8,
                Math.max(...xs) + 2,
                Math.max(...ys) + 2,
                side + 7,
              ],
              0.6,
            ),
            m.chrome,
          );
          return plate;
        }),
      );
    } else {
      this.cage.solid(
        forged(outline(OUTER), side, side + 1.8, { bevel: 0.6, radius: 3 }),
        metal,
      );
    }
    this.cage.solid(
      forged(outline(INNER), -side - 1.6, -side, { bevel: 0.5, radius: 3 }),
      metal,
    );
    if (style === "shimano") {
      this.cage.add(
        decal(
          "BIKE3D",
          (x, y) => {
            const p = onRing(
              0.12 - x / radius,
              19 - 5 * (0.12 - x / radius) + y,
            );
            const a = Math.atan2(p.y, p.x) - middle;
            return at(p, pressed(a, Math.hypot(p.x, p.y) - radius) + 0.3);
          },
          { height: 5, color: "#17181a", font: "italic 800 $px sans-serif" },
        ),
      );
    }
    // Bridges at both ends of the plates: above and below the chain
    for (const [a, h] of [
      [-0.1, 22],
      [0.71, 4],
    ]) {
      const p = onRing(a, h);
      this.cage.solid(rod(at(p, -side - 1), at(p, side + 1), 2.6), metal);
    }
    const top = onRing(0.02, 25);
    this.cage.solid(
      forged(
        [
          [top.x - 15, top.y - 5],
          [top.x - 15, top.y + 4],
          [top.x + 13, top.y + 4],
          [top.x + 13, top.y - 5],
        ],
        -side - 9,
        side + 1,
        { bevel: 1.5, radius: 3 },
      ),
      m.anodized,
    );

    // Body, screwed on the clamp of the seat tube
    this.low = { x: top.x, y: top.y + 1 };
    this.high = { x: top.x - 2, y: top.y + 21 };
    const tint = m.anodized;
    const box = (
      x0: number,
      x1: number,
      y0: number,
      y1: number,
      z0: number,
      z1: number,
      metal = tint,
    ) =>
      this.solid(
        forged(
          [
            [top.x + x0, top.y + y0],
            [top.x + x0 + 3, top.y + y1],
            [top.x + x1 - 5, top.y + y1],
            [top.x + x1, top.y + y0 + 4],
          ],
          z0,
          z1,
          { bevel: 3, radius: 6 },
        ),
        metal,
      );
    const z = this.linkZ;
    if (control === "cable") {
      box(-15, 13, 14, 28, z - 11, z + 9);
      // Arm pulled by the cable, which comes from below
      const arm = { x: top.x - 9, y: top.y + 44 };
      this.solid(
        plate(
          capsule({ x: top.x - 3, y: top.y + 22 }, arm, 6.5, 4.5),
          z + 1,
          z + 6,
          1,
        ),
        tint,
      );
      addBolt(this, m, arm, z + 6.5, 3.4);
      const down = v3(g.seatAxis.x * 45, g.seatAxis.y * 45, 12);
      this.solid(rod(at(arm, z), down, 0.7), m.steel);
    } else {
      // Motor, in a housing with a sloping top
      const at0 = (x: number, y: number): [number, number] => [
        top.x + x,
        top.y + y,
      ];
      const housing = carve(
        2,
        melt(
          3,
          slab(
            polygonField(
              [
                at0(-17, 19),
                at0(-19, 34),
                at0(-13, 46),
                at0(8, 48),
                at0(15, 41),
                at0(15, 19),
              ],
              2,
            ),
            z - 13,
            z + 11,
            2,
          ),
          slab(
            polygonField(
              [at0(-14, 11), at0(-14, 22), at0(11, 22), at0(11, 11)],
              2,
            ),
            z - 7,
            z + 7,
            1.5,
          ),
        ),
        // Seat of the bolt, and parting line of the cover
        barrel(
          [top.x + 3, top.y + 27, z + 9.6],
          [top.x + 3, top.y + 27, z + 20],
          7,
          0.6,
        ),
        block([top.x - 2, top.y + 37, z], [30, 0.3, 30], 0.1),
      );
      const { x, y } = top;
      this.solid(
        sculpt(housing, [x - 23, y + 7, z - 17, x + 20, y + 53, z + 15], 1),
        m.molded,
      );
    }
    // Holds the derailleur on its clamp
    const face = z + (control === "cable" ? 9 : 11);
    const fixing = { x: top.x + 3, y: top.y + (control === "cable" ? 21 : 27) };
    addBolt(this, m, fixing, face + 0.3, 5);
    this.addClamp(
      m,
      g,
      radius + 40,
      at({ x: top.x + 2, y: top.y + 24 }, z - 6),
    );
    this.links = [0, 1].map(() =>
      this.solid(new THREE.CylinderGeometry(1, 1, 1, 20), tint),
    );
    this.add(this.cage);
  }

  /** Clamp of the seat tube, with the arm which holds the body */
  private addClamp(
    m: Materials,
    g: BikeGeometry,
    height: number,
    body: THREE.Vector3,
    metal = m.black,
  ): void {
    const { x, y } = g.seatAxis;
    // z: along the tube, x: towards the drive side
    const frame = new THREE.Matrix4()
      .makeBasis(v3(0, 0, 1), v3(-y, x, 0), v3(x, y, 0))
      .setPosition(x * height, y * height, 0);
    const held = body.clone().applyMatrix4(frame.clone().invert());
    const part = keep(
      `clamp ${held.toArray().map((c) => c.toFixed(2))}`,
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
        const solid = carve(
          0.6,
          melt(
            2.5,
            barrel([0, 0, -6], [0, 0, 6], 20.2, 1.4),
            barrel(on(ear(23.5, -5)), on(ear(23.5, 5)), 5, 0.8),
            pill(on(out.clone().multiplyScalar(19)), held.toArray(), 5),
            // Plate behind the body
            block(held.toArray(), [2.4, 5.5, 8.5], 1.2),
          ),
          barrel([0, 0, -20], [0, 0, 20], 16.6, 0.2),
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
    if (this.model) {
      this.model.move(z);
      const end = this.model.cableEnd();
      if (end) this.wire?.matrix.copy(rodMatrix(this.start, end, 0.7));
      return;
    }
    this.cage.position.z = z;
    this.links.forEach((link, i) => {
      const x = i ? 7 : -8;
      link.matrixAutoUpdate = false;
      link.matrix.copy(
        rodMatrix(
          at({ x: this.high.x + x, y: this.high.y }, this.linkZ),
          at({ x: this.low.x + x, y: this.low.y }, z - 8),
          5.5,
          2.6,
        ),
      );
    });
  }
}
