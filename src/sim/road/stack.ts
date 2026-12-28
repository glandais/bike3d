import type { Point } from "../../geometry.ts";
import { PITCH, pitchRadius } from "../chain.ts";

/*
 * Sprockets turning together: a cassette, or the chainrings.
 *
 * Each pin of the chain has a number, growing in the direction of its motion.
 * A pin on a tooth does not move relative to the sprocket, so an angle of the
 * sprocket is a position along the chain as well. All these wheels turn
 * clockwise: the chain arrives at the biggest angle and leaves at the smallest.
 *
 * To shift, the arriving links get on another sprocket while the previous ones
 * stay on their teeth until they leave: for a while the chain is on both.
 */

const FULL_TURN = 2 * Math.PI;
/** For each pair of sprockets */
const MAX_GATES = 4;
/** Between a tooth and its roller at the other end of a ramp, mm */
const MAX_MISFIT = 0.4;
/** Sideways, for each link between two sprockets, mm */
const MAX_SLANT = 4.2;
/** Links added to bend less, at most: with more, they would sag into the teeth */
const MAX_EXTRA = 1;

interface Wheel {
  teeth: number;
  /** Lateral position, mm */
  z: number;
}

export interface Sprocket extends Wheel {
  /** Angle of a roller seat, when the stack is at 0 */
  offset: number;
}

/** Where the chain can go from a sprocket to another one: seats of two pins */
export interface Gate {
  /** Last seat used on the first sprocket */
  ahead: number;
  /** First seat used on the next one, larger angle */
  behind: number;
  /** Links between them */
  links: number;
}

/**
 * Between two sprockets, the chain is tangent to the small one. The ramps are
 * where this is a whole number of links.
 */
function crossing(
  a: Wheel,
  b: Wheel,
): { links: number; extra: number; angle: number } {
  const [ra, rb] = [pitchRadius(a.teeth), pitchRadius(b.teeth)];
  const tangent = Math.sqrt(Math.abs(ra * ra - rb * rb));
  const shortest = Math.max(1, Math.round(tangent / PITCH));
  // Sprockets which are far from each other need more links, to bend less
  const links = Math.max(
    shortest,
    Math.ceil(Math.abs(b.z - a.z) / MAX_SLANT - 1e-9),
  );
  const chord = links * PITCH;
  const cos = (ra * ra + rb * rb - chord * chord) / (2 * ra * rb);
  return { links, extra: links - shortest, angle: Math.acos(cos) };
}

/** Turns each sprocket so that the climbs to the bigger one are perfect */
export function align(
  wheels: readonly { teeth: number; z: number }[],
): Sprocket[] {
  let offset = 0;
  return wheels.map((wheel, i) => {
    if (i > 0) offset += crossing(wheels[i - 1], wheel).angle;
    offset %= FULL_TURN / wheel.teeth;
    return { ...wheel, offset };
  });
}

/**
 * The best places to go from a sprocket to another one, spread on the turn. As on
 * a real cassette, there are as many as the difference of teeth, and only where
 * the teeth match.
 */
export function findGates(from: Sprocket, to: Sprocket): Gate[] {
  const count = Math.min(Math.abs(from.teeth - to.teeth), MAX_GATES);
  const { links, angle } = crossing(from, to);
  const step = FULL_TURN / to.teeth;
  const candidates = Array.from({ length: from.teeth }, (_, i) => {
    const ahead = from.offset + (i * FULL_TURN) / from.teeth;
    const seat = Math.round((ahead + angle - to.offset) / step);
    const behind = to.offset + seat * step;
    return { ahead, behind, links, error: Math.abs(behind - ahead - angle) };
  });
  candidates.sort((a, b) => a.error - b.error || a.ahead - b.ahead);
  const gates: Gate[] = [];
  for (const { ahead, behind, links, error } of candidates) {
    if (gates.length === count) break;
    if (gates.length && error * pitchRadius(to.teeth) > MAX_MISFIT) break;
    const far = gates.every((g) => {
      const d = Math.abs(g.ahead - ahead) % FULL_TURN;
      return Math.min(d, FULL_TURN - d) > (0.7 * FULL_TURN) / count;
    });
    if (far) gates.push({ ahead, behind, links });
  }
  return gates;
}

/** The chain on one of the sprockets */
interface Layer {
  wheel: number;
  /** The pin of this number is at this angle of the sprocket */
  pin: number;
  angle: number;
}

/** What the chain touches first or last: a circle, or a pin on its tooth */
export interface Contact extends Point {
  radius: number;
  layer: number;
  /** Not turned with the stack */
  angle: number;
}

/** Lateral position at a fraction of a run */
export interface Knot {
  t: number;
  z: number;
}

export const straight = (from: number, to: number): Knot[] => [
  { t: 0, z: from },
  { t: 1, z: to },
];

export type Segment =
  | {
      kind: "arc";
      center: Point;
      radius: number;
      from: number;
      to: number;
      z: number;
      start: number;
      end: number;
    }
  | {
      kind: "line";
      a: Point;
      b: Point;
      path: Knot[];
      /** Drop in the middle, mm */
      sag: number;
      start: number;
      end: number;
    };

export const onCircle = (c: Point, radius: number, angle: number): Point => ({
  x: c.x + radius * Math.cos(angle),
  y: c.y + radius * Math.sin(angle),
});

export class Stack {
  center: Point = { x: 0, y: 0 };
  /** Decreases when going forward */
  rotation = 0;
  sprockets: Sprocket[] = [];
  private radii: number[] = [];
  /** From the oldest links, the first to leave, to the newest ones */
  private layers: Layer[] = [];
  /** gates[i] is between the layers i and i + 1 */
  private gates: Gate[] = [];

