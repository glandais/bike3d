import * as THREE from "three";
import type { BikeGeometry, Point } from "../../geometry.ts";
import { pitchRadius } from "../../sim/chain.ts";
import {
  FRONT_CAGE,
  FRONT_CAGE_X,
  type RearDerailleur,
} from "../../sim/road/drive.ts";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import {
  ALONG,
  HANGER,
  STROKE,
  createMechanism,
} from "../../sim/road/mechanism.ts";
import type { RoadParts } from "../../sim/road/parts.ts";
import { align, findGates, type Sprocket } from "../../sim/road/stack.ts";
import type { Materials } from "../materials.ts";
import {
  Part,
  at,
  capsule,
  circlePath,
  curveThrough,
  disc,
  ellipse,
  keyed,
  plate,
  rod,
  rodMatrix,
  sweep,
  turned,
  v3,
} from "../shapes.ts";
import { teethShape } from "../teeth.ts";

function sprocket(teeth: number, hole: number): THREE.Shape {
  const shape = teethShape(teeth);
  shape.holes.push(circlePath(0, 0, hole));
  return shape;
}

/** Index of the seat at an angle of a sprocket */
const seatAt = ({ teeth, offset }: Sprocket, angle: number): number => {
  const seat = Math.round(((angle - offset) * teeth) / (2 * Math.PI));
  return ((seat % teeth) + teeth) % teeth;
};

/**
 * Plate of a sprocket. Its teeth are lower where the chain climbs from the
 * smaller one, and where it falls to it.
 */
function shiftingSprocket(
  stack: Sprocket[],
  i: number,
  hole: number,
): THREE.Shape {
  const own = stack[i];
  const lowered = new Set<number>();
  if (i > 0) {
    for (const { behind } of findGates(stack[i - 1], own)) {
      lowered.add((seatAt(own, behind) + own.teeth - 1) % own.teeth);
    }
    for (const { ahead } of findGates(own, stack[i - 1])) {
      lowered.add(seatAt(own, ahead));
    }
  }
  const shape = teethShape(own.teeth, lowered);
  shape.holes.push(circlePath(0, 0, hole));
  return shape;
}

/** Chainrings, spider, spindle and crank arms, turning around the origin */
export function createRoadCrankset(
  m: Materials,
  parts: RoadParts,
  crankLength: number,
): Part {
  const part = new Part();
  const stack = align(parts.chainrings);
  const outer = stack[stack.length - 1];
  const z = outer.z;
  // Radius of the bolts: inside the smallest chainring
  const bolts = Math.min(
    parts.arms === 5 ? 65 : 55,
    pitchRadius(stack[0].teeth) - 11,
  );
  stack.forEach((ring, i) => {
    const hole =
      i === 0 ? bolts - 5 : Math.min(bolts + 18, pitchRadius(ring.teeth) - 14);
    const mesh = part.solid(
      plate(
        shiftingSprocket(stack, i, hole),
        ring.z - 0.95,
        ring.z + 0.95,
        0.3,
        48,
      ),
      i === 0 ? m.black : m.steel,
    );
    mesh.rotation.z = ring.offset;
    if (i === 0) return;
    // Solid part of the big chainring, on the outside
    const web = pitchRadius(ring.teeth) - 9;
    part.solid(
      turned(
        [
          [bolts - 6, z + 0.6],
          [web, z + 0.6],
          [web - 3, z + 2.6],
          [bolts + 8, z + 3.4],
          [bolts - 6, z + 3.4],
        ],
        { segments: 120 },
      ),
      m.black,
    );
    // Pins lifting the chain from the small chainring
    for (const { behind } of findGates(stack[i - 1], ring)) {
      const pin = part.solid(disc(2.2, z - 2.4, z, { segments: 16 }), m.alloy);
      const r = pitchRadius(ring.teeth) - 8;
      pin.position.set(r * Math.cos(behind), r * Math.sin(behind), 0);
    }
  });

  if (parts.arms) addSpider(part, m, parts.arms, bolts, z);
  else {
    // The chainrings are screwed directly on the axle
    const inside = bolts + 2;
    part.solid(
      turned(
        [
          [15, z + 1],
          [inside, z + 1],
          [inside, z + 3.4],
          [30, z + 9],
          [15, z + 9],
        ],
        { segments: 96 },
      ),
      m.black,
    );
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      const bolt = part.solid(
        disc(2.6, z + 8, z + 10.4, { segments: 6 }),
        m.steel,
      );
      bolt.position.set(24 * Math.cos(a), 24 * Math.sin(a), 0);
    }
  }

  // Spindle and bearing cups
  part.solid(disc(14, -58, 58), m.alloy);
  part.solid(disc(21, 40, 43), m.black);
  part.solid(disc(21, -46, -40), m.black);

  for (const side of [1, -1]) {
    const arm = new Part();
    arm.rotation.z = side > 0 ? 0 : Math.PI;
    arm.solid(
      sweep(
        curveThrough([
          v3(-19, 0, side * 59),
          v3(30, 0, side * 60),
          v3(100, 0, side * 65),
          v3(crankLength + 13, 0, side * 67),
        ]),
        {
          side: v3(0, 0, 1),
          section: ellipse(
            (t) => 8 * roundedEnd(t, 0.05),
            (t) =>
              keyed([0, 20], [0.12, 20], [0.4, 14.5], [1, 13.5])(t) *
              roundedEnd(t, 0.09),
            3.2,
          ),
          segments: 72,
        },
      ),
      m.carbon,
    );
    arm.solid(side > 0 ? disc(11, 66, 69.5) : disc(11, -69.5, -66), m.black);
    part.add(arm);
  }
  return part;
}

