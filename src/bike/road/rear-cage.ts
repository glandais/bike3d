import type { Mechanism } from "../../sim/road/mechanism.ts";
import type { RoadParts } from "../../sim/road/parts.ts";
import { pitchRadius } from "../../sim/chain.ts";
import * as THREE from "three";
import type { Materials } from "../materials.ts";
import {
  type Field,
  Part,
  bar,
  circlePath,
  disc,
  plate,
  rod,
  v3,
} from "../shapes.ts";
import { barrel, carve, melt, polygonField, sculpt, slab } from "../sculpt.ts";
import { teethShape } from "../teeth.ts";
import type { Outline } from "./derailleur-shapes.ts";
import { addBolt, crowned, pierced, rounded, smooth } from "./forging.ts";

/** Traced from the axle of the guide pulley, x: to the tension pulley */
export interface CageShape {
  reach: number;
  cage: Outline;
  holes: Outline[];
  /** Without corners */
  curved?: boolean;
  /** Inner plate, when it is not a plain arm */
  inner?: Outline;
  innerHoles?: Outline[];
  /** Axle of the cage, when the guide pulley is away from it */
  axle?: number[];
  /** Block which joins both plates, behind the tension pulley */
  tail?: Outline;
  /** Radii around the axle of the cage and at the guide pulley, outer plate */
  lobe?: [number, number];
  /** Block between the plates, away from the chain */
  spacer?: Outline;
}

export interface CageLook {
  outer: THREE.Material;
  inner: THREE.Material;
  /** Middle of the tension pulley */
  spider: THREE.Material;
  spokes: number;
  /** The spokes are swept by that angle */
  twist: number;
  /** Radius of the cover of the tension pulley */
  cover?: number;
  /** Thickness of the outer plate */
  thickness?: number;
  /** Cells of the mesh of the plates, smaller for bright metals */
  cell?: number;
  /** The bolt of the guide pulley does not stick out */
  flush?: boolean;
  /** Pin between the plates at the end of the cage, traced */
  pin?: [number, number];
  /** Slanted windows of the pulleys, instead of thin spokes */
  windows?: number;
  /** Thickness of the teeth of the pulleys, mm */
  teeth?: number;
  /** Slope of the edges of the outer plate */
  crown?: { drop: number; width: number };
  /** Cells of the mesh of the inner plate, when it is plain */
  innerCell?: number;
}

/**
 * Lowest direction of the chain which comes to the tension pulley, from the one
 * of the cage: on both biggest sprockets. The block behind the pulley stays
 * below it.
 */
const LOWEST_CHAIN = 0.22;
/** From the middle of the chain to this block: half a plate, and some play */
const BELOW_CHAIN = 5;

