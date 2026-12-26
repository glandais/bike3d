import {
  CASSETTE,
  GUIDE_PULLEY,
  PULLEY_TEETH,
  ROAD_CHAIN_LINE,
  cogZ,
  tensionPulley,
} from "../../sim/derailleur.ts";
import * as THREE from "three";
import type { Point } from "../../geometry.ts";
import { pitchRadius } from "../../sim/chain.ts";
import type { Materials } from "../materials.ts";
import {
  Part,
  capsule,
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

const HANGER: Point = { x: -8, y: -29 };

function sprocket(teeth: number, hole: number): THREE.Shape {
  const shape = teethShape(teeth);
  shape.holes.push(circlePath(0, 0, hole));
  return shape;
}

/** Chainring, spider, spindle and crank arms, turning around the origin */
export function createRoadCrankset(
  m: Materials,
  teeth: number,
  crankLength: number,
): Part {
  const part = new Part();
  const z = ROAD_CHAIN_LINE;
  // Radius of the bolts: smaller on small chainrings
  const bolts = Math.min(78, pitchRadius(teeth) - 13);
  part.solid(
    plate(sprocket(teeth, bolts - 4), z - 1.1, z + 1.1, 0.3, 48),
    m.steel,
  );
  part.solid(
    turned(
      [
        [bolts - 6, z - 1.8],
        [bolts + 7, z - 1.8],
        [bolts + 7, z + 1.8],
        [bolts - 6, z + 1.8],
      ],
      { segments: 120 },
    ),
    m.black,
  );

  // Spider
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2;
    const at = (r: number, dz: number) =>
      v3(r * Math.cos(a), r * Math.sin(a), z + 5 + dz);
    part.solid(
      sweep(curveThrough([at(8, 8), at(bolts * 0.58, 4), at(bolts + 2, 0)]), {
        side: v3(0, 0, 1),
        section: ellipse(
          keyed([0, 7], [1, 3.2]),
          keyed([0, 17], [0.6, 9], [1, 8]),
          3,
        ),
        segments: 20,
      }),
      m.carbon,
    );
    const bolt = part.solid(
      disc(4.6, z + 6, z + 9.6, { segments: 20 }),
      m.alloy,
    );
    bolt.position.copy(at(bolts, 0)).setZ(0);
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

export function createCassette(m: Materials): Part {
  const part = new Part();
  CASSETTE.forEach((teeth, i) =>
    part.solid(
      plate(sprocket(teeth, i < 3 ? 12 : 17), cogZ(i) - 0.85, cogZ(i) + 0.85),
      m.alloy,
    ),
  );
  part.solid(disc(17, cogZ(CASSETTE.length - 1) - 2, cogZ(2)), m.black);
  part.solid(disc(15.5, cogZ(0) + 1, cogZ(0) + 4), m.black);
  return part;
}

export interface Derailleur {
  part: Part;
  /** Guide and tension */
  pulleys: [THREE.Mesh, THREE.Mesh];
}

/** Relative to the rear axle, moved in front of a cog */
export function createDerailleur(
  m: Materials,
  gear: number,
  cageAngle: number,
): Derailleur {
  const part = new Part();
  const chainZ = cogZ(gear);
  const tension = tensionPulley(cageAngle);
  // Hanger
  part.solid(plate(capsule({ x: 0, y: 0 }, HANGER, 11, 9), 71, 77, 1), m.black);
  // B-knuckle
  const b = part.solid(disc(12, 70, 88, { chamfer: 2.5 }), m.carbon);
  b.position.set(HANGER.x, HANGER.y, 0);
  const bolt = part.solid(disc(5, 88, 90), m.steel);
  bolt.position.copy(b.position);
  // P-knuckle
  const p = part.solid(
    disc(14, chainZ + 8, chainZ + 32, { chamfer: 3 }),
    m.carbon,
  );
  p.position.set(GUIDE_PULLEY.x, GUIDE_PULLEY.y, 0);
  // Parallelogram: outer and inner links
  for (const [dx, z0, z1, h] of [
    [-3, 84, chainZ + 27, 10],
    [9, 73, chainZ + 14, 7],
  ]) {
    part.solid(
      sweep(
        curveThrough([
          v3(HANGER.x + dx, HANGER.y, z0),
          v3(
            (HANGER.x + GUIDE_PULLEY.x) / 2 + dx,
            (HANGER.y + GUIDE_PULLEY.y) / 2,
            (z0 + z1) / 2 + 3,
          ),
          v3(GUIDE_PULLEY.x + dx / 2, GUIDE_PULLEY.y, z1),
        ]),
        { side: v3(0, 0, 1), section: ellipse(3.5, h, 3.5), segments: 20 },
      ),
      m.carbon,
    );
  }
  // Pulleys and cage
  const createPulley = (c: Point) => {
    const pulley = part.solid(
      plate(sprocket(PULLEY_TEETH, 4), chainZ - 1.1, chainZ + 1.1),
      m.black,
    );
    pulley.position.set(c.x, c.y, 0);
    part
      .solid(disc(4, chainZ - 8, chainZ + 8), m.steel)
      .position.copy(pulley.position);
    return pulley;
  };
  const pulleys: Derailleur["pulleys"] = [
    createPulley(GUIDE_PULLEY),
    createPulley(tension),
  ];
  const inner = capsule(GUIDE_PULLEY, tension, 11, 10);
  const outer = capsule(GUIDE_PULLEY, tension, 14, 11);
  const at = (k: number): Point => ({
    x: GUIDE_PULLEY.x + (tension.x - GUIDE_PULLEY.x) * k,
    y: GUIDE_PULLEY.y + (tension.y - GUIDE_PULLEY.y) * k,
  });
  for (const shape of [inner, outer]) {
    const slot = capsule(at(0.4), at(0.7), 5, 4);
    shape.holes.push(new THREE.Path(slot.getPoints(12).reverse()));
  }
  part.solid(plate(inner, chainZ - 7.5, chainZ - 5.5), m.black);
  part.solid(plate(outer, chainZ + 5.5, chainZ + 8, 0.6), m.carbon);
  return { part, pulleys };
}