/** Clipless pedal, its axle is on the z axis */
export function createRoadPedal(m: Materials, side: 1 | -1): Part {
  const pedal = new Part();
  const z = (v: number) => side * v;
  pedal.solid(rod(v3(0, 0, z(60)), v3(0, 0, z(96)), 6), m.steel);
  pedal.solid(rod(v3(0, 0, z(78)), v3(0, 0, z(134)), 9), m.carbon);

  // Road clipless pedal seen from above: x: forward, y: lateral
  const outline = new THREE.Shape();
  outline.moveTo(-34, -20);
  outline.bezierCurveTo(-20, -32, 10, -33, 24, -27);
  outline.bezierCurveTo(50, -18, 50, 18, 24, 27);
  outline.bezierCurveTo(10, 33, -20, 32, -34, 20);
  outline.closePath();
  const hole = new THREE.Path();
  hole.moveTo(20, -13);
  hole.bezierCurveTo(37, -9, 37, 9, 20, 13);
  hole.closePath();
  outline.holes.push(hole);
  const body = plate(outline, -5, 6, 2.5);
  body.rotateX(-Math.PI / 2);
  body.translate(0, 0, z(110));
  pedal.solid(body, m.carbon);
  const contact = new THREE.BoxGeometry(22, 1.2, 50);
  contact.translate(2, 6.2, z(110));
  pedal.solid(contact, m.steel);
  return pedal;
}

/** 1 in the middle, elliptic falloff to 0 at both ends */
function roundedEnd(t: number, length: number): number {
  const d = Math.min(t, 1 - t) / length;
  return d >= 1 ? 1 : Math.sqrt(Math.max(1 - (1 - d) ** 2, 0.0004));
}

function addSpider(
  part: Part,
  m: Materials,
  arms: number,
  bolts: number,
  z: number,
): void {
  for (let i = 0; i < arms; i++) {
    // Four arms are not at right angles
    const a =
      arms === 4
        ? Math.floor(i / 2) * Math.PI + (i % 2 ? 0.62 : -0.62)
        : (2 * Math.PI * (i + 0.5)) / arms;
    const point = (r: number, dz: number) =>
      v3(r * Math.cos(a), r * Math.sin(a), z + 5 + dz);
    part.solid(
      sweep(
        curveThrough([
          point(8, 7),
          point(bolts * 0.58, 4),
          point(bolts + 3, 0),
        ]),
        {
          side: v3(0, 0, 1),
          section: ellipse(
            keyed([0, 7], [1, 3.2]),
            keyed([0, 17], [0.6, 10], [1, 8]),
            3,
          ),
          segments: 20,
        },
      ),
      m.carbon,
    );
    const bolt = part.solid(
      disc(4.6, z + 7, z + 9.4, { segments: 20 }),
      m.alloy,
    );
    bolt.position.copy(point(bolts, 0)).setZ(0);
  }
}

