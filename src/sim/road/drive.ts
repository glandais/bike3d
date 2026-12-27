import type { BikeGeometry, Point } from "../../geometry.ts";
import { PITCH, pitchRadius } from "../chain.ts";
import type { DrivetrainPose } from "../pose.ts";
import { Stack, align, onCircle, type Contact, type Segment } from "./stack.ts";
import {
  createMechanism,
  guideOf,
  moveMechanism,
  type Mechanism,
  type Vector,
} from "./mechanism.ts";
import type { RoadParts } from "./parts.ts";

const FULL_TURN = 2 * Math.PI;
/** Largest rotation of the cranks in a step, rad */
const MAX_TURN = 0.04;
/** Weight of the chain, N/m */
const CHAIN_WEIGHT = 1.8;
/** Time for the rider to reach the wanted cadence without load, s */
const LEGS = 0.15;
/** Time for the bike to reach its speed, s */
const INERTIA = 1.6;
/** Slowing down of the bike when coasting, per second */
const DRAG = 0.03;
/** Inside of the front derailleur cage, from its middle, mm */
export const FRONT_CAGE = 4.2;
/** From the axle of the bottom bracket: how far back the front cage is */
export const FRONT_CAGE_X = 38;

/** Direction of the cage of the rear derailleur, from its guide pulley */
const CAGE_FORWARD = 0.35;
const CAGE_BACK = -3.1;

interface Tangent {
  a: Contact;
  b: Contact;
  /** mm */
  length: number;
  start: Point;
  end: Point;
  /** Of the contact points */
  startAngle: number;
  endAngle: number;
}

interface Pulley extends Point {
  radius: number;
}

type Side = (direction: number) => Contact;

const wrapNear = (angle: number, near: number): number =>
  angle - FULL_TURN * Math.round((angle - near) / FULL_TURN);

/**
 * Straight part of the chain between two wheels, from a to b.
 * turn: 1: counterclockwise, -1: clockwise. The contacts depend on the
 * direction of the line, which depends on them.
 */
function tangent(
  a: Side,
  turnA: 1 | -1,
  nearA: number,
  b: Side,
  turnB: 1 | -1,
  nearB: number,
): Tangent {
  let angleA = nearA;
  let angleB = nearB;
  let ca = a(angleA);
  let cb = b(angleB);
  let result!: Tangent;
  for (let i = 0; i < 12; i++) {
    const dx = cb.x - ca.x;
    const dy = cb.y - ca.y;
    const k = turnA * ca.radius - turnB * cb.radius;
    const d = Math.hypot(dx, dy);
    const direction =
      Math.atan2(dy, dx) + Math.asin(Math.max(-1, Math.min(1, k / d)));
    angleA = wrapNear(direction - (turnA * Math.PI) / 2, nearA);
    angleB = wrapNear(direction - (turnB * Math.PI) / 2, nearB);
    const start = onCircle(ca, ca.radius, angleA);
    const end = onCircle(cb, cb.radius, angleB);
    const nextA = a(angleA);
    const nextB = b(angleB);
    const same =
      nextA.layer === ca.layer &&
      nextB.layer === cb.layer &&
      nextA.radius === ca.radius &&
      nextB.radius === cb.radius &&
      Math.hypot(nextA.x - ca.x, nextA.y - ca.y) < 1e-9 &&
      Math.hypot(nextB.x - cb.x, nextB.y - cb.y) < 1e-9;
    ca = nextA;
    cb = nextB;
    result = {
      a: ca,
      b: cb,
      length: Math.hypot(end.x - start.x, end.y - start.y),
      start,
      end,
      startAngle: angleA,
      endAngle: angleB,
    };
    if (same) break;
  }
  return result;
}

const pulleySide =
  (pulley: Pulley): Side =>
  (angle) => ({ ...pulley, layer: 0, angle });

/** The chain between the chainring and the cassette, below */
interface LowerRun {
  toTension: Tangent;
  toGuide: Tangent;
  toCassette: Tangent;
  /** In links */
  length: number;
}

/** Where the rear derailleur is */
export interface RearDerailleur {
  /** Lateral position of the pulleys */
  z: number;
  /** Moving pivots of the parallelogram */
  pivot: Vector;
  /** Of the cage */
  axle: Point;
  guide: Point;
  tension: Point;
  cageAngle: number;
}

