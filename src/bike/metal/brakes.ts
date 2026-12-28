import * as THREE from "three";
import { along, type BikeGeometry, type Point } from "../../geometry.ts";
import type { Materials } from "../materials.ts";
import type { Tube } from "../road/blend.ts";
import {
  type Solid,
  barrel,
  box,
  carve,
  melt,
  sculpt,
  slab,
} from "../sculpt.ts";
import { addSocketHead, at, v3 } from "../shapes.ts";
import {
  addMesh,
  aligned,
  curve,
  lathe,
  line,
  mergeMeshes,
  sweep,
} from "../tubes.ts";
import type { HalfBar } from "./bars.ts";
import type { CrownFork } from "./forks.ts";

/* Side pull brakes of the steel bikes, with their levers and their housings */

/** Middle of the brake track of the rims */
const TRACK = 305.5;

/** Flat arm through points, with a radius for each one */
function arm(
  points: [x: number, y: number, r: number][],
  z0: number,
  z1: number,
): Solid {
  return slab(
    (x, y) => {
      let best = -Infinity;
      for (let i = 1; i < points.length; i++) {
        const [ax, ay, ar] = points[i - 1];
        const [bx, by, br] = points[i];
        const [ex, ey] = [bx - ax, by - ay];
        const t = Math.min(
          1,
          Math.max(
            0,
            ((x - ax) * ex + (y - ay) * ey) / Math.max(ex * ex + ey * ey, 1e-9),
          ),
        );
        const d = Math.hypot(x - ax - t * ex, y - ay - t * ey);
        best = Math.max(best, ar + t * (br - ar) - d);
      }
      return best;
    },
    z0,
    z1,
    1.6,
  );
}

/**
 * Dual pivot caliper. In its axes, x goes sideways, y up from the bolt in the
 * frame, and z away from it; the pads are a reach below.
 */
function caliper(m: Materials, reach: number): THREE.Group {
  const group = new THREE.Group();
  // Long arm from the middle, then the short one from its own pivot
  const long = melt(
    3,
    arm(
      [
        [0, 1, 9.5],
        [-20, 4, 7.5],
        [-31, -8, 6.5],
        [-30, -24, 5.6],
        [-23, -reach, 6],
      ],
      4,
      12,
    ),
    arm(
      [
        [0, 1, 9],
        [20, 9, 6],
        [36, 18, 5],
      ],
      4,
      12,
    ),
  );
  const short = melt(
    3,
    arm(
      [
        [25, 3, 8],
        [32, -10, 6.5],
        [30, -24, 5.6],
        [23, -reach, 6],
      ],
      11,
      19,
    ),
    arm(
      [
        [25, 3, 8],
        [10, -3, 6],
        [0, 0, 7.5],
      ],
      12.5,
      19,
    ),
    arm(
      [
        [25, 3, 8],
        [38, 6, 5],
      ],
      11,
      19,
    ),
  );
  const bounds = (z0: number, z1: number) =>
    [-46, -reach - 9, z0, 48, 27, z1] as [
      number,
      number,
      number,
      number,
      number,
      number,
    ];
  addMesh(group, sculpt(long, bounds(1, 15), 1.1), m.crank);
  addMesh(group, sculpt(short, bounds(8, 22), 1.1), m.crank);
  for (const side of [1, -1]) {
    const pad = melt(
      1,
      box([side * 17.4, -reach, 8], [2.6, 4.6, 24], 1.6),
      barrel([side * 18, -reach, 10], [side * 24, -reach, 10], 4.6, 0.8),
    );
    const cut = carve(
      0.5,
      pad,
      box([side * 14, -reach - 2, 14], [1.4, 12, 1], 0.2),
      box([side * 14, -reach - 2, 2], [1.4, 12, 1], 0.2),
    );
    addMesh(
      group,
      sculpt(
        cut,
        [side * 20 - 9, -reach - 8, -19, side * 20 + 9, -reach + 8, 35],
        0.9,
      ),
      m.tape,
    );
    addSocketHead(
      group,
      v3(side * 28.6, -reach, 10),
      v3(side),
      [4, 2.6],
      [m.polished, m.black],
    );
  }
  for (const [x, y, z] of [
    [0, 0, 19.6],
    [25, 3, 19.6],
  ]) {
    addSocketHead(
      group,
      v3(x, y, z),
      v3(0, 0, 1),
      [4.8, 2],
      [m.polished, m.black],
    );
  }
  // Cable: adjuster above, anchor below, and the bare cable between them
  addMesh(
    group,
    aligned(
      lathe([
        [0, 0],
        [3.4, 0],
        [3.4, 5],
        [4.6, 5.4],
        [4.6, 13],
        [3.2, 13.6],
        [3.2, 19],
        [0, 19],
      ]),
      v3(37, 18, 8),
      v3(0, 1),
    ),
    m.anodized,
  );
  addMesh(group, sweep(line(v3(37, 20, 8), v3(38, -6, 10)), 0.8), m.steel);
  addSocketHead(
    group,
    v3(38, 6, 19.4),
    v3(0, 0, 1),
    [4, 2.4],
    [m.polished, m.black],
  );
  // Bolt in the frame
  addMesh(
    group,
    sweep(line(v3(0, 0, -14), v3(0, 0, 5)), 3, { sides: 16 }),
    m.polished,
  );
  return mergeMeshes(group);
}