export function createCassette(m: Materials, parts: RoadParts): Part {
  const part = new Part();
  const stack = align(parts.cassette);
  const half = parts.cogThickness / 2;
  stack.forEach((cog, i) => {
    const radius = pitchRadius(cog.teeth);
    // The big cogs are on a carrier, which leaves them open
    const hole = Math.max(12, Math.min(radius - 9, i < 3 ? 12 : 60));
    const mesh = part.solid(
      plate(shiftingSprocket(stack, i, hole), cog.z - half, cog.z + half, 0.15),
      m.alloy,
    );
    mesh.rotation.z = cog.offset;
  });
  // Arms of the carrier, behind the holes
  const big = stack[stack.length - 1];
  const first = stack.findIndex((cog) => pitchRadius(cog.teeth) - 9 > 24);
  if (first > 0) {
    const [z0, z1] = [big.z - half, stack[first].z + half];
    const reach = pitchRadius(stack[first].teeth) - 6;
    const slope = pitchRadius(big.teeth) - 7;
    for (let i = 0; i < 6; i++) {
      const arm = new THREE.Shape();
      arm.moveTo(14, z0);
      arm.lineTo(slope, z0);
      arm.lineTo(reach, z1);
      arm.lineTo(14, z1);
      arm.closePath();
      const mesh = part.solid(plate(arm, -1.6, 1.6, 0.3), m.black);
      // The shape is drawn along the radius and the axle
      mesh.rotation.set(Math.PI / 2, 0, (i * Math.PI) / 3, "ZXY");
    }
  }
  part.solid(disc(17, big.z - 2, stack[2].z), m.black);
  part.solid(disc(14, stack[0].z, stack[0].z + 3), m.black);
  return part;
}

/** Unit cylinder set between two points at each frame */
function setRod(
  mesh: THREE.Mesh,
  a: THREE.Vector3,
  b: THREE.Vector3,
  width: number,
  height: number,
): void {
  mesh.matrixAutoUpdate = false;
  mesh.matrix.copy(rodMatrix(a, b, width, height));
}

const cylinder = () => new THREE.CylinderGeometry(1, 1, 1, 24);

/** Perpendicular to the plane where the links of the derailleur swing */
const HINGE = v3(...ALONG)
  .cross(v3(...STROKE))
  .normalize();
/** Half distance between the two links, along the stroke */
const LINK_GAP = 7.5;

/** Rear derailleur, relative to the rear axle. It is moved at each frame. */
export class RearDerailleurView extends Part {
  private readonly links: THREE.Mesh[];
  private readonly knuckle = new Part();
  private readonly cage = new Part();
  private readonly pulleys: [THREE.Mesh, THREE.Mesh];
  private readonly upper: THREE.Vector3;

