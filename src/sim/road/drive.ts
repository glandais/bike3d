import type { BikeGeometry, Point } from "../../geometry.ts";
import { PITCH, pitchRadius } from "../chain.ts";
import { COG, NOWHERE, RING } from "../dynamics/drivetrain.ts";
import { Rider } from "../dynamics/rider.ts";
import { POWER_SMOOTHING, steadyWheel, type Effort } from "../effort.ts";
import type { DrivetrainPose } from "../pose.ts";
import { RoadDynamics } from "./dynamics.ts";
import { Lateral, type LateralGuides } from "./lateral.ts";
import {
  Layout,
  findCageAngle,
  tangent,
  type Circle,
  type Wheels,
} from "./layout.ts";
import {
  createMechanism,
  guideOf,
  moveMechanism,
  type Mechanism,
  type Vector,
} from "./mechanism.ts";
import { ROAD_PARAMS } from "./params.ts";
import type { RoadParts } from "./parts.ts";
import {
  CASSETTE_ZONE,
  COG_WALL,
  RINGS_ZONE,
  RING_WALL,
  RoadState,
} from "./state.ts";
import { Stack, align, type Gate } from "./stack.ts";
import { CAGE, WHEEL } from "./system.ts";

const FULL_TURN = 2 * Math.PI;
/** Inside of the front derailleur cage, from its middle, mm */
export const FRONT_CAGE = 4.2;
/** From the axle of the bottom bracket: how far back the front cage is */
export const FRONT_CAGE_X = 38;
/** Half of the length of the front cage which pushes the chain, mm */
const FRONT_CAGE_REACH = 12;
const RING_THICKNESS = 1.9;
/** Between the plates and the side of a tooth, mm */
const GAP = 0.05;
/** Part of the way to a sprocket from which the chain can catch it */
const CAUGHT = 0.85;
/**
 * Between the pitch circles of the guide pulley and of a caught cog, mm, seen
 * from the side: the cog is caught while the pulley is still beside it.
 */
const CLEARANCE = -1;
/** A climbing roller goes over the teeth before it reaches them, mm of chain */
const AHEAD = 9;
/** A tooth catches a roller which is closer than that, mm */
const CATCH = 4;

/** Time the simulation may be late, s; the rest is lost, as a slow motion */
const MAX_BACKLOG = 0.1;
/** Longest time simulated at once, s */
const MAX_STEP = 0.25;
/** Linear systems allowed by link and by simulated second: see DynamicChain */
const BUDGET = 9e5;
/** At least, for each frame: in slow motion it lasts longer than what it shows */
const LEAST_BUDGET = 60;
/** For each direction, 1/60 s: see warmUp */
const WARM_UP_FRAMES = 20;
/** Below this speed nothing moves, m/s and rad/s */
const STILL = 1e-3;
/** Load shown at 1, N: as on the track bike */
const FULL_LOAD = 2000;
/** Search of the equilibrium of a chain which is laid on the teeth */
const REST = { step: 2e-3, iterations: 600, softness: 0.025, pull: null };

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

const toward = (from: number, to: number, most: number): number =>
  from + Math.max(-most, Math.min(most, to - from));

/** The code is slow until it has been compiled: see dynamics/index.ts */
let warm = false;

/**
 * Drivetrain with derailleurs, simulated by the motion of each pin like the one
 * of the track bike: see RoadDynamics. The derailleurs push the chain sideways,
 * and it goes to the next sprocket where the teeth of both match: the links in
 * between hold on nothing, and the tension does the rest. Anywhere else the side
 * of the bigger sprockets stops it: it does not go through their teeth.
 *
 * Known limits:
 * - In the plane of the wheels the chain has no thickness: the runs may cross.
 * - The place where a tooth catches the chain is given by the shape of the
 *   sprockets, not by contacts on the ramps. The chain never falls beside them.
 * - The teeth of the pulleys follow the rollers instead of pushing them.
 */
