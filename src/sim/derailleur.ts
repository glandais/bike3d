import type { BikeGeometry, Point } from "../geometry.ts";
import { PITCH, pitchRadius } from "./chain.ts";
import type { DrivetrainPose } from "./pose.ts";

export const CASSETTE = [11, 12, 13, 14, 15, 17, 19, 21, 23, 25, 28];
/** Lateral position of a cog, the smallest is the first */
export const cogZ = (gear: number): number => 59 - 3.7 * gear;
export const ROAD_CHAIN_LINE = 45;

export const PULLEY_TEETH = 11;
/** Relative to the rear axle */
export const GUIDE_PULLEY: Point = { x: 14, y: -80 };
const CAGE_LENGTH = 55;
/** Direction of the cage: chain stretched, then loose */
const CAGE_FORWARD = -0.35;
const CAGE_BACK = -3;

export const tensionPulley = (cageAngle: number): Point => ({
  x: GUIDE_PULLEY.x + CAGE_LENGTH * Math.cos(cageAngle),
  y: GUIDE_PULLEY.y + CAGE_LENGTH * Math.sin(cageAngle),
});

interface ChainWheel extends Point {
  teeth: number;
  z: number;
  /** 1: counterclockwise, -1: clockwise, seen from the drive side */
  turn: 1 | -1;
}

/** Where the chain gets on a wheel: position along the chain, and angle */
interface Entry {
  s: number;
  angle: number;
}

interface ChainPath {
  /** x, y, z, distance from the start */
  line: number[][];
  length: number;
  entries: Entry[];
}

const FULL_TURN = 2 * Math.PI;

/** Line of the pins of a chain going around the wheels, in order */
function chainPath(wheels: ChainWheel[]): ChainPath {
  const n = wheels.length;
  // Direction of the tangent line from each wheel to the next one
  const directions = wheels.map((a, i) => {
    const b = wheels[(i + 1) % n];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const k = a.turn * pitchRadius(a.teeth) - b.turn * pitchRadius(b.teeth);
    return Math.atan2(dy, dx) + Math.asin(k / Math.hypot(dx, dy));
  });
  const line: number[][] = [];
  const entries: Entry[] = [];
  let length = 0;
  const add = (x: number, y: number, z: number) => {
    const last = line.at(-1);
    if (last) length += Math.hypot(x - last[0], y - last[1], z - last[2]);
    line.push([x, y, z, length]);
  };
  wheels.forEach((w, i) => {
    const arrival = directions[(i + n - 1) % n];
    const turn = (w.turn * (directions[i] - arrival)) % FULL_TURN;
    const wrap = (turn + FULL_TURN) % FULL_TURN;
    const start = arrival - (w.turn * Math.PI) / 2;
    const steps = Math.max(2, Math.ceil(wrap / 0.03));
    for (let k = 0; k <= steps; k++) {
      const a = start + (w.turn * wrap * k) / steps;
      const r = pitchRadius(w.teeth);
      add(w.x + r * Math.cos(a), w.y + r * Math.sin(a), w.z);
      if (k === 0) entries.push({ s: length, angle: start });
    }
  });
  add(line[0][0], line[0][1], line[0][2]);
  return { line, length, entries };
}

/**
 * Drivetrain with a rear derailleur. Its spring keeps the chain tight, so its
 * motion is only given by the teeth. Pedaling backwards does not turn the wheel.
 */
export class DerailleurDrive {
  links = 0;
  cageAngle = 0;
  readonly pose: DrivetrainPose = {
    pins: new Float64Array(0),
    load: new Float64Array(0),
    crank: 0,
    sprocket: 0,
    wheel: 0,
    pulleys: [0, 0],
    wheelSpeed: 0,
  };
  private chainring = 0;
  private gear = 0;
  private path: ChainPath = { line: [], length: 0, entries: [] };

  configure(g: BikeGeometry, chainring: number, gear: number): void {
    this.chainring = chainring;
    this.gear = gear;
    const cog = CASSETTE[gear];
    const pathFor = (cageAngle: number) =>
      chainPath([
        { ...g.bb, teeth: chainring, z: ROAD_CHAIN_LINE, turn: -1 },
        {
          ...tensionPulley(cageAngle),
          teeth: PULLEY_TEETH,
          z: cogZ(gear),
          turn: -1,
        },
        { ...GUIDE_PULLEY, teeth: PULLEY_TEETH, z: cogZ(gear), turn: 1 },
        { ...g.r, teeth: cog, z: cogZ(gear), turn: -1 },
      ]);

    // Around both biggest sprockets without the derailleur, plus two links
    const biggest = CASSETTE[CASSETTE.length - 1];
    const span = Math.hypot(g.bb.x - g.r.x, g.bb.y - g.r.y) / PITCH;
    const around = (chainring - biggest) / FULL_TURN;
    this.links =
      2 *
      Math.ceil(
        (2 * span + (chainring + biggest) / 2 + around ** 2 / span + 2) / 2,
      );

    let forward = CAGE_FORWARD;
    let back = CAGE_BACK;
    for (let i = 0; i < 24; i++) {
      const middle = (forward + back) / 2;
      if (pathFor(middle).length < this.links * PITCH) forward = middle;
      else back = middle;
    }
    this.cageAngle = (forward + back) / 2;
    this.path = pathFor(this.cageAngle);

    const { pose } = this;
    if (pose.load.length !== this.links) {
      pose.pins = new Float64Array(3 * this.links);
      pose.load = new Float64Array(this.links);
    }
    this.place();
  }

  /** dt in seconds */
  step(dt: number, rpm: number): void {
    if (dt <= 0) return;
    const { pose } = this;
    const turned = ((rpm * FULL_TURN) / 60) * dt;
    pose.crank -= turned;
    const wheel = turned > 0 ? (turned * this.chainring) / this.cog : 0;
    pose.wheel -= wheel;
    pose.wheelSpeed = wheel / dt;
    this.place();
  }

  private get cog(): number {
    return CASSETTE[this.gear];
  }

  private place(): void {
    const { pose, path, links } = this;
    const { line, length } = path;
    const [ring, tension, guide, cog] = path.entries;
    const step = length / links;
    /** Position along the chain of a roller seated on the chainring */
    const phase =
      ring.s + ((ring.angle - pose.crank) * this.chainring * step) / FULL_TURN;
    const seat = (entry: Entry, teeth: number, turn: 1 | -1) =>
      entry.angle + (turn * (phase - entry.s) * FULL_TURN) / (teeth * step);
    pose.sprocket = seat(cog, this.cog, -1);
    pose.pulleys = [
      seat(guide, PULLEY_TEETH, 1),
      seat(tension, PULLEY_TEETH, -1),
    ];

    const first = ((phase % length) + length) % length;
    // The first pin after the start of the line
    const offset = first % step;
    const index = Math.round((first - offset) / step);
    let segment = 1;
    for (let k = 0; k < links; k++) {
      const s = offset + k * step;
      while (segment < line.length - 1 && line[segment][3] < s) segment++;
      const a = line[segment - 1];
      const b = line[segment];
      const t = b[3] > a[3] ? (s - a[3]) / (b[3] - a[3]) : 0;
      const pin = 3 * ((k - index + links) % links);
      for (let c = 0; c < 3; c++) pose.pins[pin + c] = a[c] + (b[c] - a[c]) * t;
    }
  }
}