  constructor(m: Materials, parts: RoadParts) {
    super();
    const mechanism = createMechanism(parts);
    const { length: linkLength } = mechanism;
    this.upper = v3(...mechanism.upper);
    this.addFixedKnuckle(m, parts);

    // Two parallel plates, one outside and one inside
    const link = capsule({ x: 0, y: 0 }, { x: linkLength, y: 0 }, 9, 8);
    this.links = [1, -1].map((side) =>
      this.solid(
        plate(link, side > 0 ? -1.8 : -1.4, side > 0 ? 1.8 : 1.4, 0.6),
        side > 0 ? m.carbon : m.black,
      ),
    );

    // Knuckle carrying the cage: from the moving pivots to the guide pulley
    const [kx, ky, kz] = mechanism.knuckle;
    const width = parts.chain.width;
    this.addHinges(this.knuckle, m, v3());
    const inner = kz + width / 2 + 4;
    this.knuckle.solid(
      sweep(
        curveThrough([
          v3(-2, 5, 2),
          v3(kx * 0.45, ky * 0.45, (inner + 9) * 0.35),
          v3(kx, ky, inner + 9),
        ]),
        {
          side: v3(0, 0, 1),
          section: ellipse(
            keyed([0, 8], [1, 9]),
            keyed([0, 9], [0.5, 13], [1, 14]),
            3,
          ),
          segments: 32,
        },
      ),
      m.carbon,
    );
    // Housing of the spring of the cage
    const housing = this.knuckle.solid(
      disc(15, inner, inner + 21, { chamfer: 3 }),
      m.carbon,
    );
    housing.position.set(kx, ky, 0);
    const cap = this.knuckle.solid(disc(9, inner + 21, inner + 22), m.steel);
    cap.position.copy(housing.position);

    // Cage, along x from the guide pulley; its middle is at z = 0
    const { cageLength: length, pulleyTeeth } = parts;
    const start = { x: 0, y: 0 };
    const end = { x: length, y: 0 };
    const gap = width / 2 + 1;
    const cagePlate = (ra: number, rb: number) => {
      const shape = capsule(start, end, ra, rb);
      const slot = capsule(
        { x: length * 0.36, y: 0 },
        { x: length * 0.68, y: 0 },
        5.5,
        4.5,
      );
      shape.holes.push(new THREE.Path(slot.getPoints(12).reverse()));
      return shape;
    };
    this.cage.solid(plate(cagePlate(11, 9), -gap - 2, -gap), m.black);
    this.cage.solid(plate(cagePlate(14, 10), gap, gap + 2.5, 0.5), m.carbon);
    this.pulleys = [start, end].map((c, i) => {
      const shape = sprocket(pulleyTeeth[i], 4);
      const teeth = pulleyTeeth[i];
      for (let k = 0; k < 5; k++) {
        const a = (2 * Math.PI * k) / 5;
        const r = (pitchRadius(teeth) + 2) / 2;
        shape.holes.push(circlePath(r * Math.cos(a), r * Math.sin(a), 3.2));
      }
      const pulley = this.cage.solid(plate(shape, -1, 1), m.black);
      pulley.position.set(c.x, c.y, 0);
      const axle = this.cage.solid(disc(4, -gap - 3, gap + 3.4), m.steel);
      axle.position.copy(pulley.position);
      return pulley;
    }) as [THREE.Mesh, THREE.Mesh];
    this.add(this.knuckle, this.cage);
  }

  /** Pins of both links, on one of the knuckles */
  private addHinges(part: Part, m: Materials, center: THREE.Vector3): void {
    for (const side of [1, -1]) {
      const middle = center
        .clone()
        .addScaledVector(v3(...STROKE), -side * LINK_GAP);
      part.solid(
        rod(
          middle.clone().addScaledVector(HINGE, -11),
          middle.clone().addScaledVector(HINGE, 11),
          2.6,
        ),
        m.steel,
      );
    }
  }

  /** Hanger, knuckle with the fixed pivots, and what moves the derailleur */
  private addFixedKnuckle(m: Materials, parts: RoadParts): void {
    const { x, y, z } = this.upper;
    this.solid(
      plate(capsule({ x: 0, y: 0 }, HANGER, 10, 9), 72, 77, 1),
      m.black,
    );
    this.solid(disc(12.5, 77.5, 93, { chamfer: 2.5 }), m.carbon).position.copy(
      at(HANGER),
    );
    this.solid(disc(5, 93, 95), m.steel).position.copy(at(HANGER));
    this.solid(
      sweep(curveThrough([at(HANGER, 85), v3(x, y, z)]), {
        side: v3(0, 0, 1),
        section: ellipse(keyed([0, 7.5], [1, 9]), keyed([0, 12], [1, 11]), 3),
        segments: 12,
      }),
      m.carbon,
    );
    this.addHinges(this, m, this.upper);

    if (parts.control === "wireless") {
      // Battery, behind the fixed knuckle
      const battery = new RoundedBoxGeometry(17, 30, 23, 3, 3);
      const mesh = this.solid(battery, m.black);
      mesh.position.set(HANGER.x - 20, HANGER.y - 2, 85);
      mesh.rotation.z = -0.25;
      return;
    }
    // From the end of the chain stay
    const wire = parts.control === "wire";
    this.solid(
      sweep(
        curveThrough(
          wire
            ? [
                v3(34, -9, 78),
                v3(16, -22, 84),
                v3(4, -34, 88),
                v3(x + 6, y + 2, z + 2),
              ]
            : [
                v3(36, -8, 78),
                v3(8, -10, 92),
                v3(-26, -8, 95),
                v3(-41, -26, 92),
                v3(-33, -45, 88),
                v3(x - 4, y - 4, z + 2),
              ],
        ),
        { section: ellipse(wire ? 1.3 : 2.2), radial: 12 },
      ),
      m.rubber,
    );
  }