/**
 * Drivetrain with derailleurs. The number of links is constant: the cage of the
 * rear derailleur takes what the sprockets leave. The upper run is stretched by
 * the legs, so the cassette follows the chainring; a freewheel drives the wheel.
 */
export class RoadDrive {
  links = 0;
  /** N, given by the spring of the cage */
  lowerTension = 0;
  /** The cage cannot take all the chain, or has no more to give */
  slack = 0;
  /** rad/s, positive when going forward */
  crankSpeed = 0;
  readonly rear: RearDerailleur = {
    z: 0,
    pivot: [0, 0, 0],
    axle: { x: 0, y: 0 },
    guide: { x: 0, y: 0 },
    tension: { x: 0, y: 0 },
    cageAngle: 0,
  };
  /** Lateral position of the cage of the front derailleur */
  frontZ = 0;
  readonly pose: DrivetrainPose = {
    pins: new Float64Array(0),
    load: new Float64Array(0),
    crank: 0,
    sprocket: 0,
    wheel: 0,
    pulleys: [0, 0],
    wheelSpeed: 0,
  };
  readonly rings = new Stack();
  readonly cassette = new Stack();
  private parts!: RoadParts;
  mechanism!: Mechanism;
  private key = "";
  /** Sprocket of the cassette which is pulled by the chain */
  private driven = 0;
  /** The wanted gear, as indexes from the smallest sprocket */
  ring = 0;
  cog = 0;
  private entries = { rings: Math.PI / 2, cassette: (3 * Math.PI) / 2 };

  configure(
    g: BikeGeometry,
    parts: RoadParts,
    ring: number,
    cog: number,
  ): void {
    const key = JSON.stringify([g.bb, parts]);
    this.ring = Math.min(ring, parts.chainrings.length - 1);
    this.cog = Math.min(cog, parts.cassette.length - 1);
    if (key === this.key) return;
    this.key = key;
    this.parts = parts;
    this.rings.setup(g.bb, align(parts.chainrings));
    this.cassette.setup(g.r, align(parts.cassette));
    this.links = chainLinks(g, parts);
    this.adjust();
    this.pose.pins = new Float64Array(3 * this.links);
    this.pose.load = new Float64Array(this.links);
    this.reset();
  }

  /** B screw: set on the smallest chainring and the biggest cog */
  private adjust(): void {
    const { ring, cog, parts } = this;
    this.ring = 0;
    this.cog = parts.cassette.length - 1;
    this.rear.cageAngle = -1.3;
    for (let i = 0; i < 6; i++) {
      this.mechanism = createMechanism(parts, this.rear.cageAngle);
      this.put();
    }
    this.ring = ring;
    this.cog = cog;
  }

  /** Puts the chain on the wanted gear */
  reset(): void {
    this.put();
    this.place();
  }

  private put(): void {
    const { rings, cassette, parts } = this;
    rings.put(this.ring, 0);
    this.frontZ = parts.chainrings[this.ring].z;
    this.rear.z = parts.cassette[this.cog].z;
    rings.rotation = this.pose.crank;
    cassette.rotation = this.pose.sprocket;
    // Any whole number of links will do: then the cassette turns to fit
    cassette.put(this.cog, 0);
    const upper = this.upper();
    const gap =
      rings.pin(upper.b) - upper.length / PITCH - cassette.pin(upper.a);
    cassette.put(this.cog, Math.round(gap));
    this.solve();
  }

  get shifting(): boolean {
    return (
      this.rings.shifting ||
      this.cassette.shifting ||
      this.rings.newest !== this.ring ||
      this.cassette.newest !== this.cog
    );
  }

  /** The gear which drives the bike */
  get ratio(): number {
    const { rings, cassette } = this;
    return (
      rings.sprockets[rings.newest].teeth /
      cassette.sprockets[this.driven].teeth
    );
  }

  /** Puts the bike at the speed of a cadence */
  launch(rpm: number): void {
    this.crankSpeed = (rpm * FULL_TURN) / 60;
    this.pose.wheelSpeed = Math.max(0, this.crankSpeed * this.ratio);
  }