interface BrakePlace {
  /** On the frame, in the middle plane */
  bolt: THREE.Vector3;
  /** Away from the frame, and up from the pads to the bolt */
  out: THREE.Vector3;
  up: THREE.Vector3;
  /** Towards the cable */
  side: THREE.Vector3;
  /** Where the housing ends */
  cable: THREE.Vector3;
  reach: number;
}

function brakePlace(
  bolt: Point,
  out: Point,
  up: Point,
  axle: Point,
  turned: boolean,
): BrakePlace {
  const reach = Math.max(
    30,
    Math.hypot(bolt.x - axle.x, bolt.y - axle.y) - TRACK,
  );
  const [o, u] = [v3(out.x, out.y), v3(up.x, up.y)];
  const side = u.clone().cross(o);
  if (turned) side.negate();
  const cable = at(bolt)
    .addScaledVector(side, 37)
    .addScaledVector(u, 36)
    .addScaledVector(o, 8);
  return { bolt: at(bolt), out: o, up: u, side, cable, reach };
}

/** On the crown of the fork; ahead: its front face */
function frontBrake(
  g: BikeGeometry,
  below: number,
  ahead: number,
  turned: boolean,
): BrakePlace {
  const bolt = along(along(g.c, g.steerAxis, below), g.steerNormal, ahead);
  const up = { x: -g.steerAxis.x, y: -g.steerAxis.y };
  return brakePlace(bolt, g.steerNormal, up, g.f, turned);
}

/** On a bridge between the seat stays, for an axle in its track ends */
function rearBrake(
  [right, left]: Tube[],
  axle: Point,
  turned: boolean,
): BrakePlace & { ends: [THREE.Vector3, THREE.Vector3] } {
  // Above the tire
  let [a, b] = [0, 1];
  for (let i = 0; i < 20; i++) {
    const t = (a + b) / 2;
    const { x, y } = right.point(t, 0).axis;
    if (Math.hypot(x - axle.x, y - axle.y) < TRACK + 47) a = t;
    else b = t;
  }
  const ends: [THREE.Vector3, THREE.Vector3] = [
    right.point(a, 0).axis,
    left.point(a, 0).axis,
  ];
  const dir = right.point(1, 0).axis.sub(right.point(0, 0).axis).setZ(0);
  dir.normalize();
  const out = { x: -dir.y, y: dir.x };
  const place = brakePlace(along(ends[0], out, 9), out, dir, axle, turned);
  return { ...place, ends };
}

/** Bridge between the seat stays, with the hole for the brake */
function addBridge(
  group: THREE.Group,
  { paint }: Materials,
  [right, left]: [THREE.Vector3, THREE.Vector3],
  out: THREE.Vector3,
): void {
  const middle = right.clone().lerp(left, 0.5);
  addMesh(group, sweep(line(right, left), 5.4, { sides: 24 }), paint);
  addMesh(
    group,
    sweep(
      line(
        middle.clone().addScaledVector(out, -8),
        middle.clone().addScaledVector(out, 8),
      ),
      8,
      { sides: 32 },
    ),
    paint,
  );
}

