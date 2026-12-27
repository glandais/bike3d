import type { ChainStatus } from "../chain.ts";
import { COG, RING, type Drivetrain } from "./drivetrain.ts";
import type { Params } from "./params.ts";
import type { ToothedWheel } from "./wheel.ts";

/** Sag above which the simulation is coarse, m: 5 links too many on most bikes */
const COARSE_SAG = 0.09;
/** Sag above which the chain is loose, as a part of the chainstay */
const LOOSE_SAG = 0.04;
/** Tension at rest above which the chain is too short, N */
const SHORT_TENSION = 1000;

export interface Fit {
  status: ChainStatus;
  /** Free length of the chain, m: negative when stretched */
  slack: number;
  /** Height by which a run hangs when the other one is straight, m */
  sag: number;
  coarse: boolean;
}

/** Mean length of a link which pulls, m */
const meanLink = (p: Params, wear: number): number =>
  p.pitch * (1 + wear) + p.jointPlay / 2;

/** Compares the chain with a belt around both wheels */
export function measureFit(
  { n, wheels }: Drivetrain,
  chainstay: number,
  p: Params,
  wear: number,
): Fit {
  const [ring, cog] = wheels;
  const link = meanLink(p, wear);
  const cos = ((cog.radius - ring.radius) * link) / (p.pitch * chainstay);
  const wrap = Math.acos(Math.max(-1, Math.min(1, cos)));
  const around =
    (ring.teeth * wrap) / Math.PI + cog.teeth * (1 - wrap / Math.PI);
  const slack = n * link - 2 * chainstay * Math.sin(wrap) - link * around;
  const sag = Math.sqrt((3 * chainstay * Math.max(0, slack)) / 8);
  let status: ChainStatus = "ok";
  if ((-slack / n) * p.linkStiffness > SHORT_TENSION) status = "short";
  else if (sag > LOOSE_SAG * chainstay) status = "loose";
  return { status, slack, sag, coarse: sag > COARSE_SAG };
}

/** Pin which is, or would be, on the seat 0 of the chainring */
export function pinOnFirstSeat(d: Drivetrain): number {
  const { n, q, a, chainstay, wheels } = d;
  let front = 0;
  for (let i = 1; i < n; i++) if (q[2 * i] > q[2 * front]) front = i;
  const angle = Math.atan2(q[2 * front + 1], q[2 * front] - chainstay);
  return front - Math.round((angle - a[RING]) / wheels[RING].step);
}

/** Puts a pin; k grows from the front to the top, like the seats */
type Place = (k: number, x: number, y: number) => void;
/** Length of the link between the pins k and k + 1 */
type LinkLength = (k: number) => number;

/**
 * Winds the chain from the angle of the crank: a roller in front of each seat,
 * one run straight, the other one hanging. Each link has its own length, so that
 * a worn chain rides higher on the teeth and nothing has to be squeezed in.
 * The sprocket turns as little as possible.
 * first: pin on the seat 0; lowerTight: the lower run is the straight one.
 */
export function layChain(
  d: Drivetrain,
  { slack, sag }: Fit,
  first: number,
  lowerTight: boolean,
): void {
  const { n, q, a, chainstay, longest } = d;
  // Written for a tight upper run, everything is mirrored for the other one
  const side = lowerTight ? -1 : 1;
  const crank = side * a[RING];
  const pin = (k: number) => (((side * k + first) % n) + n) % n;
  const place: Place = (k, x, y) => {
    const i = pin(k);
    q[2 * i] = x;
    q[2 * i + 1] = side * y;
  };
  const total = longest.reduce((sum, length) => sum + length, 0);
  const strain = Math.max(0, -slack) / total;
  const linkLength: LinkLength = (k) =>
    longest[pin(lowerTight ? k + 1 : k)] * (1 + strain);

  const [ring, cog] = d.wheels.map((wheel) => wrapLinks(wheel, d, strain));
  const seat =
    ({ radius, step, shift }: Wrap, angle: number, hub: number) =>
    (k: number): Point => {
      const at = angle + k * step + (pin(k) % 2 ? -side : side) * shift;
      return [hub + radius * Math.cos(at), radius * Math.sin(at)];
    };

  // The runs leave the wheels at these angles: wrap, and -wrap. The last roller
  // is the nearest one: the next would be inside the circle of the pins
  const wrap = Math.acos((cog.radius - ring.radius) / chainstay);
  const top = Math.round((wrap - crank) / ring.step);
  // An upper run which hangs lies on more teeth, down to its slope
  const slope = lowerTight ? (4 * sag) / chainstay : 0;
  const bottom = Math.round((-wrap - slope - crank) / ring.step);
  const onRing = seat(ring, crank, chainstay);
  const [topX, topY] = onRing(top);
  // Seats of the sprocket numbered like the pins: the straight run has a whole
  // number of links
  const straight = (chainstay * Math.sin(wrap)) / (total / n);
  let angle = wrap - cog.step * ((wrap - crank) / ring.step + straight);
  const rear = Math.round((wrap - angle) / cog.step);
  let run = 0;
  for (let k = top; k < rear; k++) run += linkLength(k);
  for (let k = 0; k < 20; k++) {
    const [x, y] = seat(cog, angle, 0)(rear);
    const error = run - Math.hypot(topX - x, topY - y);
    angle += error / cog.radius;
    if (Math.abs(error) < 1e-9) break;
  }
  const low = Math.round((2 * Math.PI - wrap + slope - angle) / cog.step);
  const onCog = seat(cog, angle, 0);

  for (let k = bottom; k <= top; k++) place(k, ...onRing(k));
  for (let k = rear; k <= low; k++) place(k, ...onCog(k));
  // Vertical, mirrored as well
  const g = Math.hypot(d.gx, d.gy);
  const up: Point = [-d.gx / g, (-d.gy / g) * side];
  hang(top, rear, onRing(top), onCog(rear), linkLength, up, place);
  hang(low, bottom + n, onCog(low), onRing(bottom), linkLength, up, place);

  const before = side * a[COG];
  angle += cog.step * Math.round((before - angle) / cog.step);
  a[COG] = side * angle;
}