  /** dt in seconds */
  step(dt: number, rpm: number): void {
    const fastest = Math.max(Math.abs(rpm / 9.5), Math.abs(this.crankSpeed));
    const steps = Math.max(
      1,
      Math.ceil(Math.max((dt * fastest) / MAX_TURN, dt / 0.02)),
    );
    for (let i = 0; i < steps; i++) this.substep(dt / steps, rpm);
    this.place();
  }

  private substep(dt: number, rpm: number): void {
    const { pose, rings, cassette, parts, rear } = this;
    const toward = (from: number, to: number, most: number) =>
      from + Math.max(-most, Math.min(most, to - from));
    // One cog at a time: the derailleur does not go ahead of the chain
    const next = cassette.newest + Math.sign(this.cog - cassette.newest);
    rear.z = toward(rear.z, parts.cassette[next].z, parts.rearSpeed * dt);
    this.frontZ = toward(
      this.frontZ,
      parts.chainrings[this.ring].z,
      parts.frontSpeed * dt,
    );

    // The legs drive the bike, unless the wheel is faster than the cassette
    const wanted = (rpm * FULL_TURN) / 60;
    this.crankSpeed += (wanted - this.crankSpeed) * (1 - Math.exp(-dt / LEGS));
    const { ratio } = this;
    const driving =
      wanted > 0 && this.crankSpeed * ratio >= pose.wheelSpeed - 1e-9;
    if (driving) {
      pose.wheelSpeed +=
        (wanted * ratio - pose.wheelSpeed) * (1 - Math.exp(-dt / INERTIA));
      this.crankSpeed = pose.wheelSpeed / ratio;
    } else {
      pose.wheelSpeed *= Math.exp(-DRAG * dt);
    }

    const before = { rings: rings.rotation, cassette: cassette.rotation };
    const turned = this.crankSpeed * dt;
    rings.rotation -= turned;
    cassette.rotation -= turned * ratio;
    this.solve();
    if (turned > 0 && this.engage(before)) this.solve();
    const cassetteTurn = before.cassette - cassette.rotation;
    pose.wheel -= driving
      ? cassetteTurn
      : Math.max(cassetteTurn, pose.wheelSpeed * dt);
  }

  /** The chain climbs or falls when a derailleur pushes it and a gate passes */
  private engage(before: { rings: number; cassette: number }): boolean {
    const { rings, cassette, parts, rear, entries } = this;
    let changed = false;
    for (const [stack, wheels, wanted, z, entry, old] of [
      [
        rings,
        parts.chainrings,
        this.ring,
        this.frontZ,
        entries.rings,
        before.rings,
      ],
      [
        cassette,
        parts.cassette,
        this.cog,
        rear.z,
        entries.cassette,
        before.cassette,
      ],
    ] as const) {
      const current = stack.newest;
      if (current === wanted) continue;
      const next = current + Math.sign(wanted - current);
      const way = wheels[next].z - wheels[current].z;
      if ((z - wheels[current].z) / way < 0.7) continue;
      if (stack.engage(next, entry, old)) changed = true;
    }
    return changed;
  }

  private upper(): Tangent {
    return tangent(
      (angle) => this.cassette.contact(angle),
      -1,
      Math.PI / 2,
      (angle) => this.rings.contact(angle),
      -1,
      Math.PI / 2,
    );
  }

  /** Turns the cassette, then the cage, so that the chain keeps its length */
  private solve(): void {
    const { rings, cassette } = this;
    let upper = this.upper();
    for (let i = 0; i < 20; i++) {
      const gap =
        rings.pin(upper.b) - cassette.pin(upper.a) - upper.length / PITCH;
      if (Math.abs(gap) < 1e-9) break;
      cassette.rotation += (gap * FULL_TURN) / cassette.teeth(upper.a);
      upper = this.upper();
    }

    Object.assign(this.rear, moveMechanism(this.mechanism, this.rear.z));
    const missing = (cageAngle: number) => {
      const run = this.lower(cageAngle);
      const between =
        cassette.pin(run.toCassette.b) +
        this.links -
        rings.pin(run.toTension.a);
      return between - run.length;
    };
    let forward = CAGE_FORWARD;
    let back = CAGE_BACK;
    for (let i = 0; i < 34; i++) {
      const middle = (forward + back) / 2;
      if (missing(middle) > 0) forward = middle;
      else back = middle;
    }
    this.rear.cageAngle = (forward + back) / 2;
    const rest = missing(this.rear.cageAngle);
    this.slack = Math.abs(rest) < 1e-3 ? 0 : rest;

    const run = this.lower(this.rear.cageAngle);
    this.driven = cassette.wheel(upper.a);
    this.entries.rings = upper.endAngle;
    this.entries.cassette = run.toCassette.endAngle;
    rings.release(upper.endAngle, run.toTension.a);
    cassette.release(run.toCassette.endAngle, upper.a);
  }

