import type { Point } from "../../geometry.ts";
import { PITCH, pitchRadius } from "../chain.ts";

/*
 * Sprockets turning together: a cassette, or the chainrings.
 *
 * The pins of the chain have numbers which grow in the direction of its motion.
 * All these wheels turn clockwise: the chain arrives at the biggest angle and
 * leaves at the smallest.
 *
 * To shift, the arriving links get on another sprocket while the previous ones
 * stay on their teeth until they leave: for a while the chain is on both.
 */

const FULL_TURN = 2 * Math.PI;
/** For each pair of sprockets */
const MAX_GATES = 4;
/** Between a tooth and its roller at the other end of a ramp, mm */
const MAX_MISFIT = 0.4;
/** Slack left to the links which fall on a smaller sprocket, mm */
const SLACK = 0.2;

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
 * where this is a whole number of links. The chain stays beside the big one, and
 * only the link next to it is slanted: it is shorter, seen from the side.
 */
function crossing(a: Wheel, b: Wheel): { links: number; angle: number } {
  const [ra, rb] = [pitchRadius(a.teeth), pitchRadius(b.teeth)];
  const tangent = Math.sqrt(Math.abs(ra * ra - rb * rb));
  const links = Math.max(1, Math.round(tangent / PITCH));
  const chord = (links - 1) * PITCH + Math.sqrt(PITCH ** 2 - (b.z - a.z) ** 2);
  const cos = (ra * ra + rb * rb - chord * chord) / (2 * ra * rb);
  return { links, angle: Math.acos(cos) };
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
 * the teeth match. The links which fall keep some slack: stretched between two
 * teeth, they would not leave the big sprocket, and go around with it.
 */
export function findGates(from: Sprocket, to: Sprocket): Gate[] {
  const count = Math.min(Math.abs(from.teeth - to.teeth), MAX_GATES);
  const { links, angle } = crossing(from, to);
  const step = FULL_TURN / to.teeth;
  const falls = to.teeth < from.teeth;
  const slack = falls ? SLACK / pitchRadius(to.teeth) : 0;
  const candidates = Array.from({ length: from.teeth }, (_, i) => {
    const ahead = from.offset + (i * FULL_TURN) / from.teeth;
    const wanted = (ahead + angle - to.offset) / step;
    const seat = falls ? Math.floor(wanted + 1e-9) : Math.round(wanted);
    const behind = to.offset + seat * step;
    const error = Math.abs(behind - ahead - angle + slack);
    return { ahead, behind, links, error };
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

/** The chain goes from a sprocket to another one there */
export interface Passage {
  /** The last pin on the first sprocket */
  pin: number;
  /** Until the first pin on the next one, which arrives after it */
  links: number;
  from: number;
}

/** A pin between two sprockets: it touches no tooth */
export const BETWEEN = -2;

/** Which sprocket holds each pin */
export class Stack {
  center: Point = { x: 0, y: 0 };
  sprockets: Sprocket[] = [];
  /** Sprocket of the arriving links */
  newest = 0;
  /** From the oldest one, the first to leave */
  readonly passages: Passage[] = [];
  /** Of the chain */
  private links = 0;
  private readonly gates = new Map<number, Gate[]>();
  /** The next pin to climb on a bigger sprocket, still above its teeth */
  climbing = -1;
  /** This sprocket */
  target = 0;

  setup(center: Point, sprockets: Sprocket[], links: number): void {
    this.center = center;
    this.sprockets = sprockets;
    this.links = links;
    this.gates.clear();
    this.put(0);
  }

  /** Puts all the chain on a sprocket */
  put(sprocket: number): void {
    this.newest = sprocket;
    this.passages.length = 0;
    this.climbing = -1;
  }

  get shifting(): boolean {
    return this.passages.length > 0;
  }

  /** Sprocket of the links which leave */
  get oldest(): number {
    return this.shifting ? this.passages[0].from : this.newest;
  }

  /** How many links a pin is ahead of another one, by the shortest way */
  ahead(pin: number, of: number): number {
    const { links } = this;
    const by = (((pin - of) % links) + links) % links;
    return 2 * by >= links ? by - links : by;
  }

  /** The sprocket which may hold a pin, or BETWEEN */
  sprocketOf(pin: number): number {
    const { passages } = this;
    for (let i = 0; i < passages.length; i++) {
      const { pin: last, links, from } = passages[i];
      const by = this.ahead(pin, last);
      if (by >= 0) return from;
      if (by > -links) return BETWEEN;
    }
    return this.newest;
  }

  /** The same, or the smaller one of both: the chain is beside the bigger one */
  besideOf(pin: number): number {
    const { passages, newest } = this;
    for (let i = 0; i < passages.length; i++) {
      const { pin: last, links, from } = passages[i];
      const by = this.ahead(pin, last);
      if (by >= 0) return from;
      if (by <= -links) continue;
      return Math.min(from, passages[i + 1]?.from ?? newest);
    }
    return newest;
  }

  gatesTo(sprocket: number): Gate[] {
    const { sprockets, newest, gates } = this;
    const key = newest * sprockets.length + sprocket;
    let found = gates.get(key);
    if (!found) {
      found = findGates(sprockets[newest], sprockets[sprocket]);
      gates.set(key, found);
    }
    return found;
  }

  /**
   * The gate to another sprocket which has just come in front of the arriving
   * links, or which is about to. entry: angle where they arrive; now, before:
   * rotations of the stack.
   */
  gateAt(
    sprocket: number,
    entry: number,
    now: number,
    before: number,
  ): Gate | null {
    const { sprockets, newest } = this;
    const from = pitchRadius(sprockets[newest].teeth);
    const to = pitchRadius(sprockets[sprocket].teeth);
    const tangent = Math.acos(Math.min(from, to) / Math.max(from, to));
    for (const gate of this.gatesTo(sprocket)) {
      const early = tangent - (gate.behind - gate.ahead);
      const late = to > from ? early : Math.max(early, 0);
      const position = gate.ahead + now - entry - late;
      const turns = Math.round(position / FULL_TURN) * FULL_TURN;
      if (position - turns + before - now > 0 && position - turns <= 0) {
        return gate;
      }
    }
    return null;
  }

  /** The links after a pin go to another sprocket. Returns false if too early */
  pass(sprocket: number, pin: number, links: number): boolean {
    const { passages, newest } = this;
    const last = passages[passages.length - 1];
    if (last && this.ahead(pin, last.pin) >= -last.links) return false;
    passages.push({ pin, links, from: newest });
    this.newest = sprocket;
    return true;
  }

  /** All the links have left the oldest sprocket */
  leaveOldest(): void {
    this.passages.shift();
  }

  /** Pedaling backwards takes the chain back to the previous sprocket */
  goBack(): void {
    const last = this.passages.pop();
    if (last) this.newest = last.from;
  }
}