export class RoadDrive {
  links = 0;
  /** Of the runs, N; the spring of the cage gives the lower one */
  upperTension = 0;
  lowerTension = 0;
  /** The cage cannot take all the chain, or has no more to give */
  slack = 0;
  /** rad/s, positive when going forward */
  crankSpeed = 0;
  /** Of the legs, over the last turns of the cranks, W */
  power = 0;
  /** Simulated time since the last reset, s */
  time = 0;
  /** Times the chain was laid again after an impossible state */
  recoveries = 0;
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
  mechanism!: Mechanism;
  /** The mechanics, in SI units */
  dynamics!: RoadDynamics;
  /** The wanted gear, as indexes from the smallest sprocket */
  ring = 0;
  cog = 0;

  private readonly params = { ...ROAD_PARAMS };
  private parts!: RoadParts;
  private key = "";
  private rider = new Rider(this.params);
  private state!: RoadState;
  private lateral!: Lateral;
  private guides!: LateralGuides;
  /** Of the rear derailleur, now and one substep before */
  private readonly derailleur = { z: 0, z1: 0, front: 0, front1: 0 };
  /** Rotations of the guide and tension pulleys */
  private readonly pulleys: [number, number] = [0, 0];
  /** Rotation of the stacks at the last search of a gate */
  private readonly searched = { rings: 0, cassette: 0 };
  /** Gear of the slack */
  private measured = "";
  /** Time not simulated yet, s */
  private late = 0;

  configure(
    g: BikeGeometry,
    parts: RoadParts,
    ring: number,
    cog: number,
  ): void {
    if (this.setup(g, parts, ring, cog)) this.reset();
  }

  /** Only sizes the parts; false when just the wanted gear may have changed */
  setup(g: BikeGeometry, parts: RoadParts, ring: number, cog: number): boolean {
    const key = JSON.stringify([g.bb, g.wheelRadius, parts]);
    this.ring = Math.min(ring, parts.chainrings.length - 1);
    this.cog = Math.min(cog, parts.cassette.length - 1);
    if (key === this.key) return false;
    this.key = key;
    this.parts = parts;
    const { params } = this;
    params.wheelRadius = g.wheelRadius / 1000;
    params.wheelInertia = params.mass * params.wheelRadius ** 2;
    this.links = chainLinks(g, parts);
    this.rings.setup(g.bb, align(parts.chainrings), this.links);
    this.cassette.setup(g.r, align(parts.cassette), this.links);
    this.adjust();
    this.build();
    return true;
  }

  /** B screw: set on the smallest chainring and the biggest cog */
  private adjust(): void {
    const { parts, rear } = this;
    const biggest = parts.cassette.length - 1;
    rear.z = parts.cassette[biggest].z;
    rear.cageAngle = -1.3;
    for (let i = 0; i < 6; i++) {
      this.mechanism = createMechanism(
        parts,
        rear.cageAngle,
        this.rings.center,
      );
      rear.cageAngle = this.restOn(0, biggest).cageAngle;
    }
  }

  private build(): void {
    const { links, rings, cassette, parts, mechanism, params } = this;
    const speed = this.pose.wheelSpeed;
    const { x, y } = rings.center;
    this.state = new RoadState(
      links,
      rings,
      cassette,
      parts,
      mechanism,
      params,
    );
    this.state.w[WHEEL] = -speed;
    this.dynamics = new RoadDynamics(
      this.state,
      this.rider,
      params,
      parts.cageLength / 1000,
    );
    this.lateral = new Lateral(links);
    const sprockets = [...parts.chainrings, ...parts.cassette];
    const half = parts.chain.width / 2 + GAP;
    this.guides = {
      wheels: Float64Array.from([...sprockets.map((s) => s.z / 1000), 0, 0]),
      cageX: (x - FRONT_CAGE_X) / 1000,
      cageZ: 0,
      cagePlay: parts.chainrings.length > 1 ? FRONT_CAGE / 1000 : Infinity,
      cageReach: FRONT_CAGE_REACH / 1000,
      cageY: y / 1000,
      ringClearance: (half + RING_THICKNESS / 2) / 1000,
      cogClearance: (half + parts.cogThickness / 2) / 1000,
      listening: false,
    };
    this.pose.pins = new Float64Array(3 * links);
    this.pose.load = new Float64Array(links);
  }

