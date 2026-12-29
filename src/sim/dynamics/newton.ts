import { Contacts } from "./contacts.ts";
import { RING, type ChainState } from "./drivetrain.ts";
import { Joints } from "./joints.ts";
import { Links } from "./links.ts";
import type { Params } from "./params.ts";
import { rollingTorque, slopeTorque } from "../effort.ts";
import { Rider, aeroDrag, rollingDrag } from "./rider.ts";
import { Scheme } from "./scheme.ts";
import type { CyclicSystem } from "./solver.ts";

const MIXED_ITERATIONS = 14;
const PLAIN_ITERATIONS = 20;
/** A substep is cut in two this many times before the plain iterations */
const MAX_CUTS = 2;
const COARSE_ITERATIONS = 10;
/** Longest move of a pin in one iteration, m */
const MAX_MOVE = 2e-3;
const MAX_REST_MOVE = 5e-3;
/** Steps of the search of an equilibrium, s, and iterations for each */
const SHORTEST_REST = 1e-5;
const LONGEST_REST = 0.1;
const REST_ITERATIONS = 20;
/** The links and teeth get stiffer by this factor when the soft ones rest */
const STIFFENING = 10;
/** Above this correction the iterations diverge, m */
const DIVERGED = 1e3;
/** Turns the line search may take back */
const MAX_RETRIES = 6;
/** Smoothing of the acceleration of the bike, s */
const BIKE_SMOOTHING = 0.02;
/** Smoothing of the tensions which are shown, s */
const SHOWN_SMOOTHING = 0.004;
/** Nothing holds a rotor, or nothing can move it (kg m², N m) */
export const LIGHT = 1e-4;
export const HELD = 1e12;
/** No pin goes that fast, m/s */
const MAX_SPEED = 60;
/** A chain breaks above this tension, N, after this time, s */
export const BREAKING_LOAD = 8000;
const BREAKING_TIME = 0.05;
/** The angles are brought back above this one, to keep their precision */
const MAX_ANGLE = 2000 * Math.PI;

/** Search of an equilibrium: see ChainDynamics.relax */
export interface Relaxation {
  /** Pseudo time of the first step, s: the next ones grow */
  step: number;
  /** Linear systems allowed */
  iterations: number;
  /** Stiffness of the links and of the teeth at the beginning: 1 is the real one */
  softness: number;
  /** Torque on the sprocket, N m, or null when it is held like the crank */
  pull: number | null;
}

/**
 * Motion of the chain and of the wheels. Each substep is implicit: the new
 * positions balance the inertia (BDF2, second order), the gravity, the tensions
 * of the links, the forces of the teeth and the frictions. The links are far
 * too stiff for an explicit scheme: a wave runs through them in 10 µs.
 *
 * The Newton iterations have the tensions and the forces of the teeth as
 * unknowns (mixed), which finds in 1 to 3 iterations the rollers which land and
 * leave. When they fail, plain iterations with a line search start again, and
 * the next substep forgets the past, as BDF2 overshoots after a shock.
 *
 * The first rotor is the crank. The classes below add what is special to their
 * other rotors: those of a fixed gear, and those of a bike with derailleurs.
 */
export abstract class ChainDynamics<D extends ChainState = ChainState> {
  readonly drivetrain: D;
  readonly rider: Rider;
  /** Cheaper and more damped, for a chain hanging far too loose */
  coarse = false;
  /** Linear systems solved since the beginning */
  iterations = 0;
  /** Speed of the fastest pin, m/s */
  fastestPin = 0;
  /** Tensions without the shocks shorter than a few ms, N */
  readonly shownTension: Float64Array;

  protected readonly p: Params;
  /** Softer links and teeth, for the search of an equilibrium */
  private readonly soft: Params;
  protected readonly system: CyclicSystem;
  private readonly links: Links;
  private readonly joints: Joints;
  protected readonly contacts: Contacts;
  protected readonly scheme = new Scheme();
  /** Other forces on the pins of a coarse chain, N: x, y */
  protected pushed: Float64Array | null = null;
  /** The rotor of the rear wheel */
  private readonly rear: number;
  /** Of each rotor, kg m² */
  private readonly inertias: Float64Array;
  /** Time spent above the strength of a chain, s */
  private overload = 0;
  /** The past is smooth: BDF2 and the predictor may use it */
  protected smooth = false;
  /** The rear wheel is stopped, held by the rolling resistance or the brakes */
  private stopped = false;
  /** Torque of the rolling resistance and of the brakes, N m */
  private rolling = 0;
  /** Of the bike, felt by the chain which moves with it, m/s² */
  private bikeAcceleration = 0;
  /** Last direction of the line search */
  private readonly direction: Float64Array;
  private readonly turn: Float64Array;
  private readonly extra: Float64Array;
  private readonly extraRotors: Float64Array;
  /** Rotors at rest: torque and stiffness, N m */
  protected readonly restTorque: Float64Array;
  protected readonly restStiffness: Float64Array;