/** Links pulled around a wheel, one for each tooth */
interface Wrap {
  /** Of the circle through the pins, m */
  radius: number;
  step: number;
  /** The even pins are ahead of their seats by this angle, the odd ones late */
  shift: number;
}

/** The inner and outer links of a worn chain have different lengths */
function wrapLinks({ step }: ToothedWheel, d: Drivetrain, strain: number) {
  const inner = d.longest[0] * (1 + strain);
  const outer = d.longest[1] * (1 + strain);
  let radius = (inner + outer) / (4 * Math.sin(step / 2));
  for (let k = 0; k < 4; k++) {
    const angle =
      Math.asin(inner / (2 * radius)) + Math.asin(outer / (2 * radius));
    radius *= angle / step;
  }
  const shift = step / 2 - Math.asin(inner / (2 * radius));
  return { radius, step, shift };
}

type Point = [number, number];

/** Links between 2 pins: a catenary, or a straight line when too short */
function hang(
  from: number,
  to: number,
  [x0, y0]: Point,
  [x1, y1]: Point,
  linkLength: LinkLength,
  [upX, upY]: Point,
  place: Place,
): void {
  let length = 0;
  for (let k = from; k < to; k++) length += linkLength(k);
  let along = 0;
  if (length <= Math.hypot(x1 - x0, y1 - y0) * (1 + 1e-7)) {
    for (let k = from + 1; k < to; k++) {
      along += linkLength(k - 1);
      const t = along / length;
      place(k, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t);
    }
    return;
  }
  // Horizontal and vertical distances
  const across = (x1 - x0) * upY - (y1 - y0) * upX;
  const rise = (x1 - x0) * upX + (y1 - y0) * upY;
  const width = Math.max(1e-3, Math.abs(across));
  // y = a cosh(x / a), and A = width / 2a is the root of sinh(A) = ratio A
  const ratio = Math.sqrt(length * length - rise * rise) / width;
  let A =
    ratio < 3
      ? Math.sqrt(6 * (ratio - 1))
      : Math.log(2 * ratio) + Math.log(Math.log(2 * ratio));
  for (let k = 0; k < 30; k++) {
    A -= (Math.sinh(A) - ratio * A) / (Math.cosh(A) - ratio);
  }
  const a = width / (2 * A);
  const lowest = width / 2 - a * Math.atanh(rise / length);
  const start = Math.sinh(-lowest / a);
  for (let k = from + 1; k < to; k++) {
    along += linkLength(k - 1);
    const t = Math.asinh(along / a + start);
    const h = Math.sign(across) * (lowest + a * t);
    const v = a * (Math.cosh(t) - Math.cosh(lowest / a));
    place(k, x0 + h * upY + v * upX, y0 - h * upX + v * upY);
  }
}

/**
 * Gives the pins the speeds of the wheels, like a belt, and speeds in between
 * along the runs. The rear wheel carries the bike: its speed never changes. The
 * crank follows it when they are engaged, unless the chain hangs between them.
 */
export function rollLikeBelt(d: Drivetrain, engaged: boolean): void {
  const { n, q, v, w, wheels, chainstay } = d;
  const [ring, cog] = wheels;
  if (engaged) w[RING] = (w[COG] * cog.teeth) / ring.teeth;
  const front = w[RING] * ring.radius;
  const rear = w[COG] * cog.radius;
  for (let i = 0; i < n; i++) {
    const p = i === 0 ? n - 1 : i - 1;
    const j = i + 1 === n ? 0 : i + 1;
    const x = q[2 * j] - q[2 * p];
    const y = q[2 * j + 1] - q[2 * p + 1];
    const l = Math.hypot(x, y) || 1;
    const part = partBetween(q[2 * i], ring, cog, chainstay);
    const speed = rear + (front - rear) * part;
    v[2 * i] = (x / l) * speed;
    v[2 * i + 1] = (y / l) * speed;
  }
}

/** 0 around the sprocket, 1 around the chainring, and in between on the runs */
export function partBetween(
  x: number,
  ring: ToothedWheel,
  cog: ToothedWheel,
  chainstay: number,
): number {
  const from = cog.radius;
  const to = Math.max(from + 1e-3, chainstay - ring.radius);
  return Math.max(0, Math.min(1, (x - from) / (to - from)));
}

/** Turns of the chain around a hub: 1, unless it has been thrown away */
export function windings(d: Drivetrain, hub: number): number {
  const { n, q } = d;
  let turns = 0;
  for (let i = 0; i < n; i++) {
    const j = i + 1 === n ? 0 : i + 1;
    const y0 = q[2 * i + 1];
    const y1 = q[2 * j + 1];
    if (y0 < 0 === y1 < 0) continue;
    const x = q[2 * i] - (y0 * (q[2 * j] - q[2 * i])) / (y1 - y0);
    if (x > hub) turns += y1 > y0 ? 1 : -1;
  }
  return turns;
}
