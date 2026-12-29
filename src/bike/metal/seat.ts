import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { along, type BikeGeometry, type Point } from "../../geometry.ts";
import type { Materials } from "../materials.ts";
import {
  type Solid,
  barrel,
  box,
  carve,
  melt,
  pill,
  polygonField,
  sculpt,
  slab,
} from "../sculpt.ts";
import { addSocketHead, at, splined, v3 } from "../shapes.ts";
import {
  addMesh,
  aligned,
  curve,
  lathe,
  line,
  loft,
  mergeMeshes,
  sweep,
} from "../tubes.ts";
import { Printer } from "./printer.ts";

type Pair = [number, number];

export interface PostShape {
  radius: number;
  /** From the axis of the seat tube backwards to the clamp */
  setback: number;
  /** Side view of the head below the rails, from the middle of the clamp */
  head: Pair[];
  /**
   * Tube bent backwards to the clamp, instead of a forged head: x, y, radius.
   * It starts on the axis of the seat tube, for its first two points.
   */
  neck?: [x: number, y: number, radius: number][];
  /** The round post goes up to there, from the rails */
  top: number;
  /** Bolts through the clamp: their place, from their nut to their head */
  bolts: { x: number; from: number; to: number; hidden?: true }[];
  /** Hinge across the head */
  hinge?: Pair;
  material: keyof Materials;
  bolt: keyof Materials;
}

/** Middle of the rails, on the clamp; rails: their height along the seat tube */
export function clampPosition(
  rails: number,
  g: BikeGeometry,
  { setback }: Pick<PostShape, "setback">,
): Point {
  const { x, y } = along(g.bb, g.seatAxis, rails);
  return { x: x - setback, y };
}

const RAIL = 3.5;
/** Half distance between the rails on the clamp */
const RAILS = 22;

/** Tube along a smooth line: x, y, radius */
function bentTube(points: [number, number, number][]): Solid[] {
  const path = new THREE.CatmullRomCurve3(points.map((p) => v3(...p)));
  const dots = path.getSpacedPoints(48);
  return dots
    .slice(1)
    .map(({ x, y, z }, i) =>
      pill([dots[i].x, dots[i].y, 0], [x, y, 0], dots[i].z, z),
    );
}

export function createPost(
  m: Materials,
  height: number,
  g: BikeGeometry,
  shape: PostShape,
): THREE.Group {
  const { radius, setback, hinge } = shape;
  const material = m[shape.material];
  const group = new THREE.Group();
  const clamp = at(clampPosition(height, g, shape));
  const lean = g.seatAxis.x / g.seatAxis.y;
  /** On the axis of the seat tube, at a height from the rails */
  const onAxis = (y: number): [number, number, number] => [
    setback + y * lean,
    y,
    0,
  ];
  const start = at(along(g.j, g.seatAxis, -40));
  const below = clamp.clone().add(v3(...onAxis(-45)));
  addMesh(group, sweep(line(start, below), radius, { sides: 48 }), material);

  const xs = shape.head.map(([x]) => x);
  const [x0, x1] = [
    Math.min(...xs, -20),
    Math.max(...xs, setback + radius + 8),
  ];
  const cradles = [1, -1].map((side) =>
    barrel([x0 + 4, -1.2, side * RAILS], [20, -1.2, side * RAILS], 5.4, 1.2),
  );
  const rails = [1, -1].map((side) =>
    barrel([-90, 0, side * RAILS], [90, 0, side * RAILS], RAIL, 0.1),
  );
  // Its first two points are on the axis of the seat tube, whatever its angle
  const neck =
    shape.neck &&
    bentTube(
      shape.neck.map(([x, y, r], i) => [i < 2 ? onAxis(y)[0] : x, y, r]),
    );
  // The bolts which go down have their heads against a flat boss
  const down = shape.bolts.filter(({ hidden }) => !hidden);
  const head = carve(
    0.6,
    melt(
      5,
      // Flush with the tube, which goes on inside it
      melt(
        0,
        barrel(onAxis(-70), onAxis(shape.top), radius + 0.05, 1.6),
        ...(neck ?? []),
      ),
      slab(polygonField(shape.head, 2), -15, 15, 2),
      ...cradles,
      ...down.map(({ x, to }) => barrel([x, to, 0], [x, -4, 0], 5.8, 0.6)),
      box([(x0 + 24) / 2, -3.4, 0], [(20 - x0) / 2, 2.6, RAILS], 1.4),
    ),
    ...down.map(({ x, to }) => barrel([x, to - 5, 0], [x, to, 0], 5.4, 1)),
    ...rails,
    box([0, 20.6, 0], [90, 20, 60], 0.1),
  );
  // Over the nuts of all the bolts
  const nuts = shape.bolts.map(({ x, from, to }) => (from > to ? x : 0));
  const u0 = Math.min(x0 + 6, Math.min(...nuts) - 6);
  const u1 = Math.max(18, Math.max(...nuts) + 6);
  // Between the arms which hold the rails and the bolts
  const notches = [u0, u1].flatMap((x) =>
    [1, -1].map((side) => box([x, 5, side * 12.8], [8, 12, 3.4], 3.2)),
  );
  const upper = carve(
    0.6,
    melt(
      4,
      ...[1, -1].map((side) =>
        barrel([x0 + 6, 1.4, side * RAILS], [18, 1.4, side * RAILS], 5, 1.2),
      ),
      box([(x0 + 24) / 2, 5, 0], [(18 - x0) / 2, 2.4, RAILS], 1.4),
      box([(u0 + u1) / 2, 5.6, 0], [(u1 - u0) / 2, 2.6, 8.5], 1.8),
    ),
    ...notches,
    ...down.map(({ x, from }) => barrel([x, from, -7], [x, from, 7], 4.4, 0.1)),
    ...rails,
    box([0, -20.4, 0], [90, 20.8, 60], 0.1),
  );
  const top = new THREE.Group();
  addMesh(top, sculpt(head, [x0 - 6, -52, -30, x1 + 14, 6, 30], 0.9), material);
  addMesh(top, sculpt(upper, [u0 - 4, -2, -30, u1 + 4, 12, 30], 0.9), material);
  for (const { x, from, to } of shape.bolts) {
    const dir = v3(0, Math.sign(to - from));
    addMesh(
      top,
      sweep(line(v3(x, from), v3(x, to)), 2.4, { sides: 16 }),
      m[shape.bolt],
    );
    addSocketHead(top, v3(x, to), dir, [4.3, 4], [m[shape.bolt], m.black]);
    const nut = lathe(
      [
        [0, -6.6],
        [4.2, -6.6],
        [4.2, 6.6],
        [0, 6.6],
      ],
      24,
    );
    addMesh(top, aligned(nut, v3(x, from), v3(0, 0, 1)), m[shape.bolt]);
  }
  if (hinge) {
    for (const side of [1, -1]) {
      addSocketHead(
        top,
        v3(hinge[0], hinge[1], side * 15),
        v3(0, 0, side),
        [5.4, 1.6],
        [m[shape.bolt], m.black],
      );
    }
  }
  mergeMeshes(top);
  top.position.copy(clamp);
  group.add(top);
  return group;
}