  constructor(
    drivetrain: D,
    rider: Rider,
    p: Params,
    system: CyclicSystem,
    inertias: readonly number[],
    rear: number,
  ) {
    const { n } = drivetrain;
    this.drivetrain = drivetrain;
    this.rider = rider;
    this.p = p;
    this.soft = { ...p };
    this.system = system;
    this.rear = rear;
    this.inertias = Float64Array.from(inertias);
    this.links = new Links(n);
    this.joints = new Joints(n);
    this.contacts = new Contacts(n);
    this.shownTension = new Float64Array(n);
    this.direction = new Float64Array(2 * n);
    this.extra = new Float64Array(2 * n);
    this.turn = new Float64Array(inertias.length);
    this.extraRotors = new Float64Array(inertias.length);
    this.restTorque = new Float64Array(inertias.length);
    this.restStiffness = new Float64Array(inertias.length);
  }

  /** Torque of the drivetrain on the rear wheel, N m */
  protected abstract wheelTorque(): number;

  /** Sets what holds the rotors during the search of an equilibrium */
  protected abstract holdRotors(h: number, pull: number | null): void;

  /** Before each step */
  protected prepare(): void {}

  /** Torques of the rotors which do not come from the chain */
  protected addRotors(): void {}

  /** Their values after the linear system. Returns how many appear or stop */
  protected acceptRotors(): number {
    return 0;
  }

  /** Duration of a substep, s */
  get h(): number {
    return this.coarse ? 2 * this.p.substep : this.p.substep;
  }

  /** Moves forward by one substep. Returns false if the state makes no sense */
  substep(rpm: number): boolean {
    const { drivetrain: d, rider, p, h } = this;
    rider.h = h;
    rider.follow(rpm, d.w);
    const before = d.w[this.rear];
    this.advance(0);
    rider.learn(d.w);
    const acceleration = ((before - d.w[this.rear]) / h) * p.wheelRadius;
    this.bikeAcceleration +=
      (acceleration - this.bikeAcceleration) * Math.min(1, h / BIKE_SMOOTHING);
    this.smoothTensions();
    this.wrapAngles();
    return this.isSane();
  }

  /**
   * One step, or two halves when the iterations do not find it: a state which
   * is not balanced would have huge tensions. cuts: times it was cut already.
   */
  private advance(cuts: number): void {
    const { drivetrain: d, scheme, p } = this;
    scheme.h = this.h / (1 << cuts);
    this.roll();
    this.prepare();
    d.rotateHistory();
    scheme.move(this.smooth && !this.coarse, p.pinMass);
    this.predict();
    const smooth = this.solveMixed();
    if (!smooth && cuts < MAX_CUTS && !this.coarse) {
      // Back to the present
      d.rotateHistory();
      d.rotateHistory();
      this.smooth = false;
      this.advance(cuts + 1);
      this.smooth = false;
      this.advance(cuts + 1);
      this.smooth = false;
      return;
    }
    if (!smooth) {
      this.predict();
      const iterations = this.coarse ? COARSE_ITERATIONS : PLAIN_ITERATIONS;
      this.solvePlain(p.tolerance, iterations, MAX_MOVE);
    }
    this.smooth = smooth;
    this.updateSpeeds();
    d.lastTension.set(d.tension);
    d.lastPush.set(d.push);
  }