  private pulleys(cageAngle: number): { guide: Pulley; tension: Pulley } {
    const { parts, rear } = this;
    const radius = pitchRadius(parts.pulleyTeeth[0]);
    const guide = guideOf(this.mechanism, rear.axle, cageAngle);
    const center = onCircle(guide, parts.cageLength, cageAngle);
    return {
      guide: { ...guide, radius },
      tension: { ...center, radius: pitchRadius(parts.pulleyTeeth[1]) },
    };
  }

  private lower(cageAngle: number): LowerRun {
    const { guide, tension } = this.pulleys(cageAngle);
    const [guideTeeth, tensionTeeth] = this.parts.pulleyTeeth;
    const toTension = tangent(
      (angle) => this.rings.contact(angle),
      -1,
      -Math.PI / 2,
      pulleySide(tension),
      -1,
      -Math.PI / 2,
    );
    const toGuide = tangent(
      pulleySide(tension),
      -1,
      toTension.endAngle - Math.PI / 2,
      pulleySide(guide),
      1,
      toTension.endAngle + Math.PI / 2,
    );
    const toCassette = tangent(
      pulleySide(guide),
      1,
      toGuide.endAngle + Math.PI / 2,
      (angle) => this.cassette.contact(angle),
      -1,
      (3 * Math.PI) / 2,
    );
    const turns = (angle: number) =>
      (((angle % FULL_TURN) + FULL_TURN) % FULL_TURN) / FULL_TURN;
    const length =
      (toTension.length + toGuide.length + toCassette.length) / PITCH +
      turns(toTension.endAngle - toGuide.startAngle) * tensionTeeth +
      turns(toCassette.startAngle - toGuide.endAngle) * guideTeeth;
    return { toTension, toGuide, toCassette, length };
  }

  /** Puts the pins on the path of the chain */
  private place(): void {
    const { pose, rings, cassette, rear, parts, links } = this;
    const upper = this.upper();
    const run = this.lower(rear.cageAngle);
    const { guide, tension } = this.pulleys(rear.cageAngle);
    rear.guide = { x: guide.x, y: guide.y };
    rear.tension = { x: tension.x, y: tension.y };
    // The spring is stronger when the cage is pulled forward
    const wound = (rear.cageAngle - CAGE_BACK) / (CAGE_FORWARD - CAGE_BACK);
    this.lowerTension = 18 + 18 * wound;

    const segments: Segment[] = rings.segments(upper.b, run.toTension.a);
    let at = rings.pin(run.toTension.a);
    const end = cassette.pin(run.toCassette.b) + links;
    /** Not 1 only if the cage has reached its stop */
    const scale = (end - at) / run.length;
    const line = (t: Tangent, za: number, zb: number) => {
      const length = (t.length / PITCH) * scale;
      const span = t.length / 1000;
      const loose = scale > 1 ? Math.sqrt((scale - 1) * 0.375) * t.length : 0;
      segments.push({
        kind: "line",
        a: t.start,
        b: t.end,
        za,
        zb,
        sag:
          (1000 * CHAIN_WEIGHT * span * span) / (8 * this.lowerTension) + loose,
        start: at,
        end: at + length,
      });
      at += length;
    };
    const around = (
      p: Pulley,
      teeth: number,
      turn: 1 | -1,
      from: number,
      to: number,
    ) => {
      const wrap = (((turn * (to - from)) % FULL_TURN) + FULL_TURN) % FULL_TURN;
      const length = ((wrap * teeth) / FULL_TURN) * scale;
      segments.push({
        kind: "arc",
        center: p,
        radius: p.radius,
        from,
        to: from + turn * wrap,
        z: rear.z,
        start: at,
        end: at + length,
      });
      const seat = from - (turn * at * FULL_TURN) / teeth;
      at += length;
      return seat;
    };
    const [guideTeeth, tensionTeeth] = parts.pulleyTeeth;
    line(run.toTension, rings.z(run.toTension.a), rear.z);
    const tensionSeat = around(
      tension,
      tensionTeeth,
      -1,
      run.toTension.endAngle,
      run.toGuide.startAngle,
    );
    line(run.toGuide, rear.z, rear.z);
    const guideSeat = around(
      guide,
      guideTeeth,
      1,
      run.toGuide.endAngle,
      run.toCassette.startAngle,
    );
    line(run.toCassette, rear.z, cassette.z(run.toCassette.b));
    pose.pulleys = [guideSeat, tensionSeat];

    for (const s of cassette.segments(run.toCassette.b, upper.a)) {
      segments.push({ ...s, start: s.start + links, end: s.end + links });
    }
    this.addUpper(segments, upper);

    pose.crank = rings.rotation;
    pose.sprocket = cassette.rotation;
    const first = Math.ceil(segments[0].start - 1e-9);
    let current = 0;
    for (let i = first; i < first + links; i++) {
      while (current < segments.length - 1 && segments[current].end < i) {
        current++;
      }
      const pin = 3 * (((i % links) + links) % links);
      putPin(pose.pins, pin, segments[current], i);
    }
    bendSideways(pose.pins);
  }