  /** Puts the chain on the wanted gear, with the speed of the bike */
  reset(): void {
    if (!warm) this.warmUp();
    this.time = this.late = 0;
    this.lay(this.ring, this.cog);
  }

  private warmUp(): void {
    warm = true;
    const { a, w } = this.state;
    const [angles, speeds] = [a.slice(), w.slice()];
    this.lay(this.ring, this.cog);
    for (const rpm of [90, -30]) {
      for (let i = 0; i < WARM_UP_FRAMES; i++) this.step(1 / 60, rpm);
    }
    this.dynamics.rest();
    this.state.a.set(angles);
    this.state.w.set(speeds);
    this.power = this.recoveries = 0;
  }

  get shifting(): boolean {
    return (
      this.rings.shifting ||
      this.cassette.shifting ||
      this.rings.newest !== this.ring ||
      this.cassette.newest !== this.cog
    );
  }

  /** The gear is too hard for the slope: the bike is stopped */
  get stalled(): boolean {
    return this.rider.stalled;
  }

  /** The chain touches the big chainring while on the small one */
  get rubbing(): boolean {
    return this.lateral.rubbing;
  }

  /** The gear which drives the bike */
  get ratio(): number {
    const { rings, cassette } = this;
    return (
      rings.sprockets[rings.newest].teeth /
      cassette.sprockets[cassette.oldest].teeth
    );
  }

  /** Something moves faster than the eye can see */
  get moving(): boolean {
    const { dynamics, state, derailleur, parts } = this;
    const { w } = state;
    return (
      dynamics.fastestPin > STILL ||
      Math.abs(w[RING]) + Math.abs(w[COG]) + Math.abs(w[WHEEL]) > STILL ||
      derailleur.front !== parts.chainrings[this.ring].z ||
      derailleur.z !== parts.cassette[this.leading()].z
    );
  }

  /** Puts the bike at the speed of a cadence, or where a power leads it */
  launch(effort: Effort): void {
    const { params, ratio } = this;
    const { w } = this.state;
    if (typeof effort === "number") {
      w[RING] = (-effort * FULL_TURN) / 60;
      w[WHEEL] = Math.min(0, w[RING] * ratio);
    } else {
      w[WHEEL] = -steadyWheel(effort, params, ratio, true);
      const rests = this.rider.heed(effort, ratio, w[WHEEL], true) === 0;
      w[RING] = rests ? 0 : w[WHEEL] / ratio;
    }
    this.roll();
    this.power = 0;
    this.publish();
  }

  /** dt in seconds */
  step(dt: number, effort: Effort): void {
    if (!(dt > 0)) return;
    // The chain only shifts when it turns: a stopped rider does it by hand
    if (this.rider.brakes > 0 && this.shifting) this.lay(this.ring, this.cog);
    const { dynamics } = this;
    this.late = Math.min(this.late + dt, MAX_STEP);
    const budget = Math.max(LEAST_BUDGET, (BUDGET * dt) / this.links);
    const end = dynamics.iterations + budget;
    // The rounding of the sum of the steps must not skip a substep
    while (this.late >= dynamics.h - 1e-12) {
      this.substep(effort);
      this.late -= dynamics.h;
      this.time += dynamics.h;
      if (dynamics.iterations > end) {
        this.late = Math.min(this.late, MAX_BACKLOG);
        break;
      }
    }
    if (!this.isAround(this.rings) || !this.isAround(this.cassette)) {
      this.recover();
    }
    this.publish();
  }

  private substep(effort: Effort): void {
    const { dynamics, state, lateral, params, rider } = this;
    const { h } = dynamics;
    const rpm = rider.heed(effort, this.ratio, state.w[WHEEL], true);
    this.moveDerailleurs(h);
    lateral.step(state, this.guides, params.pinMass, h);
    this.slant();
    if (!dynamics.substep(rpm)) {
      this.recover();
      return;
    }
    this.release();
    this.shift();
    this.turnPulleys(h);
    const power = rider.torque * state.w[RING];
    this.power += (power - this.power) * (h / POWER_SMOOTHING);
  }

