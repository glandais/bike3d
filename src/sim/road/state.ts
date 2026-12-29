import type { Point } from "../../geometry.ts";
import {
  COG,
  ChainState,
  FAR,
  NOWHERE,
  RING,
  nearestSeat,
} from "../dynamics/drivetrain.ts";
import type { Params } from "../dynamics/params.ts";
import { SEAT_ANGLE, createWheel, toothGap } from "../dynamics/wheel.ts";
import type { Mechanism } from "./mechanism.ts";
import type { RoadParts } from "./parts.ts";
import { BETWEEN, type Stack } from "./stack.ts";
import { CAGE } from "./system.ts";

/** What the chain meets, in the direction of its motion */
export const CASSETTE_ZONE = 0;
export const RINGS_ZONE = 1;
const TENSION_ZONE = 2;
const GUIDE_ZONE = 3;
/** Height of a tooth above the pitch circle, plus half of a plate, m */
export const COG_WALL = 7.7e-3;
export const RING_WALL = 6.8e-3;

/**
 * Chain of a bike with derailleurs, in the axes of the bike. The pins follow
 * each other in the direction of their motion: from the cassette to the
 * chainrings above, then to the tension and guide pulleys. The wheels are the
 * chainrings, the cogs, the guide pulley and the tension pulley.
 */
export class RoadState extends ChainState {
  readonly rings: Stack;
  readonly cassette: Stack;
  /** First cog, and guide pulley, among the wheels */
  readonly firstCog: number;
  readonly guide: number;
  readonly tensioner: number;
  /** Axle of the cage, which moves with the derailleur, m */
  axleX = 0;
  axleY = 0;
  /** The last thing met by each pin */
  readonly zone: Int8Array;
  /** Where the guide pulley is on the cage, along and across it, m */
  private readonly offset: number;
  private readonly side: number;
  private readonly cageLength: number;
  private readonly tooth = new Float64Array(4);

  constructor(
    links: number,
    rings: Stack,
    cassette: Stack,
    parts: RoadParts,
    mechanism: Mechanism,
    p: Params,
  ) {
    const toothed = [...rings.sprockets, ...cassette.sprockets].map(
      ({ teeth, offset }) =>
        createWheel(teeth, p, {
          phase: offset,
          seatAngle: SEAT_ANGLE.derailleur,
        }),
    );
    const pulleys = parts.pulleyTeeth.map((teeth) =>
      createWheel(teeth, p, { smooth: true }),
    );
    const rotor = [
      ...rings.sprockets.map(() => RING),
      ...cassette.sprockets.map(() => COG),
      CAGE,
      CAGE,
    ];
    super(links, [...toothed, ...pulleys], rotor, 4);
    this.rings = rings;
    this.cassette = cassette;
    this.firstCog = rings.sprockets.length;
    this.guide = toothed.length;
    this.tensioner = this.guide + 1;
    this.offset = mechanism.offset / 1000;
    this.side = mechanism.side / 1000;
    this.cageLength = parts.cageLength / 1000;
    this.zone = new Int8Array(links);
    this.gy = -p.gravity;
    this.longest.fill(p.pitch);
    this.shortest.fill(p.pitch);
    rings.sprockets.forEach((_, i) => {
      this.hub[2 * i] = rings.center.x / 1000;
      this.hub[2 * i + 1] = rings.center.y / 1000;
    });
  }

  override placeHubs(): void {
    const { a, hub, hubTurn, axleX, axleY, offset, side, cageLength } = this;
    const cos = Math.cos(a[CAGE]);
    const sin = Math.sin(a[CAGE]);
    for (let k = 0; k < 2; k++) {
      const at = 2 * (this.guide + k);
      const along = offset + k * cageLength;
      const x = along * cos + side * sin;
      const y = along * sin - side * cos;
      hub[at] = axleX + x;
      hub[at + 1] = axleY + y;
      hubTurn[at] = -y;
      hubTurn[at + 1] = x;
    }
  }

  /** Centre of a wheel, mm */
  center(wheel: number): Point {
    const { hub } = this;
    return { x: 1000 * hub[2 * wheel], y: 1000 * hub[2 * wheel + 1] };
  }

  /** Wheel of a pin in a zone: the biggest one between two sprockets */
  private wheelIn(zone: number, pin: number): number {
    if (zone === TENSION_ZONE) return this.tensioner;
    if (zone === GUIDE_ZONE) return this.guide;
    const isRings = zone === RINGS_ZONE;
    const stack = isRings ? this.rings : this.cassette;
    let sprocket = stack.sprocketOf(pin);
    if (sprocket === BETWEEN) sprocket = Math.max(stack.oldest, stack.newest);
    return isRings ? sprocket : this.firstCog + sprocket;
  }

