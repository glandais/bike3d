import type { Effort, PowerEffort } from "./effort.ts";

/** Roller chain pitch: half an inch, in mm */
export const PITCH = 12.7;

/** Distance between the centre plane of a track bike and its chain, in mm */
export const TRACK_CHAIN_LINE = 42;

/** Radius of the circle through the chain pins around a sprocket */
export const pitchRadius = (teeth: number): number =>
  PITCH / (2 * Math.sin(Math.PI / teeth));

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);

/**
 * Spots of the tire worn by the skids of a fixed gear: with always the same
 * foot forward, and with both.
 */
export function computeSkidPatches(
  chainring: number,
  sprocket: number,
): [number, number] {
  const divisor = gcd(chainring, sprocket);
  const patches = sprocket / divisor;
  return [patches, (chainring / divisor) % 2 ? patches * 2 : patches];
}

/**
 * loose: it hangs by more than 4% of the chainstay;
 * short: it cannot go around both wheels.
 */
export type ChainStatus = "ok" | "loose" | "short";

/** What the simulation of a fixed gear needs to know */
export interface ChainSetup {
  /** Teeth */
  chainring: number;
  /** Teeth */
  sprocket: number;
  /** Rear hub to bottom bracket, mm */
  chainstay: number;
  /** Bottom bracket below the rear hub, mm: gives the direction of gravity */
  bbDrop: number;
  links: number;
  /** Elongation of the chain: 0.01 is 1% */
  wear: number;
}

/**
 * Simulation of the chain of a fixed gear.
 * Drivetrain plane, in mm: origin on the rear hub, bottom bracket along +x,
 * y up (the plane is tilted by the bottom bracket drop on the bike).
 * Angles are trigonometric: they decrease when the bike goes forward.
 */
export interface ChainSimulator {
  /** Applies new dimensions; the chain is put back when it has to be */
  configure(setup: ChainSetup): void;
  /** Puts the chain back on the teeth, at rest */
  reset(): void;
  /** Rides at once at the speed to which a power leads */
  launch(effort: PowerEffort): void;
  /** Moves forward in time, dt in seconds of simulated time */
  step(dt: number, effort: Effort): void;
  /** x, y of the pins */
  readonly pins: Float64Array;
  /** A roller seat of the chainring is at this angle */
  readonly crankAngle: number;
  /** A roller seat of the sprocket is at this angle */
  readonly sprocketAngle: number;
  /** Angular speed of the rear wheel, rad/s, positive when going forward */
  readonly wheelSpeed: number;
  /** Same, of the cranks */
  readonly crankSpeed: number;
  /** Of the legs, W: negative when they hold back the bike */
  readonly power: number;
  /** The gear is too hard for the slope: the bike is stopped */
  readonly stalled: boolean;
  /**
   * Load of each link, from pin i to i + 1: -1 squeezed, 0 idle, 1 pulls with
   * 2000 N or more. It grows like the square root of the tension: 0.35 for the
   * 250 N of a quiet ride, 0.85 for a start with all the strength of the legs.
   */
  readonly load: Float64Array;
  readonly status: ChainStatus;
  /** Tensions of the upper and lower runs, N: averages far from the wheels */
  readonly upperTension: number;
  readonly lowerTension: number;
  /** Same runs: the one which pulls, and the other one, N */
  readonly tightTension: number;
  readonly slackTension: number;
  /** False when everything is at rest: step() may wait for a cadence */
  readonly moving: boolean;
  /** Simulated time since the last reset, s */
  readonly time: number;
  /** Values for the debug overlay */
  debugLines(): string[];
}