/** Triangles seen from outside once their group is a mirror image */
function turnOver(group: THREE.Group): void {
  for (const mesh of group.children) {
    if (!(mesh instanceof THREE.Mesh)) continue;
    const { attributes } = mesh.geometry as THREE.BufferGeometry;
    for (const { array, itemSize } of Object.values(attributes)) {
      const before = array.slice();
      for (let i = 0; i < array.length; i += 3 * itemSize) {
        for (let k = 0; k < itemSize; k++) {
          array[i + itemSize + k] = before[i + 2 * itemSize + k];
          array[i + 2 * itemSize + k] = before[i + itemSize + k];
        }
      }
    }
  }
}

function addBrake(
  group: THREE.Group,
  m: Materials,
  { bolt, out, up, side, reach }: BrakePlace,
  /** Length of the spacer between the frame and the brake */
  spacer = 0,
): void {
  const brake = caliper(m, reach);
  if (spacer) {
    const ends = line(v3(0, 0, -spacer - 2), v3(0, 0, 4.5));
    addMesh(brake, sweep(ends, 6.4, { sides: 28 }), m.polished);
  }
  if (up.clone().cross(out).dot(side) < 0) turnOver(brake);
  brake.applyMatrix4(
    new THREE.Matrix4().makeBasis(side, up, out).setPosition(bolt),
  );
  group.add(brake);
}

/** Both brakes, in the crown of a fork and on a bridge of the seat stays */
export function addRimBrakes(
  group: THREE.Group,
  m: Materials,
  g: BikeGeometry,
  { crown }: CrownFork,
  seatStays: Tube[],
  /** Middle of the track ends */
  axle: Point,
  /** With the cables on the other side */
  turned = false,
): { front: BrakePlace; rear: BrakePlace } {
  const front = frontBrake(g, crown.below, crown.fore + 13, turned);
  const { ends, ...rear } = rearBrake(seatStays, axle, turned);
  addBridge(group, m, ends, rear.out);
  addBrake(group, m, front, 12);
  addBrake(group, m, rear);
  return { front, rear };
}

/** Housing of a cable, through points */
export function addHousing(
  group: THREE.Group,
  { tape, black }: Materials,
  points: THREE.Vector3[],
): void {
  const path = curve(points, 30 * points.length);
  addMesh(group, sweep(path, 2.4, { sides: 12 }), tape);
  for (const [end, next] of [
    [path[0], path[2]],
    [path.at(-1)!, path.at(-3)!],
  ]) {
    const dir = next.clone().sub(end).normalize();
    addMesh(
      group,
      sweep(line(end.clone(), end.clone().addScaledVector(dir, 11)), 3.1, {
        sides: 14,
      }),
      black,
    );
  }
}

/** Clip around a tube which holds a housing, whose middle is that far */
export function addClip(
  group: THREE.Group,
  { black }: Materials,
  tube: Tube,
  d: number,
  angle: number,
  gap = 2.6,
): void {
  const t = d / tube.length;
  const { axis, out } = tube.point(t, angle);
  const dir = tube.point(1, 0).axis.sub(tube.point(0, 0).axis).normalize();
  const r = out.length() + 1.3;
  addMesh(
    group,
    sweep(
      line(
        axis.clone().addScaledVector(dir, -3),
        axis.clone().addScaledVector(dir, 3),
      ),
      r,
      { sides: 40 },
    ),
    black,
  );
  const hold = axis
    .clone()
    .add(out)
    .addScaledVector(out, gap / out.length());
  addMesh(
    group,
    sweep(
      line(
        hold.clone().addScaledVector(dir, -3),
        hold.clone().addScaledVector(dir, 3),
      ),
      3.6,
      { sides: 20 },
    ),
    black,
  );
}

export interface LeverShape {
  /** Distance of its clamp from the stem, along the bar */
  z: number;
  /** End of the blade from the clamp: sideways */
  reach: number;
  /** Angle of the lever below the horizontal, in degrees */
  drop: number;
  blade: keyof Materials;
}

/** Where a lever is on a bar, and its directions */
function leverFrame(half: HalfBar, bar: THREE.Vector3, shape: LeverShape) {
  const i = Math.max(
    1,
    half.findIndex(([, , z]) => z >= shape.z),
  );
  const [a, b] = [v3(...half[i - 1]), v3(...half[i])];
  const p = a.clone().lerp(b, (shape.z - a.z) / (b.z - a.z));
  const lean = THREE.MathUtils.degToRad(shape.drop);
  const dir = b.sub(a).normalize();
  // Square to the bar
  const ahead = v3(Math.cos(lean), -Math.sin(lean));
  ahead.addScaledVector(dir, -ahead.dot(dir)).normalize();
  return { p, dir, ahead, bar };
}