  setup(center: Point, sprockets: Sprocket[]): void {
    this.center = center;
    this.sprockets = sprockets;
    this.radii = sprockets.map((s) => pitchRadius(s.teeth));
  }

  /** Puts all the chain on a sprocket; the pin is on the seat at its offset */
  put(wheel: number, pin: number): void {
    this.layers = [{ wheel, pin, angle: this.sprockets[wheel].offset }];
    this.gates = [];
  }

  /** Sprocket of the arriving links */
  get newest(): number {
    return this.layers[this.layers.length - 1].wheel;
  }

  get shifting(): boolean {
    return this.layers.length > 1;
  }

  wheel(contact: Contact): number {
    return this.layers[contact.layer].wheel;
  }

  teeth(contact: Contact): number {
    return this.sprockets[this.layers[contact.layer].wheel].teeth;
  }

  z(contact: Contact): number {
    return this.sprockets[this.layers[contact.layer].wheel].z;
  }

  private pinAt(layer: number, angle: number): number {
    const l = this.layers[layer];
    const { teeth } = this.sprockets[l.wheel];
    return l.pin - ((angle - this.rotation - l.angle) * teeth) / FULL_TURN;
  }

  /** Position along the chain, in links */
  pin(contact: Contact): number {
    return this.pinAt(contact.layer, contact.angle);
  }

  /** The farthest point of the chain in a direction */
  contact(direction: number): Contact {
    let best: Contact | null = null;
    let reach = -Infinity;
    this.layers.forEach((l, i) => {
      const radius = this.radii[l.wheel];
      const low = i > 0 ? this.gates[i - 1].behind + this.rotation : -Infinity;
      const high =
        i < this.gates.length ? this.gates[i].ahead + this.rotation : Infinity;
      const angle = Math.min(Math.max(direction, low), high);
      const away = Math.abs(direction - angle);
      if (away > Math.PI / 2) return;
      const distance = radius * Math.cos(away);
      if (distance <= reach) return;
      reach = distance;
      best =
        away === 0
          ? { ...this.center, radius, layer: i, angle }
          : {
              ...onCircle(this.center, radius, angle),
              radius: 0,
              layer: i,
              angle,
            };
    });
    return best!;
  }

  /** The chain bends enough to go there without the sprockets in between */
  canSkipTo(wheel: number): boolean {
    const from = this.sprockets[this.newest];
    const to = this.sprockets[wheel];
    return crossing(from, to).extra <= MAX_EXTRA;
  }

  /**
   * Takes the chain to another sprocket if a gate has just come in front of the
   * arriving links. entry: angle where they arrive; before: previous rotation.
   */
  engage(wheel: number, entry: number, before: number): boolean {
    const last = this.layers.length - 1;
    const layer = this.layers[last];
    const from = this.sprockets[layer.wheel];
    const to = this.sprockets[wheel];
    const [ra, rb] = [this.radii[layer.wheel], this.radii[wheel]];
    const tangent = Math.acos(Math.min(ra, rb) / Math.max(ra, rb));
    for (const gate of findGates(from, to)) {
      const late = Math.max(tangent - (gate.behind - gate.ahead), 0);
      // The turn which puts the gate closest to the entry
      const now = gate.ahead + this.rotation - entry - late;
      const turns = Math.round(now / FULL_TURN) * FULL_TURN;
      const position = now - turns;
      const previous = position + before - this.rotation;
      if (!(previous > 0 && position <= 0)) continue;
      const ahead = gate.ahead - turns;
      const behind = gate.behind - turns;
      if (last > 0 && ahead <= this.gates[last - 1].behind) continue;
      const pin = Math.round(this.pinAt(last, ahead + this.rotation));
      this.gates.push({ ahead, behind, links: gate.links });
      this.layers.push({ wheel, pin: pin - gate.links, angle: behind });
      return true;
    }
    return false;
  }

  /** Forgets the sprockets that the chain has left */
  release(entry: number, exit: Contact): void {
    // The first pin on a sprocket stays its limit until it leaves
    const left = exit.radius > 0 ? exit.layer : exit.layer - 1;
    if (left > 0) {
      this.layers.splice(0, left);
      this.gates.splice(0, left);
    }
    // Pedaling backwards takes the chain back to the previous sprocket
    while (this.gates.length) {
      const gate = this.gates[this.gates.length - 1];
      if (gate.ahead + this.rotation <= entry + 0.2) break;
      this.gates.pop();
      this.layers.pop();
    }
  }

  /** The chain on the teeth, from where it arrives to where it leaves */
  segments(entry: Contact, exit: Contact): Segment[] {
    const result: Segment[] = [];
    let from = entry.angle;
    for (let i = entry.layer; i >= exit.layer; i--) {
      const { wheel } = this.layers[i];
      const radius = this.radii[wheel];
      const { z } = this.sprockets[wheel];
      const gate = this.gates[i - 1];
      const to = i === exit.layer ? exit.angle : gate.behind + this.rotation;
      const end = this.pinAt(i, to);
      result.push({
        kind: "arc",
        center: this.center,
        radius,
        from,
        to,
        z,
        start: this.pinAt(i, from),
        end,
      });
      if (i === exit.layer) break;
      const next = this.layers[i - 1].wheel;
      from = gate.ahead + this.rotation;
      result.push({
        kind: "line",
        a: onCircle(this.center, radius, to),
        b: onCircle(this.center, this.radii[next], from),
        path: straight(z, this.sprockets[next].z),
        sag: 0,
        start: end,
        end: end + gate.links,
      });
    }
    return result;
  }
}