  /** The upper run, pushed by the cage of the front derailleur if it is there */
  private addUpper(segments: Segment[], upper: Tangent): void {
    const { rings, cassette, links } = this;
    const [a, b] = [upper.start, upper.end];
    const za = cassette.z(upper.a);
    const zb = rings.z(upper.b);
    const start = cassette.pin(upper.a) + links;
    const end = rings.pin(upper.b) + links;
    const t = (rings.center.x - FRONT_CAGE_X - a.x) / (b.x - a.x);
    const z = za + (zb - za) * t;
    const pushed =
      this.parts.chainrings.length > 1
        ? Math.min(
            Math.max(z, this.frontZ - FRONT_CAGE),
            this.frontZ + FRONT_CAGE,
          )
        : z;
    const middle = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
    const at = start + (end - start) * t;
    segments.push(
      { kind: "line", a, b: middle, za, zb: pushed, sag: 0, start, end: at },
      { kind: "line", a: middle, b, za: pushed, zb, sag: 0, start: at, end },
    );
  }
}

/** A chain cannot be bent sideways at a single pin: it takes a few links */
function bendSideways(pins: Float64Array): void {
  const n = pins.length;
  const first = pins[2];
  let previous = pins[n - 1];
  for (let i = 2; i < n; i += 3) {
    const z = pins[i];
    const next = i + 3 < n ? pins[i + 3] : first;
    pins[i] = (previous + 2 * z + next) / 4;
    previous = z;
  }
}

function putPin(pins: Float64Array, at: number, s: Segment, i: number): void {
  const t = s.end > s.start ? (i - s.start) / (s.end - s.start) : 0;
  if (s.kind === "arc") {
    const angle = s.from + (s.to - s.from) * t;
    pins[at] = s.center.x + s.radius * Math.cos(angle);
    pins[at + 1] = s.center.y + s.radius * Math.sin(angle);
    pins[at + 2] = s.z;
  } else {
    pins[at] = s.a.x + (s.b.x - s.a.x) * t;
    pins[at + 1] = s.a.y + (s.b.y - s.a.y) * t - 4 * s.sag * t * (1 - t);
    pins[at + 2] = s.za + (s.zb - s.za) * t;
  }
}

/** Rule of the makers: around both biggest sprockets, plus some links */
export function chainLinks(g: BikeGeometry, parts: RoadParts): number {
  const ring = parts.chainrings[parts.chainrings.length - 1].teeth;
  const cog = parts.cassette[parts.cassette.length - 1].teeth;
  const span = Math.hypot(g.bb.x - g.r.x, g.bb.y - g.r.y) / PITCH;
  const around = (ring - cog) / FULL_TURN;
  const closed = 2 * span + (ring + cog) / 2 + around ** 2 / span;
  return 2 * Math.ceil((closed + parts.extraLinks) / 2);
}