  move(rear: RearDerailleur, angles: [number, number]): void {
    const pivot = v3(...rear.pivot);
    this.knuckle.position.copy(pivot);
    const along = pivot.clone().sub(this.upper).normalize();
    const across = along.clone().cross(HINGE);
    this.links.forEach((link, i) => {
      link.matrixAutoUpdate = false;
      link.matrix
        .makeBasis(along, HINGE, across)
        .setPosition(
          this.upper
            .clone()
            .addScaledVector(v3(...STROKE), i ? LINK_GAP : -LINK_GAP),
        );
    });
    this.cage.position.set(rear.guide.x, rear.guide.y, rear.z);
    this.cage.rotation.z = rear.cageAngle;
    this.pulleys.forEach((pulley, i) => {
      pulley.rotation.z = angles[i] - rear.cageAngle;
    });
  }
}

/** Front derailleur, relative to the bottom bracket */
export class FrontDerailleurView extends Part {
  private readonly cage = new Part();
  private readonly links: THREE.Mesh[];
  private readonly anchor: Point;
  private readonly top: Point;

  constructor(m: Materials, parts: RoadParts, g: BikeGeometry) {
    super();
    const ring = parts.chainrings[parts.chainrings.length - 1];
    const radius = pitchRadius(ring.teeth) + 6;
    const middle = Math.acos(-FRONT_CAGE_X / radius);
    const onRing = (r: number, a: number): Point => ({
      x: r * Math.cos(a),
      y: r * Math.sin(a),
    });
    // Two plates around the chain, following the big chainring
    const cagePlate = (low: number, high: number) => {
      const shape = new THREE.Shape();
      shape.absarc(0, 0, radius + high, middle - 0.24, middle + 0.4, false);
      shape.absarc(0, 0, radius + low, middle + 0.46, middle - 0.18, true);
      shape.closePath();
      return shape;
    };
    const side = FRONT_CAGE + parts.chain.width / 2;
    this.cage.solid(plate(cagePlate(0, 17), side, side + 1.6, 0.4), m.steel);
    this.cage.solid(
      plate(cagePlate(-12, 17), -side - 1.6, -side, 0.4),
      m.steel,
    );
    for (const a of [middle - 0.2, middle + 0.4]) {
      const p = onRing(radius + 15, a);
      this.cage.solid(rod(at(p, -side), at(p, side), 2), m.steel);
    }
    this.top = onRing(radius + 15, middle);
    this.cage.solid(
      rod(at(this.top, -side - 6), at(this.top, side), 4.5),
      m.black,
    );

    // Mount on the seat tube
    const height = radius + 34;
    this.anchor = { x: g.seatAxis.x * height, y: g.seatAxis.y * height };
    const clamp = this.solid(disc(20.5, -7, 7, { chamfer: 2 }), m.black);
    clamp.position.copy(at(this.anchor));
    clamp.quaternion.setFromUnitVectors(
      v3(0, 0, 1),
      v3(g.seatAxis.x, g.seatAxis.y),
    );
    this.solid(rod(at(this.anchor, 14), at(this.anchor, 30), 9), m.carbon);
    this.links = [0, 1].map(() => this.solid(cylinder(), m.carbon));
    this.add(this.cage);
  }

  /** z: lateral position of the cage */
  move(z: number): void {
    this.cage.position.z = z;
    [-5, 5].forEach((shift, i) =>
      setRod(
        this.links[i],
        at({ x: this.anchor.x + shift, y: this.anchor.y }, 26),
        at({ x: this.top.x + shift, y: this.top.y }, z - 8),
        3,
        4,
      ),
    );
  }
}