/** End of the housing at the lever; side 1: right */
export function leverCable(
  half: HalfBar,
  bar: THREE.Vector3,
  shape: LeverShape,
  side: number,
): THREE.Vector3 {
  const { p, ahead } = leverFrame(half, bar, shape);
  p.addScaledVector(ahead, 28).add(v3(0, 0, -20));
  return bar.clone().add(v3(p.x, p.y, side * p.z));
}

/** Two levers for two fingers, with their clamps */
export function addLevers(
  group: THREE.Group,
  m: Materials,
  bar: THREE.Vector3,
  half: HalfBar,
  shape: LeverShape,
): void {
  const { p, ahead, dir } = leverFrame(half, bar, shape);
  // x: ahead, z: outwards along the bar
  const across = dir.clone().cross(ahead).normalize();
  const place = new THREE.Matrix4()
    .makeBasis(ahead.clone(), across, dir)
    .setPosition(p);
  const { reach } = shape;
  const body = carve(
    0.6,
    melt(
      4,
      barrel([0, 0, -6.5], [0, 0, 6.5], 14.6, 1.4),
      box([17, 0, -2], [11, 6, 5], 2),
      box([28, 0, 0], [6.5, 6.5, 13], 2.4),
      barrel([28, 0, -19], [28, 0, -8], 4.4, 0.8),
    ),
    barrel([0, 0, -30], [0, 0, 30], 11.3, 0.1),
    // Gap for the blade
    box([34, 0, 6], [6, 3.2, 14], 0.4),
  );
  const lever = new THREE.Group();
  addMesh(lever, sculpt(body, [-17, -17, -22, 38, 17, 16], 1), m.crank);
  const blade = curve(
    [
      v3(30, 0, 2),
      v3(38, 0, 14),
      v3(44, 0, 32),
      v3(46, 0, 55),
      v3(45, 0, 0.8 * reach),
      v3(51, 0, reach),
    ],
    60,
  );
  addMesh(
    lever,
    sweep(
      blade,
      (t) => {
        const wide = THREE.MathUtils.smoothstep(t, 0.05, 0.45);
        const end = Math.min(1, (1 - t) / 0.04);
        const round = Math.sqrt(Math.max(0.02, 1 - (1 - end) ** 2));
        return [(2.6 + 0.4 * wide) * round, (3 + 3.4 * wide) * round];
      },
      { ref: v3(1), sides: 24, roundness: 0.8 },
    ),
    m[shape.blade],
  );
  addSocketHead(
    lever,
    v3(28, 6.4, 4),
    v3(0, 1),
    [3.6, 1],
    [m.polished, m.black],
  );
  addSocketHead(
    lever,
    v3(10, 6.6, -2),
    v3(0, 1),
    [3, 2],
    [m.polished, m.black],
  );
  mergeMeshes(lever);
  for (const side of [1, -1]) {
    const copy = new THREE.Group();
    for (const child of lever.children) {
      const { geometry, material } = child as THREE.Mesh;
      const moved = geometry.clone().applyMatrix4(place);
      if (side < 0) mirror(moved);
      addMesh(copy, moved, material as THREE.Material);
    }
    copy.position.copy(bar);
    group.add(copy);
  }
  for (const { geometry } of lever.children as THREE.Mesh[]) geometry.dispose();
}

/** The same shape on the other side of the bike */
function mirror(geometry: THREE.BufferGeometry): void {
  geometry.scale(1, 1, -1);
  const { index } = geometry;
  const attributes = index
    ? [index]
    : Object.values(
        geometry.attributes as Record<string, THREE.BufferAttribute>,
      );
  for (const attribute of attributes) {
    const n = attribute.itemSize;
    const { array } = attribute;
    for (let i = 0; i < array.length; i += 3 * n) {
      for (let k = 0; k < n; k++) {
        const keep = array[i + n + k];
        array[i + n + k] = array[i + 2 * n + k];
        array[i + 2 * n + k] = keep;
      }
    }
  }
}