  /**
   * Cog in front of which the rear derailleur goes: the next one. Farther, the
   * few links between its pulley and the cassette would bend too much.
   */
  private leading(): number {
    return toward(this.cassette.newest, this.cog, 1);
  }

  private moveDerailleurs(h: number): void {
    const { derailleur, parts } = this;
    const { chainrings, cassette, rearSpeed, frontSpeed } = parts;
    derailleur.z1 = derailleur.z;
    derailleur.front1 = derailleur.front;
    const { z } = cassette[this.leading()];
    derailleur.z = toward(derailleur.z, z, rearSpeed * h);
    const front = chainrings[this.ring].z;
    derailleur.front = toward(derailleur.front, front, frontSpeed * h);
    this.placeDerailleurs();
  }

  private placeDerailleurs(): void {
    const { derailleur, state, guides, rings, mechanism } = this;
    const { axle } = moveMechanism(mechanism, derailleur.z);
    state.axleX = axle.x / 1000;
    state.axleY = axle.y / 1000;
    guides.wheels[state.guide] = derailleur.z / 1000;
    guides.wheels[state.tensioner] = derailleur.z / 1000;
    guides.cageZ = derailleur.front / 1000;
    // The chain touches the big chainring to climb on it
    guides.listening = this.ring === 0 && rings.newest === 0 && !rings.shifting;
  }

  /** The links which go sideways are shorter, seen from the side */
  private slant(): void {
    const { longest, shortest, n } = this.state;
    const { z } = this.lateral;
    const { pitch, jointPlay } = this.params;
    for (let i = 0; i < n; i++) {
      const by = z[i + 1 === n ? 0 : i + 1] - z[i];
      // The pins and bushings which have a play are those of the outer links
      const play = i % 2 ? jointPlay : 0;
      const length = Math.sqrt(pitch * pitch - by * by);
      longest[i] = length + play;
      shortest[i] = length - play;
    }
  }

  /** The links have left a sprocket, or are back on the previous one */
  private release(): void {
    for (const stack of [this.rings, this.cassette]) {
      const { passages } = stack;
      if (passages.length) this.slipOff(stack);
      // The links in between are away from both sprockets when the next one is
      while (passages.length) {
        const { pin, links } = passages[0];
        const first = (pin - links + this.links) % this.links;
        if (this.hasLeft(stack, pin) <= 0 || this.hasLeft(stack, first) <= 0) {
          break;
        }
        stack.leaveOldest();
      }
      while (
        passages.length &&
        this.hasLeft(stack, passages[passages.length - 1].pin) < 0
      ) {
        stack.goBack();
      }
    }
  }

  /**
   * The links which fall on a smaller sprocket pull the last roller on the big
   * one sideways. It slips beside its tooth as soon as the chain does not press
   * it there any more: otherwise it would be stuck, and go around with it.
   */
  private slipOff(stack: Stack): void {
    const { state, links } = this;
    const { q, wheel } = state;
    const [passage, following] = stack.passages;
    const next = following ? following.from : stack.newest;
    const { pin } = passage;
    if (next > passage.from || wheel[pin] === NOWHERE) return;
    const x = q[2 * pin];
    const y = q[2 * pin + 1];
    const [rx, ry] = [x - stack.center.x / 1000, y - stack.center.y / 1000];
    let outwards = 0;
    for (const other of [(pin + 1) % links, (pin + links - 1) % links]) {
      const [dx, dy] = [q[2 * other] - x, q[2 * other + 1] - y];
      outwards += (dx * rx + dy * ry) / Math.hypot(dx, dy);
    }
    if (outwards <= 0) return;
    passage.pin = (pin + 1) % links;
    passage.links++;
  }