  /** To call after a change of the positions or of the speeds */
  restart(): void {
    const { drivetrain: d, links, contacts, scheme, h, p } = this;
    d.findSeats();
    scheme.rest(h, p.pinMass);
    this.soft.linkStiffness = p.linkStiffness;
    this.soft.toothStiffness = p.toothStiffness;
    // Fills the lengths and the gaps
    this.assemble();
    links.adopt(d);
    contacts.adopt(d);
    d.jointFriction.fill(0);
    d.rollerFriction.fill(0);
    d.lastTension.set(d.tension);
    d.lastPush.set(d.push);
    this.shownTension.set(d.tension);
    d.q1.set(d.q);
    d.v1.set(d.v);
    d.a1.set(d.a);
    d.w1.set(d.w);
    d.length1.set(d.length);
    d.gap1.set(d.gap);
    this.smooth = false;
    this.overload = 0;
  }

  /**
   * Rolling resistance and brakes of the next substep: they stop the wheel when
   * they are strong enough for its speed, the slope and the torque of the chain.
   */
  private roll(): void {
    const { drivetrain: d, p, rider } = this;
    const { h } = this.scheme;
    const speed = d.w[this.rear];
    const slope = slopeTorque(p, rider.grade);
    const pushed = this.wheelTorque() + aeroDrag(p, speed) + slope;
    const stopping = -(p.wheelInertia * speed) / h - pushed;
    this.rolling = rollingDrag(p, stopping, rider.brakes);
    this.stopped = Math.abs(stopping) < rollingTorque(p) + rider.brakes;
  }

  /** At rest: the rider balances the chain, so that the crank does not move */
  hold(): void {
    this.rider.hold(-this.contacts.torqueOn(this.drivetrain, RING));
  }

  /** Forgets the motion */
  rest(): void {
    this.rider.rest();
    this.bikeAcceleration = 0;
    this.drivetrain.v.fill(0);
    this.drivetrain.w.fill(0);
    this.fastestPin = 0;
  }

  /**
   * Brings the chain towards its static equilibrium, without changing the
   * speeds: the pins flow along the forces with implicit steps, longer and
   * longer. A step which fails is done again, shorter: accepting it would let
   * rollers jump over the teeth. Returns false when the search is not finished.
   */
  relax({ step, iterations, softness, pull }: Relaxation): boolean {
    const { drivetrain: d, scheme, p, soft } = this;
    const end = this.iterations + iterations;
    let h = step;
    let softer = softness;
    while (this.iterations < end) {
      soft.linkStiffness = p.linkStiffness * softer;
      soft.toothStiffness = p.toothStiffness * softer;
      scheme.rest(h, p.pinMass);
      this.holdRotors(h, pull);
      d.findSeats();
      d.q1.set(d.q);
      d.a1.set(d.a);
      if (!this.solvePlain(1e-8, REST_ITERATIONS, MAX_REST_MOVE)) {
        d.q.set(d.q1);
        d.a.set(d.a1);
        h /= 4;
        if (h < SHORTEST_REST) return false;
        continue;
      }
      let moved = 0;
      for (let i = 0; i < d.q.length; i++) {
        moved = Math.max(moved, Math.abs(d.q[i] - d.q1[i]));
      }
      if (h >= LONGEST_REST && moved < (softer < 1 ? 1e-5 : 1e-7)) {
        if (softer === 1) return true;
        softer = Math.min(1, softer * STIFFENING);
        h = LONGEST_REST;
      }
      h = Math.min(LONGEST_REST, 2 * h);
    }
    return false;
  }

  /** Where the substep starts to search, from the speeds */
  private predict(): void {
    const { smooth } = this;
    const { h } = this.scheme;
    const { q, q1, v1, v2, a, a1, w1, w2 } = this.drivetrain;
    const bend = smooth ? h / 2 : 0;
    for (let i = 0; i < q.length; i++) {
      q[i] = q1[i] + h * v1[i] + bend * (v1[i] - v2[i]);
    }
    for (let r = 0; r < a.length; r++) {
      a[r] = a1[r] + h * w1[r] + bend * (w1[r] - w2[r]);
    }
    if (this.stopped) a[this.rear] = a1[this.rear];
    this.drivetrain.findSeats();
  }

  /** Newton with the forces as unknowns. Returns false when it fails */
  private solveMixed(): boolean {
    const { drivetrain: d, system, links, contacts, joints, scheme } = this;
    const tolerance = this.coarse ? 10 * this.p.tolerance : this.p.tolerance;
    const { pins, rotors } = system;
    scheme.mixed = true;
    for (let k = 0; k < MIXED_ITERATIONS; k++) {
      this.assemble();
      system.solve();
      this.iterations++;
      const largest = largestOf(pins);
      const changes =
        links.accept(d, pins) +
        contacts.accept(d, pins, rotors) +
        this.acceptRotors();
      joints.accept(d, pins, links.along);
      this.move(pins, rotors, Math.min(1, MAX_MOVE / largest));
      if (!(largest < DIVERGED)) return false;
      if (
        largest < tolerance ||
        (changes === 0 && largest < this.p.settledTolerance)
      ) {
        links.publish(d);
        contacts.publish(d);
        return true;
      }
    }
    return false;
  }

