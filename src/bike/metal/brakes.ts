import * as THREE from "three";
import {
  RIM_RADIUS,
  along,
  type BikeGeometry,
  type Point,
} from "../../geometry.ts";
import type { Materials } from "../materials.ts";
import type { Tube } from "../road/blend.ts";
import { barrel, box, carve, melt, sculpt } from "../sculpt.ts";
import { addSocketHead, at, v3 } from "../shapes.ts";
import {
  addMesh,
  curve,
  line,
  mergeMeshes,
  sweep,
} from "../tubes.ts";
import type { HalfBar } from "./bars.ts";
import {
  type BrakeRim,
  createCaliper,
  createPads,
  housingEnd,
  padPlace,
} from "./calipers.ts";
import type { CrownFork } from "./forks.ts";

/* Side pull brakes of the steel bikes, with their levers and their housings */

/** From the axle to the bolts at the rear: middle of the reach of the brakes */
const REAR_BOLT = 352.5;
/** Room for the tire below the bolts */
const TIRE_ROOM = 13.5;

interface BrakePlace {
  /** On the frame, in the middle plane */
  bolt: THREE.Vector3;
  /** Away from the frame, and up from the pads to the bolt */
  out: THREE.Vector3;
  up: THREE.Vector3;
  /** Where the housing ends, and its direction from the brake */
  cable: THREE.Vector3;
  entry: THREE.Vector3;
}

/** To the right of who looks at the brake: the cable is on the other side */
const across = ({ up, out }: Pick<BrakePlace, "up" | "out">) =>
  up.clone().cross(out);

const placed = (place: Pick<BrakePlace, "bolt" | "up" | "out">) =>
  new THREE.Matrix4()
    .makeBasis(across(place), place.up, place.out)
    .setPosition(place.bolt);

function brakePlace(
  bolt: Point,
  out: Point,
  up: Point,
  rim: BrakeRim,
): BrakePlace {
  const place = { bolt: at(bolt), out: at(out), up: at(up) };
  const matrix = placed(place);
  const { end, dir } = housingEnd(rim);
  return {
    ...place,
    cable: end.applyMatrix4(matrix),
    entry: dir.transformDirection(matrix),
  };
}

/** Pads of a brake around a wheel, whose axle may slide in the track ends */
function padsOf(
  m: Materials,
  g: BikeGeometry,
  rim: BrakeRim,
  place: BrakePlace,
  axle: Point,
): THREE.Group {
  const center = at(axle).sub(place.bolt);
  const pads = createPads(
    m,
    rim,
    padPlace(rim, g.wheelRadius - RIM_RADIUS, [
      center.dot(place.up),
      center.dot(place.out),
    ]),
  );
  pads.applyMatrix4(placed(place));
  return pads;
}

/** On the crown of the fork; ahead: its front face */
function frontBrake(
  g: BikeGeometry,
  below: number,
  ahead: number,
  rim: BrakeRim,
): BrakePlace {
  const bolt = along(along(g.c, g.steerAxis, below), g.steerNormal, ahead);
  const up = { x: -g.steerAxis.x, y: -g.steerAxis.y };
  return brakePlace(bolt, g.steerNormal, up, rim);
}

/** From the axis of the seat stays to the back of the brake */
const SEAT = 12;

/** On a bridge between the seat stays, for an axle in its track ends */
function rearBrake(
  g: BikeGeometry,
  [right, left]: Tube[],
  axle: Point,
  rim: BrakeRim,
): BrakePlace & { ends: [THREE.Vector3, THREE.Vector3] } {
  // Above the tire
  const radius = Math.max(REAR_BOLT, g.wheelRadius + TIRE_ROOM);
  let [a, b] = [0, 1];
  for (let i = 0; i < 20; i++) {
    const t = (a + b) / 2;
    const { x, y } = right.point(t, 0).axis;
    if (Math.hypot(x - axle.x, y - axle.y) < radius) a = t;
    else b = t;
  }
  const ends: [THREE.Vector3, THREE.Vector3] = [
    right.point(a, 0).axis,
    left.point(a, 0).axis,
  ];
  const dir = right.point(1, 0).axis.sub(right.point(0, 0).axis).setZ(0);
  dir.normalize();
  const out = { x: -dir.y, y: dir.x };
  const place = brakePlace(along(ends[0], out, SEAT), out, dir, rim);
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
        middle.clone().addScaledVector(out, SEAT - 0.4),
      ),
      8,
      { sides: 32 },
    ),
    paint,
  );
}

/** Both brakes, in the crown of a fork and on a bridge of the seat stays */
export function addRimBrakes(
  group: THREE.Group,
  m: Materials,
  g: BikeGeometry,
  { crown }: CrownFork,
  seatStays: Tube[],
  /** Rear one, or the middle of the track ends */
  axle: Point,
  rim: BrakeRim,
  /** The rear pads are apart when the wheel slides, see rearPads */
  sliding = false,
): { front: BrakePlace; rear: BrakePlace } {
  const front = frontBrake(g, crown.below, crown.fore + 13, rim);
  const { ends, ...rear } = rearBrake(g, seatStays, axle, rim);
  addBridge(group, m, ends, rear.out);
  // The front one is on a spacer, ahead of the blades
  const spacer = 12;
  const caliper = createCaliper(m, rim, spacer + 2);
  addMesh(
    caliper,
    sweep(line(v3(0, 0, -spacer - 2), v3(0, 0, 0.5)), 6.4, { sides: 28 }),
    m.black,
  );
  caliper.applyMatrix4(placed(front));
  const other = createCaliper(m, rim);
  other.applyMatrix4(placed(rear));
  group.add(caliper, other);
  group.add(padsOf(m, g, rim, front, g.f));
  if (!sliding) group.add(padsOf(m, g, rim, rear, axle));
  return { front, rear };
}

/** Pads of the rear brake, for the place of the axle in the track ends */
export function rearPads(
  m: Materials,
  g: BikeGeometry,
  seatStays: Tube[],
  middle: Point,
  rim: BrakeRim,
  axle: Point,
): THREE.Group {
  return padsOf(m, g, rim, rearBrake(g, seatStays, middle, rim), axle);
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