/** Plates and pulleys around the axle of the cage */
export function createCage(
  m: Materials,
  shape: CageShape,
  look: CageLook,
  { offset, side }: Mechanism,
  { cageLength, chain, pulleyTeeth }: RoadParts,
): { part: Part; pulleys: [THREE.Object3D, THREE.Object3D] } {
  const part = new Part();
  part.position.set(offset, -side, 0);
  const gap = chain.width / 2 + 1.2;
  const { thickness = 4, cell = 0.8 } = look;
  const { reach, axle, tail } = shape;
  // The traced cage takes the length and the offset of this one
  const near = 15;
  const round = shape.curved ? smooth : (outline: Outline) => outline;
  const fit = (outline: Outline): Outline =>
    round(outline).map(([x, y]) => [
      x < 0 ? x : x < reach ? (x * cageLength) / reach : x - reach + cageLength,
      axle && y > near
        ? near + ((y - near) * (side - near)) / (axle[1] - near)
        : y,
    ]);
  const face = pierced(fit(shape.cage), shape.holes.map(fit), 1.5);
  const lobe = axle
    ? bar([-offset, side], [0, 0], ...(shape.lobe ?? [14, 8.5]))
    : null;
  const outside: Field = lobe
    ? (x, y) => Math.max(face(x, y), lobe(x, y))
    : face;
  const outerPlate = melt(
    1.5,
    crowned(outside, gap, gap + thickness, look.crown),
    barrel(
      [cageLength, 0, gap],
      [cageLength, 0, gap + thickness + 0.6],
      8,
      0.8,
    ),
    ...(look.cover
      ? [
          barrel(
            [cageLength, 0, gap + 1],
            [cageLength, 0, gap + thickness + 1.6],
            look.cover,
            2.4,
          ),
        ]
      : []),
  );
  const points = fit(shape.cage).concat([
    [-15, side ? -10 : 0],
    [0, side + 15],
  ]);
  const xs = points.map(([x]) => x);
  const ys = points.map(([, y]) => y);
  const [x0, x1] = [Math.min(...xs) - 3, Math.max(...xs) + 3];
  const [y0, y1] = [Math.min(...ys) - 3, Math.max(...ys) + 3];
  part.solid(
    sculpt(outerPlate, [x0, y0, gap - 2, x1, y1, gap + thickness + 4], cell),
    look.outer,
  );
  // The inner plate: an arm, then the same end as the outer one
  const arm = bar([0, 0], [cageLength, 0], 9.5, 11);
  const slot = bar([cageLength * 0.27, 0], [cageLength * 0.62, 0], 4, 4.5);
  const { inner, innerHoles = [] } = shape;
  const inside: Field = inner
    ? pierced(fit(inner), innerHoles.map(fit), 1)
    : (x, y) =>
        Math.max(
          Math.min(arm(x, y), -slot(x, y)),
          Math.min(face(x, y), x - cageLength - 4),
        );
  part.solid(
    sculpt(
      slab(inside, -gap - 2, -gap, 0.5),
      [-13, y0, -gap - 4, x1, y1, -gap + 2],
      look.innerCell ?? cell,
    ),
    look.inner,
  );
  if (tail) {
    const reached = pitchRadius(pulleyTeeth[1]) + BELOW_CHAIN;
    const [sin, cos] = [Math.sin(LOWEST_CHAIN), Math.cos(LOWEST_CHAIN)];
    const above: Field = (x, y) => reached - (x - cageLength) * sin + y * cos;
    part.solid(
      sculpt(
        carve(
          0.5,
          slab(
            polygonField(fit(tail), 1.5),
            -gap - 1.5,
            gap + thickness + 1,
            1.5,
          ),
          slab(above, -gap, gap, 0.3),
        ),
        [
          cageLength + 10,
          -40,
          -gap - 4,
          cageLength + 45,
          5,
          gap + thickness + 4,
        ],
        0.8,
      ),
      m.molded,
    );
  }
  if (shape.spacer) {
    const block = slab(
      polygonField(fit(shape.spacer), 1),
      -gap - 1,
      gap + 1,
      0.5,
    );
    const xs = shape.spacer.map(([x]) => x);
    const ys = shape.spacer.map(([, y]) => y);
    part.solid(
      sculpt(
        block,
        [
          Math.min(...xs) - 2,
          Math.min(...ys) - 2,
          -gap - 3,
          Math.max(...xs) + 2,
          Math.max(...ys) + 2,
          gap + 3,
        ],
        1,
      ),
      m.black,
    );
  }
  if (look.pin) {
    const [[x, y]] = fit([look.pin]);
    part.solid(rod(v3(x, y, -gap - 1), v3(x, y, gap + 1), 2), m.black);
  }
  const pulleys = [0, cageLength].map((x, i) => {
    const spider = i ? look.spider : m.black;
    const pulley = createPulley(
      m,
      pulleyTeeth[i],
      { ...look, spider },
      m.brushed,
    );
    pulley.position.x = x;
    part.add(pulley);
    part.solid(disc(5, -gap, gap, { chamfer: 0.4 }), m.black).position.setX(x);
    const outer = gap + thickness + (i && look.cover ? 1.9 : i ? 0.9 : 0.3);
    if (i || (lobe && !look.flush))
      addBolt(part, m, { x, y: 0 }, outer, 4, m.black);
    part
      .solid(disc(4.2, -gap - 3, -gap - 1, { chamfer: 0.4 }), m.steel)
      .position.setX(x);
    return pulley;
  });
  return { part, pulleys: pulleys as [Part, Part] };
}

/** Windows between wide spokes, which leave the hub on one side */
function slantedWindows(count: number, out: number): THREE.Path[] {
  const at = (r: number, degrees: number): [number, number] => {
    const a = (degrees * Math.PI) / 180;
    return [r * out * Math.cos(a), r * out * Math.sin(a)];
  };
  return Array.from({ length: count }, (_, k) => {
    const turn = (360 * k) / count;
    const arc = [-17, -8, 1, 10, 18].map((a) => at(1, turn + a));
    const hub = [at(0.82, turn + 33), at(0.6, turn + 46), at(0.57, turn + 40)];
    return rounded(new THREE.Path(), [...arc, ...hub], 1);
  });
}

/** Ring of teeth on a spoked middle */
function createPulley(
  m: Materials,
  teeth: number,
  { spider, spokes, twist, windows, teeth: thick = 2.2 }: CageLook,
  metal: THREE.Material,
): Part {
  const pulley = new Part();
  const rim = pitchRadius(teeth) - 7;
  const ring = teethShape(teeth);
  ring.holes.push(circlePath(0, 0, rim - 0.6));
  pulley.solid(plate(ring, -thick / 2, thick / 2, 0.3, 8), m.black);
  const middle = new THREE.Shape();
  middle.absarc(0, 0, rim, 0, 2 * Math.PI, false);
  middle.holes.push(circlePath(0, 0, 4.6));
  const half = Math.PI / spokes;
  const [out, inn] = [rim - 1.6, 9.2];
  if (windows) middle.holes.push(...slantedWindows(windows, out));
  for (let k = 0; k < (windows ? 0 : spokes); k++) {
    const a = 2 * half * k;
    const [o, i] = [half - 1.5 / out, half - 1.4 / inn];
    const hole = new THREE.Path();
    hole.absarc(0, 0, out, a - o, a + o, false);
    hole.absarc(0, 0, inn, a + i - twist, a - i - twist, true);
    hole.closePath();
    middle.holes.push(hole);
  }
  pulley.solid(plate(middle, -0.9, 0.9, 0.2, 16), spider);
  // Without spokes: the seal of its bearing
  if (!spokes) pulley.solid(disc(8.2, -1.6, 1.6, { chamfer: 0.4 }), metal);
  return pulley;
}