  /** The pin is beside the teeth of both sprockets, or above them */
  isBetween(zone: number, pin: number): boolean {
    if (zone > RINGS_ZONE) return false;
    const stack = zone === RINGS_ZONE ? this.rings : this.cassette;
    return pin === stack.climbing || stack.sprocketOf(pin) === BETWEEN;
  }

  findSeats(): void {
    const { n, wheel, seat, wheels, rotor, zone, q, hub, a } = this;
    this.placeHubs();
    for (let i = 0; i < n; i++) {
      wheel[i] = NOWHERE;
      // Where it was, then the next one, then the previous one
      for (let k = 0; k < 3; k++) {
        const there = (zone[i] + (k === 2 ? 3 : k)) & 3;
        const w = this.wheelIn(there, i);
        const shape = wheels[w];
        const x = q[2 * i] - hub[2 * w];
        const y = q[2 * i + 1] - hub[2 * w + 1];
        const reach = (shape.smooth ? shape.radius : shape.tip) + FAR;
        if (x * x + y * y >= reach * reach) continue;
        zone[i] = there;
        if (this.isBetween(there, i)) break;
        wheel[i] = w;
        if (!shape.smooth) {
          const angle = Math.atan2(y, x) - a[rotor[w]] - shape.phase;
          seat[i] = nearestSeat(shape, angle);
        }
        break;
      }
    }
  }

  /**
   * The sprocket, among the wheels, in front of which a pin which touches no
   * tooth has to be: its own, or the smaller one when it is between two. NOWHERE
   * when it is above the teeth.
   */
  lineOf(pin: number): number {
    const { hub, q, wheels, firstCog, rings, cassette, zone } = this;
    if (zone[pin] === TENSION_ZONE) return NOWHERE;
    const nearRings = 2 * q[2 * pin] > hub[0];
    const stack = nearRings ? rings : cassette;
    const first = nearRings ? 0 : firstCog;
    let sprocket = stack.besideOf(pin);
    // The next one to climb goes there before it is above the teeth
    if (pin === stack.climbing) return first + stack.target;
    if (stack.climbing >= 0 && stack.ahead(pin, stack.climbing) <= 0) {
      sprocket = stack.target;
    }
    const x = q[2 * pin] - hub[2 * first];
    const y = q[2 * pin + 1] - hub[2 * first + 1];
    const height = nearRings ? RING_WALL : COG_WALL;
    const reach = wheels[first + sprocket].radius + height;
    return x * x + y * y < reach * reach ? first + sprocket : NOWHERE;
  }

  /**
   * Which sprocket a pin has to stay beside, among the wheels: the first bigger
   * one whose teeth are as high as its plates. The chain goes through it only
   * where it climbs on it or falls from it. NOWHERE when it is free.
   */
  wallOf(pin: number): number {
    const { zone, rings, cassette, firstCog, hub, q, wheels } = this;
    const nearRings = 2 * q[2 * pin] > hub[0];
    const stack = nearRings ? rings : cassette;
    if (stack.climbing >= 0 && stack.ahead(pin, stack.climbing) <= 0) {
      return NOWHERE;
    }
    if (zone[pin] === TENSION_ZONE) return NOWHERE;
    const first = nearRings ? 0 : firstCog;
    const beside = stack.besideOf(pin);
    const x = q[2 * pin] - hub[2 * first];
    const y = q[2 * pin + 1] - hub[2 * first + 1];
    const square = x * x + y * y;
    const height = nearRings ? RING_WALL : COG_WALL;
    for (let k = beside + 1; k < stack.sprockets.length; k++) {
      const reach = wheels[first + k].radius + height;
      if (square < reach * reach) return first + k;
    }
    return NOWHERE;
  }

  /** A pin was given to another wheel: its gap has no past */
  forgetGap(pin: number): void {
    const { wheel, seat, wheels, rotor, q, hub, a, tooth, gap, gap1 } = this;
    const w = wheel[pin];
    gap[pin] = gap1[pin] = FAR;
    if (w === NOWHERE || wheels[w].smooth) return;
    const shape = wheels[w];
    const angle = a[rotor[w]] + shape.phase + seat[pin] * shape.step;
    const x = q[2 * pin] - hub[2 * w];
    const y = q[2 * pin + 1] - hub[2 * w + 1];
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    toothGap(shape, x * cos + y * sin, Math.abs(y * cos - x * sin), tooth);
    gap[pin] = gap1[pin] = tooth[0];
  }
}