  /**
   * Newton with a line search: a step which goes beyond the balance of the
   * forces along its direction is shortened, and the rollers and links met on
   * the way are known to the next one.
   */
  private solvePlain(
    tolerance: number,
    iterations: number,
    limit: number,
  ): boolean {
    const { drivetrain: d, system, links, contacts, joints, scheme } = this;
    const { direction, turn, extra, extraRotors } = this;
    const { pins, rotors } = system;
    scheme.mixed = false;
    links.expected.fill(0);
    contacts.expected.fill(0);
    let slope = 0;
    let taken = 0;
    let retries = 0;
    let largest = Infinity;
    for (let k = 1; ; k++) {
      this.assemble();
      this.iterations++;
      if (slope > 0 && retries < MAX_RETRIES && k < iterations) {
        const now = dot(pins, direction) + dot(rotors, turn);
        if (now < -0.5 * slope) {
          links.expectWorking(d);
          contacts.expectTouching();
          const back = Math.max(0.1, Math.min(0.7, slope / (slope - now)));
          this.move(direction, turn, taken * (back - 1));
          taken *= back;
          retries++;
          continue;
        }
      }
      direction.set(pins);
      turn.set(rotors);
      for (let i = 0; i < pins.length; i++) pins[i] += extra[i];
      for (let r = 0; r < rotors.length; r++) rotors[r] += extraRotors[r];
      links.expected.fill(0);
      contacts.expected.fill(0);
      links.adopt(d);
      contacts.adopt(d);
      system.solve();
      links.accept(d, pins);
      if (!scheme.still) joints.accept(d, pins, links.along);
      contacts.accept(d, pins, rotors);
      this.acceptRotors();
      slope = dot(pins, direction) + dot(rotors, turn);
      direction.set(pins);
      turn.set(rotors);
      largest = largestOf(pins);
      taken = Math.min(1, limit / largest);
      retries = 0;
      this.move(direction, turn, taken);
      if (largest < tolerance || k >= iterations || !(largest < DIVERGED)) {
        break;
      }
    }
    if (largest < 1e-5) {
      links.publish(d);
      contacts.publish(d);
    } else {
      links.adopt(d);
      contacts.adopt(d);
    }
    return largest < tolerance;
  }

  private move(pins: Float64Array, rotors: Float64Array, by: number): void {
    const { q, a } = this.drivetrain;
    for (let i = 0; i < q.length; i++) q[i] += by * pins[i];
    for (let r = 0; r < a.length; r++) a[r] += by * rotors[r];
  }

  /** Linear system of a Newton iteration, at the current positions */
  private assemble(): void {
    const { drivetrain: d, system, links, joints, contacts, scheme, p } = this;
    const { extra, extraRotors } = this;
    extra.fill(0);
    extraRotors.fill(0);
    system.next.fill(0);
    system.skip.fill(0);
    system.border.fill(0);
    d.placeHubs();
    if (scheme.still) this.addRest();
    else this.addMotion();
    this.addRotors();
    const stiff = scheme.still ? this.soft : p;
    links.add(d, system, scheme, stiff, extra);
    if (!scheme.still) joints.add(d, system, scheme, p, links.along);
    contacts.add(d, system, scheme, stiff, extra, extraRotors);
  }

