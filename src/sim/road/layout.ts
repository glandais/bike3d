import type { Point } from "../../geometry.ts";
import { PITCH, pitchRadius } from "../chain.ts";

const FULL_TURN = 2 * Math.PI;
/** Direction of the cage of the rear derailleur, at the ends of its travel */
export const CAGE_FORWARD = 0.35;
export const CAGE_BACK = -3.1;

/** A sprocket or a pulley; turn: 1: counterclockwise, -1: clockwise */
export interface Circle extends Point {
  teeth: number;
  turn: 1 | -1;
}

/** Straight part of the chain between two circles */
export interface Tangent {
  start: Point;
  end: Point;
  /** mm */
  length: number;
  /** Of its ends, seen from the circles */
  startAngle: number;
  endAngle: number;
}

const onCircle = (c: Circle, angle: number): Point => ({
  x: c.x + pitchRadius(c.teeth) * Math.cos(angle),
  y: c.y + pitchRadius(c.teeth) * Math.sin(angle),
});

export function tangent(a: Circle, b: Circle): Tangent {
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const k = a.turn * pitchRadius(a.teeth) - b.turn * pitchRadius(b.teeth);
  const sine = Math.max(-1, Math.min(1, k / Math.hypot(dx, dy)));
  const direction = Math.atan2(dy, dx) + Math.asin(sine);
  const startAngle = direction - (a.turn * Math.PI) / 2;
  const endAngle = direction - (b.turn * Math.PI) / 2;
  const [start, end] = [onCircle(a, startAngle), onCircle(b, endAngle)];
  const length = Math.hypot(end.x - start.x, end.y - start.y);
  return { start, end, length, startAngle, endAngle };
}

/** What the chain goes around, in the direction of its motion */
export interface Wheels {
  ring: Circle;
  tension: Circle;
  guide: Circle;
  cog: Circle;
}

/** The chain at rest on a gear: arcs and straight lines */
export class Layout {
  private readonly circles: Circle[];
  /** runs[i] leaves the circle i */
  private readonly runs: Tangent[];
  /** Links on each circle */
  private readonly arcs: number[];
  /** Last circle met by each pin, in the order of Wheels */
  readonly met: number[] = [];
  /** Links around everything */
  readonly links: number;

  constructor({ ring, tension, guide, cog }: Wheels) {
    this.circles = [ring, tension, guide, cog];
    this.runs = this.circles.map((c, i) =>
      tangent(c, this.circles[(i + 1) % 4]),
    );
    this.arcs = this.circles.map(({ teeth, turn }, i) => {
      const swept = turn * (this.runs[i].startAngle - this.arrival(i));
      return (
        ((((swept % FULL_TURN) + FULL_TURN) % FULL_TURN) * teeth) / FULL_TURN
      );
    });
    this.links = this.circles.reduce(
      (sum, _, i) => sum + this.arcs[i] + this.runs[i].length / PITCH,
      0,
    );
  }

  /** Angle where the chain reaches a circle */
  private arrival(circle: number): number {
    return this.runs[(circle + 3) % 4].endAngle;
  }

  /**
   * Puts the pins on their path, in mm; the first ones are on the chainring. The
   * path is stretched when the cage could not give it its length. Returns the
   * angle of a seat of the cog.
   * seat: angle of a seat of the chainring; put(pin, x, y, on a circle or not).
   */
  place(
    n: number,
    seat: number,
    put: (pin: number, x: number, y: number) => void,
  ): number {
    const { circles, runs, arcs } = this;
    const step = FULL_TURN / circles[0].teeth;
    const late = (this.arrival(0) - seat) / step;
    // Of the first pin, from the arrival on the chainring
    const first = late - Math.floor(late + 1e-9);
    const scale = this.links / n;
    let at = 0;
    let cogSeat = 0;
    let pin = 0;
    circles.forEach((circle, i) => {
      const { start, end, length } = runs[i];
      const { teeth, turn } = circle;
      const from = this.arrival(i);
      const position = () => first + pin * scale;
      const angle = () => from + (turn * (position() - at) * FULL_TURN) / teeth;
      if (i === 3) cogSeat = angle();
      for (; pin < n && position() < at + arcs[i]; pin++) {
        const { x, y } = onCircle(circle, angle());
        put(pin, x, y);
        this.met[pin] = i;
      }
      at += arcs[i];
      const span = length / PITCH;
      for (; pin < n && position() < at + span + (i === 3 ? 1 : 0); pin++) {
        const t = (position() - at) / span;
        put(
          pin,
          start.x + (end.x - start.x) * t,
          start.y + (end.y - start.y) * t,
        );
        this.met[pin] = i;
      }
      at += span;
    });
    return cogSeat;
  }
}

/**
 * Angle of the cage which gives its length to the chain, and the links which are
 * left at the end of its travel: positive when the chain is too long.
 */
export function findCageAngle(
  links: number,
  wheelsAt: (cageAngle: number) => Wheels,
): { cageAngle: number; slack: number } {
  let forward = CAGE_FORWARD;
  let back = CAGE_BACK;
  const missing = (angle: number) => links - new Layout(wheelsAt(angle)).links;
  for (let i = 0; i < 34; i++) {
    const middle = (forward + back) / 2;
    if (missing(middle) > 0) forward = middle;
    else back = middle;
  }
  const cageAngle = (forward + back) / 2;
  const rest = missing(cageAngle);
  return { cageAngle, slack: Math.abs(rest) < 1e-3 ? 0 : rest };
}