  /** 1: a pin is after the stack, -1: before it, 0: on it */
  private hasLeft(stack: Stack, pin: number): number {
    const { state } = this;
    if (state.wheel[pin] !== NOWHERE) return 0;
    const onRings = stack === this.rings;
    // The chain leaves the chainrings below, and the cassette above
    const above = 1000 * state.q[2 * pin + 1] > stack.center.y;
    return above === onRings ? -1 : 1;
  }

  /** The chain climbs or falls when a derailleur pushes it and a gate passes */
  private shift(): void {
    const { rings, cassette, parts, state, searched, derailleur } = this;
    const { a } = state;
    this.search(
      rings,
      parts.chainrings,
      this.ring,
      derailleur.front,
      a[RING],
      searched.rings,
    );
    this.search(
      cassette,
      parts.cassette,
      this.cog,
      derailleur.z,
      a[COG],
      searched.cassette,
    );
    searched.rings = a[RING];
    searched.cassette = a[COG];
  }

  /** z: of the derailleur; now, before: rotations of the stack */
  private search(
    stack: Stack,
    wheels: RoadParts["cassette"],
    wanted: number,
    z: number,
    now: number,
    before: number,
  ): void {
    const { newest } = stack;
    stack.climbing = -1;
    if (newest === wanted || !(now < before)) return;
    const next = newest + Math.sign(wanted - newest);
    const reached =
      (z - wheels[newest].z) / (wheels[next].z - wheels[newest].z);
    if (reached < CAUGHT) return;
    // The cage turns first, while the chain leaves the last cog
    if (
      stack === this.cassette &&
      stack.shifting &&
      !this.clears(wheels[next].teeth)
    ) {
      return;
    }
    const entry = this.entry(stack);
    const gate = stack.gateAt(next, entry, now, before);
    if (gate && this.engage(stack, next, gate, now)) return;
    if (next > newest) this.approach(stack, next, entry, now);
  }

  /** Finds the roller which is about to climb, and leads it over the teeth */
  private approach(
    stack: Stack,
    next: number,
    entry: number,
    now: number,
  ): void {
    const { state, links } = this;
    const from = pitchRadius(stack.sprockets[stack.newest].teeth);
    const to = pitchRadius(stack.sprockets[next].teeth);
    const wall = 1000 * (stack === this.rings ? RING_WALL : COG_WALL);
    const beside = Math.sqrt((to + wall) ** 2 - from ** 2);
    // Turn before the gate at which the roller reaches the height of the teeth
    const tangentLength = Math.sqrt(to ** 2 - from ** 2);
    const ahead = (beside + AHEAD - tangentLength) / from;
    const gate = stack.gateAt(next, entry, now - ahead, now);
    if (!gate) return;
    // The roller which will be on the last seat of the smaller sprocket
    const position = gate.ahead + now - entry;
    const turned = position - FULL_TURN * Math.round(position / FULL_TURN);
    const x = stack.center.x + from * Math.cos(entry);
    const y = stack.center.y + from * Math.sin(entry);
    // Along the arriving run, or on the teeth
    const back = Math.max(0, turned) * from;
    const at: Point = {
      x: x - back * Math.sin(entry),
      y: y + back * Math.cos(entry),
    };
    if (turned < 0) {
      at.x = stack.center.x + from * Math.cos(entry + turned);
      at.y = stack.center.y + from * Math.sin(entry + turned);
    }
    const pin = this.nearest(at);
    const { q } = state;
    const [dx, dy] = [1000 * q[2 * pin] - at.x, 1000 * q[2 * pin + 1] - at.y];
    if (Math.hypot(dx, dy) > CATCH) return;
    stack.climbing = (pin - gate.links + links) % links;
    stack.target = next;
  }

  /** The nearest pin of a point */
  private nearest({ x, y }: Point): number {
    const { q, n } = this.state;
    let best = 0;
    let least = Infinity;
    for (let i = 0; i < n; i++) {
      const dx = 1000 * q[2 * i] - x;
      const dy = 1000 * q[2 * i + 1] - y;
      const square = dx * dx + dy * dy;
      if (square >= least) continue;
      least = square;
      best = i;
    }
    return best;
  }