  /** Inertia, gravity and air on the pins, legs and road on the rotors */
  private addMotion(): void {
    const { system, scheme, p, rider, pushed, bikeAcceleration } = this;
    const { inertias } = this;
    const { n, v, v1, v2, w, w1, w2, gx, gy } = this.drivetrain;
    const { pins, diagonal, rotors, rotorDiagonal } = system;
    const { now, last, before, inertia } = scheme;
    const { pinMass, airDrag } = p;
    // The chain is left behind when the bike accelerates
    const felt = bikeAcceleration / p.gravity;
    const fx = pinMass * (gx + felt * gy);
    const fy = pinMass * (gy - felt * gx);
    this.updateSpeeds();
    for (let i = 0; i < 2 * n; i++) {
      const acceleration = now * v[i] + last * v1[i] + before * v2[i];
      pins[i] = (i & 1 ? fy : fx) - pinMass * acceleration - airDrag * v[i];
    }
    if (this.coarse && pushed) {
      for (let i = 0; i < 2 * n; i++) pins[i] += pushed[i];
    }
    for (let i = 0; i < n; i++) {
      diagonal[3 * i] = diagonal[3 * i + 2] = inertia + airDrag * now;
      diagonal[3 * i + 1] = 0;
    }
    for (let r = 0; r < w.length; r++) {
      const mass = inertias[r];
      rotors[r] = -mass * (now * w[r] + last * w1[r] + before * w2[r]);
      rotorDiagonal[r] = mass * now * now;
    }
    rotors[RING] += rider.push(w[RING]);
    if (!rider.saturated) rotorDiagonal[RING] += p.cadenceGain * now;
    rotors[this.rear] +=
      aeroDrag(p, w1[this.rear]) + this.rolling + slopeTorque(p, rider.grade);
    if (this.stopped) rotorDiagonal[this.rear] = HELD;
  }

  /** The pins flow with the forces, the rotors are held or free */
  private addRest(): void {
    const { system, scheme, p, restTorque, restStiffness } = this;
    const { n, q, q1, a, a1, gx, gy } = this.drivetrain;
    const { pins, diagonal, rotors, rotorDiagonal } = system;
    const { inertia } = scheme;
    for (let i = 0; i < 2 * n; i++) {
      pins[i] = p.pinMass * (i & 1 ? gy : gx) - inertia * (q[i] - q1[i]);
    }
    for (let i = 0; i < n; i++) {
      diagonal[3 * i] = diagonal[3 * i + 2] = inertia;
      diagonal[3 * i + 1] = 0;
    }
    for (let r = 0; r < a.length; r++) {
      rotors[r] = restTorque[r] - restStiffness[r] * (a[r] - a1[r]);
      rotorDiagonal[r] = restStiffness[r];
    }
  }

  private updateSpeeds(): void {
    const { q, q1, q2, v, a, a1, a2, w } = this.drivetrain;
    const { now, last, before } = this.scheme;
    for (let i = 0; i < q.length; i++) {
      v[i] = now * q[i] + last * q1[i] + before * q2[i];
    }
    for (let r = 0; r < w.length; r++) {
      w[r] = now * a[r] + last * a1[r] + before * a2[r];
    }
  }

  /** Also measures for how long the chain is overloaded */
  private smoothTensions(): void {
    const { shownTension, h } = this;
    const { n, tension } = this.drivetrain;
    const by = Math.min(1, h / SHOWN_SMOOTHING);
    let highest = 0;
    for (let i = 0; i < n; i++) {
      shownTension[i] += (tension[i] - shownTension[i]) * by;
      highest = Math.max(highest, shownTension[i]);
    }
    this.overload = highest > BREAKING_LOAD ? this.overload + h : 0;
  }

  protected wrapAngles(): void {
    const { a, a1, a2 } = this.drivetrain;
    for (let r = 0; r < a.length; r++) {
      if (Math.abs(a[r]) < MAX_ANGLE) continue;
      const turns = Math.sign(a[r]) * MAX_ANGLE;
      a[r] -= turns;
      a1[r] -= turns;
      a2[r] -= turns;
    }
  }

  private isSane(): boolean {
    const { q, v, a, w } = this.drivetrain;
    let sum = 0;
    let fastest = 0;
    for (let r = 0; r < a.length; r++) sum += a[r] + w[r];
    for (let i = 0; i < q.length; i++) {
      sum += q[i];
      fastest = Math.max(fastest, Math.abs(v[i]));
    }
    this.fastestPin = fastest;
    // A chain jammed on the tip of a tooth stays in overload
    const holds = this.overload < BREAKING_TIME;
    return Number.isFinite(sum) && fastest < MAX_SPEED && holds;
  }
}

function dot(a: Float64Array, b: Float64Array): number {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += a[i] * b[i];
  return sum;
}

function largestOf(a: Float64Array): number {
  let largest = 0;
  for (let i = 0; i < a.length; i++) {
    largest = Math.max(largest, Math.abs(a[i]));
  }
  return largest;
}