export interface SaddleShape {
  /** Side view from the middle of the rails, from the rear to the nose */
  top: Pair[];
  bottom: Pair[];
  /** Half width */
  width: Pair[];
  rail: keyof Materials;
  marks?: (saddle: Printer) => void;
}

/** Saddle, whose origin is on its clamp */
export function createMetalSaddle(
  m: Materials,
  { top, bottom, width, rail, marks }: SaddleShape,
): THREE.Group {
  const group = new THREE.Group();
  const [highest, lowest, half] = [top, bottom, width].map((keys) =>
    splined(...keys),
  );
  const [x0, x1] = [top[0][0], top[top.length - 1][0]];
  const power = (v: number, n: number) => Math.sign(v) * Math.abs(v) ** n;
  // Hollow below, between its wings
  const { smoothstep, lerp } = THREE.MathUtils;
  const hollow = (x: number, z: number) => {
    const w = half(x);
    const deep = lerp(0.3, 0.62, smoothstep(w, 22, 50));
    const ends = smoothstep(x, x0 + 3, x0 + 20) * smoothstep(x1 - x, 12, 45);
    const side = 1 - Math.min(1, Math.abs(z) / w) ** 4;
    return deep * ends * side * (highest(x) - lowest(x));
  };
  const rings = Array.from({ length: 61 }, (_, i) => {
    // Closer to each other at both round ends
    const x = (x0 + x1) / 2 - ((x1 - x0) / 2) * Math.cos((Math.PI * i) / 60);
    const end = Math.min((x - x0) / 14, (x1 - x) / 20, 1);
    const round = Math.sqrt(Math.max(0, 1 - (1 - end) ** 2));
    const [y0, y1] = [lowest(x), highest(x)];
    const edge = y0 + 0.3 * (y1 - y0);
    // Closed towards the middle of its height
    const near = (y: number) => edge + (y - edge) * (0.25 + 0.75 * round);
    const w = Math.max(0.5, half(x) * round);
    return Array.from({ length: 56 }, (_, j) => {
      const a = (2 * Math.PI * j) / 56;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      const y =
        s > 0
          ? edge + (y1 - edge) * power(s, 0.62)
          : edge + (y0 - edge) * power(-s, 0.35);
      const z = -w * power(c, s > 0 ? 0.86 : 0.7);
      return v3(x, near(y) + (s < 0 ? hollow(x, z) : 0), z);
    });
  });
  const cover = loft(rings);
  addMesh(group, cover, m.saddle);
  marks?.(new Printer(group, cover));

  // The rails end in moulded sockets, at the rear and under the nose
  const rear = Math.max(x0 + 18, -100);
  const front = Math.min(x1 - 28, 108);
  const inside = (x: number, z: number) => lowest(x) + hollow(x, z);
  const [end, nose] = [inside(rear, 34) - 5, inside(front, 8) - 3];
  const slope = Math.atan2(end - 5, -56 - rear);
  const socket = (size: [number, number, number], p: THREE.Vector3, a = 0) => {
    const block = new RoundedBoxGeometry(...size, 2, 3);
    addMesh(group, block.rotateZ(a).translate(p.x, p.y, p.z), m.housing);
  };
  for (const side of [1, -1]) {
    addMesh(
      group,
      sweep(
        curve(
          [
            v3(rear, end, side * 34),
            v3(-56, 5, side * 25),
            v3(-42, 0.4, side * 22.4),
            v3(-28, 0, side * RAILS),
            v3(36, 0, side * RAILS),
            v3(48, 2.6, side * 20.6),
            v3(front - 14, lowest(front) - 4, side * 9.6),
            v3(front + 4, nose, side * 8),
          ],
          80,
        ),
        RAIL,
        { sides: 16 },
      ),
      m[rail],
    );
    socket([24, 15, 15], v3(rear + 1, end + 1.5, side * 34), -0.6 * slope);
  }
  socket([24, 11, 27], v3(front + 5, nose + 1), 0.15);
  return group;
}