  /** Angle where the links arrive on a stack */
  private entry(stack: Stack): number {
    const { rings, cassette, state } = this;
    const on = (s: Stack, sprocket: number): Circle => ({
      ...s.center,
      teeth: s.sprockets[sprocket].teeth,
      turn: -1,
    });
    if (stack === rings) {
      const cog = on(cassette, cassette.oldest);
      return tangent(cog, on(rings, rings.newest)).endAngle;
    }
    const teeth = this.parts.pulleyTeeth[0];
    const guide: Circle = { ...state.center(state.guide), teeth, turn: 1 };
    return tangent(guide, on(cassette, cassette.newest)).endAngle;
  }

  /** The teeth of both sprockets are in front of two rollers */
  private engage(
    stack: Stack,
    next: number,
    gate: Gate,
    rotation: number,
  ): boolean {
    const { state, links } = this;
    const seat = (sprocket: number, angle: number): Point => {
      const radius = pitchRadius(stack.sprockets[sprocket].teeth);
      return {
        x: stack.center.x + radius * Math.cos(angle + rotation),
        y: stack.center.y + radius * Math.sin(angle + rotation),
      };
    };
    const { q } = state;
    const distance = (pin: number, { x, y }: Point) =>
      Math.hypot(1000 * q[2 * pin] - x, 1000 * q[2 * pin + 1] - y);
    const last = seat(stack.newest, gate.ahead);
    const pin = this.nearest(last);
    if (distance(pin, last) > CATCH) return false;
    const first = (pin - gate.links + links) % links;
    // A roller falls on a smaller sprocket, but a bigger one has to catch it
    const climbs = next > stack.newest;
    if (climbs && distance(first, seat(next, gate.behind)) > CATCH) {
      return false;
    }
    if (!stack.pass(next, pin, gate.links)) return false;
    state.findSeats();
    for (let i = -4; i <= gate.links; i++) {
      state.forgetGap((first + i + links) % links);
    }
    return true;
  }

  /** The guide pulley has room below a cog, before the cage has turned */
  private clears(teeth: number): boolean {
    const { state, parts } = this;
    const { x, y } = state.center(state.guide);
    const radii = pitchRadius(teeth) + pitchRadius(parts.pulleyTeeth[0]);
    return Math.hypot(x, y) - radii > CLEARANCE;
  }

  /** The teeth of the pulleys follow the rollers */
  private turnPulleys(h: number): void {
    const { state, pulleys, parts } = this;
    const { wheel, push, q, v, hub, hubTurn, w } = state;
    for (let k = 0; k < 2; k++) {
      const at = state.guide + k;
      let best = -1;
      for (let i = 0; i < state.n; i++) {
        if (wheel[i] !== at || !(push[i] > 0)) continue;
        if (best < 0 || push[i] > push[best]) best = i;
      }
      if (best < 0) continue;
      const x = q[2 * best] - hub[2 * at];
      const y = q[2 * best + 1] - hub[2 * at + 1];
      const vx = v[2 * best] - hubTurn[2 * at] * w[CAGE];
      const vy = v[2 * best + 1] - hubTurn[2 * at + 1] * w[CAGE];
      const step = FULL_TURN / parts.pulleyTeeth[k];
      const turned = pulleys[k] + ((x * vy - y * vx) / (x * x + y * y)) * h;
      const off = Math.atan2(y, x) - turned;
      pulleys[k] = turned + off - step * Math.round(off / step);
    }
  }

