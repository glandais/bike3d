import * as THREE from "three";

import { pitchRadius } from "../../sim/chain.ts";

import type { RoadParts } from "../../sim/road/parts.ts";
import { align, findGates, type Sprocket } from "../../sim/road/stack.ts";
import type { Materials } from "../materials.ts";
import {
  Part,
  at,
  circlePath,
  curveThrough,
  disc,
  ellipse,
  keyed,
  plate,
  rod,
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
