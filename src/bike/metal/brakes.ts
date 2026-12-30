import * as THREE from "three";
import {
  RIM_RADIUS,
  along,
  type BikeGeometry,
  type Point,
} from "../../geometry.ts";
import type { Held } from "../housings.ts";
import type { Materials } from "../materials.ts";
import type { Tube } from "../road/blend.ts";
import { at, v3 } from "../shapes.ts";
import { addMesh, line, sweep } from "../tubes.ts";
import { type HalfBar, barPath } from "./bars.ts";
import {
  type BrakeRim,
  createCaliper,
  createPads,
  housingEnd,
  padPlace,
} from "./calipers.ts";
import type { CrownFork } from "./forks.ts";
import { CABLE_LEVER, type LeverKind } from "./levers.ts";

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
  /**
   * From the end of the bar to the middle of its clamp, along the bar: the hand
   * is there, whatever the width of the bar
   */
  end: number;
  /** Angle of the lever below the horizontal, in degrees */
  drop: number;
}

/** Where a lever is on a bar, and its directions */
export function leverFrame(
  half: HalfBar,
  bar: THREE.Vector3,
  shape: LeverShape,
) {
  const path = barPath(v3(), half, 1);
  const last = path.length - 1;
  // Its points are at the same distance from each other
  const place = last - shape.end / path[0].distanceTo(path[1]);
  const i = THREE.MathUtils.clamp(Math.ceil(place), 1, last);
  const [a, b] = [path[i - 1], path[i]];
  const p = a.clone().lerp(b, place - i + 1);
  const lean = THREE.MathUtils.degToRad(shape.drop);
  const dir = b.clone().sub(a).normalize();
  // Square to the bar
  const ahead = v3(Math.cos(lean), -Math.sin(lean));
  ahead.addScaledVector(dir, -ahead.dot(dir)).normalize();
  return { p, dir, ahead, bar };
}

/** Start of the housing or of the hose at the lever; side 1: right */
export function leverCable(
  half: HalfBar,
  bar: THREE.Vector3,
  shape: LeverShape,
  side: number,
  { outlet }: LeverKind = CABLE_LEVER,
): Held {
  const { p, ahead, dir } = leverFrame(half, bar, shape);
  p.addScaledVector(ahead, outlet.ahead);
  p.addScaledVector(dir, -outlet.inwards);
  const out = dir
    .multiplyScalar(-Math.cos(outlet.angle))
    .addScaledVector(ahead, Math.sin(outlet.angle));
  return {
    point: bar.clone().add(v3(p.x, p.y, side * p.z)),
    direction: out.setZ(side * out.z),
  };
}

/** Both levers, with their clamps */
export function addLevers(
  group: THREE.Group,
  m: Materials,
  bar: THREE.Vector3,
  half: HalfBar,
  shape: LeverShape,
  kind: LeverKind = CABLE_LEVER,
): void {
  const { p, ahead, dir } = leverFrame(half, bar, shape);
  for (const side of [1, -1]) {
    const [outwards, forward] = [dir, ahead].map((v) =>
      v.clone().setZ(side * v.z),
    );
    // On the left, x goes to the end of the bar too, but for a mirrored lever
    outwards.multiplyScalar(side);
    const lever = kind.create(m, side);
    lever.applyMatrix4(
      new THREE.Matrix4()
        .makeBasis(outwards, forward, outwards.clone().cross(forward))
        .setPosition(bar.clone().add(v3(p.x, p.y, side * p.z))),
    );
    group.add(lever);
  }
}