  /** The circles of a gear, for a direction of the cage */
  private wheelsOn(ring: number, cog: number, cageAngle: number): Wheels {
    const { rings, cassette, parts, mechanism, rear } = this;
    const { axle } = moveMechanism(mechanism, rear.z);
    const guide = guideOf(mechanism, axle, cageAngle);
    const [guideTeeth, tensionTeeth] = parts.pulleyTeeth;
    return {
      ring: { ...rings.center, teeth: rings.sprockets[ring].teeth, turn: -1 },
      tension: {
        x: guide.x + parts.cageLength * Math.cos(cageAngle),
        y: guide.y + parts.cageLength * Math.sin(cageAngle),
        teeth: tensionTeeth,
        turn: -1,
      },
      guide: { ...guide, teeth: guideTeeth, turn: 1 },
      cog: {
        ...cassette.center,
        teeth: cassette.sprockets[cog].teeth,
        turn: -1,
      },
    };
  }

  private restOn(ring: number, cog: number) {
    // The plays make the chain longer when it is pulled
    const { pitch, jointPlay } = this.params;
    const links = this.links * (1 + jointPlay / (2 * pitch));
    return findCageAngle(links, (angle) => this.wheelsOn(ring, cog, angle));
  }

  /** Puts the chain on a gear, at its equilibrium; the wheels keep their speed */
  private lay(ring: number, cog: number): void {
    const { rings, cassette, parts, rear, state, dynamics, lateral } = this;
    const { derailleur, params } = this;
    rings.put(ring);
    cassette.put(cog);
    rear.z = derailleur.z = derailleur.z1 = parts.cassette[cog].z;
    derailleur.front = derailleur.front1 = parts.chainrings[ring].z;
    const { cageAngle } = this.restOn(ring, cog);
    const layout = new Layout(this.wheelsOn(ring, cog, cageAngle));
    const { a, q, zone, tension } = state;
    const seat = layout.place(
      this.links,
      a[RING] + rings.sprockets[ring].offset,
      (pin, x, y) => {
        q[2 * pin] = x / 1000;
        q[2 * pin + 1] = y / 1000;
      },
    );
    // Chainring, tension, guide, cog: the zones start from the cassette
    layout.met.forEach((circle, pin) => (zone[pin] = (circle + 1) % 4));
    // The cassette turns as little as possible
    const step = FULL_TURN / cassette.sprockets[cog].teeth;
    const turn = seat - cassette.sprockets[cog].offset - a[COG];
    a[COG] += turn - step * Math.round(turn / step);
    a[CAGE] = cageAngle;
    this.placeDerailleurs();
    state.findSeats();
    tension.fill(20);
    lateral.reset(state, this.guides, params.pinMass);
    this.slant();
    dynamics.relax(REST);
    this.roll();
    this.searched.rings = a[RING];
    this.searched.cassette = a[COG];
    this.publish();
  }

  /** Gives the chain the speed of the wheel, or of the crank when it is faster */
  private roll(): void {
    const { state, dynamics, rings, cassette } = this;
    const { n, q, v, w } = state;
    const ring = rings.sprockets[rings.newest].teeth;
    const cog = cassette.sprockets[cassette.newest].teeth;
    const engaged = w[RING] < 0;
    if (engaged) w[RING] = (w[WHEEL] * cog) / ring;
    w[COG] = (w[RING] * ring) / cog;
    w[CAGE] = 0;
    const speed = (-w[RING] * ring * PITCH) / 1000 / FULL_TURN;
    for (let i = 0; i < n; i++) {
      const p = i === 0 ? n - 1 : i - 1;
      const j = i + 1 === n ? 0 : i + 1;
      const x = q[2 * j] - q[2 * p];
      const y = q[2 * j + 1] - q[2 * p + 1];
      const length = Math.hypot(x, y) || 1;
      v[2 * i] = (x / length) * speed;
      v[2 * i + 1] = (y / length) * speed;
    }
    this.rider.start(w[RING]);
    dynamics.restart();
    dynamics.engage();
    // The past is only drawn, between two substeps
    const { q1, a, a1 } = state;
    for (let i = 0; i < 2 * n; i++) q1[i] = q[i] - v[i] * dynamics.h;
    for (let r = 0; r < a.length; r++) a1[r] = a[r] - w[r] * dynamics.h;
  }

  /** The chain still goes around a stack */
  private isAround({ center }: Stack): boolean {
    const { n, q } = this.state;
    const [x0, y0] = [center.x / 1000, center.y / 1000];
    let turns = 0;
    for (let i = 0; i < n; i++) {
      const j = i + 1 === n ? 0 : i + 1;
      const from = q[2 * i + 1] - y0;
      const to = q[2 * j + 1] - y0;
      if (from < 0 === to < 0) continue;
      const x = q[2 * i] - (from * (q[2 * j] - q[2 * i])) / (to - from);
      if (x > x0) turns += to > from ? 1 : -1;
    }
    return turns === -1;
  }

  /** The state makes no sense any more: the chain is laid again */
  private recover(): void {
    const { state, dynamics } = this;
    const { a, w } = state;
    this.recoveries++;
    if (![...a, ...w].every(Number.isFinite)) {
      a.fill(0);
      dynamics.rest();
    }
    this.lay(this.rings.newest, this.cassette.newest);
  }

  /** Values of the interface, between the last two substeps */
  private publish(): void {
    const { pose, state, dynamics, lateral, derailleur, rear, pulleys } = this;
    const { n, q, q1, a, a1, w } = state;
    const t = Math.max(0, Math.min(1, this.late / dynamics.h));
    const between = (from: number, to: number) => from + t * (to - from);
    for (let i = 0; i < n; i++) {
      pose.pins[3 * i] = 1000 * between(q1[2 * i], q[2 * i]);
      pose.pins[3 * i + 1] = 1000 * between(q1[2 * i + 1], q[2 * i + 1]);
      pose.pins[3 * i + 2] = 1000 * between(lateral.z1[i], lateral.z[i]);
    }
    pose.crank = between(a1[RING], a[RING]);
    pose.sprocket = between(a1[COG], a[COG]);
    pose.wheel = between(a1[WHEEL], a[WHEEL]);
    pose.wheelSpeed = -w[WHEEL];
    pose.pulleys = [...pulleys];
    this.crankSpeed = -w[RING];
    this.frontZ = between(derailleur.front1, derailleur.front);
    rear.z = between(derailleur.z1, derailleur.z);
    rear.cageAngle = between(a1[CAGE], a[CAGE]);
    const { mechanism, parts } = this;
    Object.assign(rear, moveMechanism(mechanism, rear.z));
    rear.guide = guideOf(mechanism, rear.axle, rear.cageAngle);
    rear.tension = {
      x: rear.guide.x + parts.cageLength * Math.cos(rear.cageAngle),
      y: rear.guide.y + parts.cageLength * Math.sin(rear.cageAngle),
    };
    this.measureSlack();
    this.publishTensions();
  }

  private measureSlack(): void {
    const { rings, cassette, rear, parts } = this;
    const gear = [this.key, rings.newest, cassette.newest].join();
    if (gear === this.measured) return;
    this.measured = gear;
    const { z } = rear;
    rear.z = parts.cassette[cassette.newest].z;
    this.slack = this.restOn(rings.newest, cassette.newest).slack;
    rear.z = z;
  }

  private publishTensions(): void {
    const { pose, state, dynamics } = this;
    const { n, wheel, zone } = state;
    const { shownTension } = dynamics;
    const sums = [0, 0];
    const counts = [0, 0];
    for (let i = 0; i < n; i++) {
      const t = shownTension[i];
      pose.load[i] =
        Math.sign(t) * Math.min(1, Math.sqrt(Math.abs(t) / FULL_LOAD));
      const j = i + 1 === n ? 0 : i + 1;
      if (wheel[i] !== NOWHERE || wheel[j] !== NOWHERE) continue;
      // The run after the cassette, or the one after the chainrings
      const run =
        zone[i] === CASSETTE_ZONE ? 0 : zone[i] === RINGS_ZONE ? 1 : 2;
      if (run === 2 || zone[i] !== zone[j]) continue;
      sums[run] += t;
      counts[run]++;
    }
    this.upperTension = counts[0] ? sums[0] / counts[0] : 0;
    this.lowerTension = counts[1] ? sums[1] / counts[1] : 0;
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
