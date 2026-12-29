import { decimal, t } from "../../i18n/i18n.ts";
import type { ChainSetup, ChainSimulator, ChainStatus } from "../chain.ts";
import {
  POWER_SMOOTHING,
  steadyWheel,
  type Effort,
  type PowerEffort,
} from "../effort.ts";
import { COG, Drivetrain, RING } from "./drivetrain.ts";
import { BREAKING_LOAD, Dynamics } from "./dynamics.ts";
import { OverstretchedChain } from "./overstretched.ts";
import { DEFAULT_PARAMS, type Params } from "./params.ts";
import {
  layChain,
  measureFit,
  partBetween,
  pinOnFirstSeat,
  rollLikeBelt,
  windings,
  type Fit,
} from "./placement.ts";
import { Rider } from "./rider.ts";
import { Slide } from "./slide.ts";
import { createWheel } from "./wheel.ts";

/** Time the simulation may be late, s; the rest is lost, as a slow motion */
const MAX_BACKLOG = 0.1;
/** Longest time simulated at once, s */
const MAX_STEP = 0.25;
/**
 * Linear systems allowed by link and by simulated second: 4 ms for each 16.7 ms.
 * The shocks take more, and are caught up in the next frames.
 */
const BUDGET = 9e5;
/** For each direction, 1/60 s */
const WARM_UP_FRAMES = 20;
/** Above this change of length the chain is laid again: it would take long, m */
const BIG_CHANGE = 0.004;
/** Torque on the sprocket at rest, N m: less than the rolling resistance */
const REST_PULL = 0.3;
/** Below this speed nothing moves, m/s and rad/s */
const STILL = 1e-3;
/** The rider holds back the bike above this torque, N m */
const HOLDING_BACK = 5;
/** The upper run may be laid hanging by this height, m: more goes into the wheels */
const MAX_UPPER_SAG = 0.03;
/** Tension shown at load 1, N */
const FULL_LOAD = 2000;

/** Laying from scratch, for a static equilibrium */
const REST = { step: 2e-3, iterations: 4000, softness: 0.025 };
/** While riding: only enough to relax the links, the motion does the rest */
const RELAY = { step: 1e-3, iterations: 40, softness: 1 };

/**
 * The code is slow until the browser has compiled it: to call before the first
 * picture, instead of dropping frames after it.
 */
export function warmUp(setup: ChainSetup): void {
  const chain = new DynamicChain(setup);
  for (const rpm of [120, -120]) {
    for (let i = 0; i < WARM_UP_FRAMES; i++) chain.step(1 / 60, rpm);
  }
}

/**
 * Chain of a fixed gear, simulated by the motion of each pin: see Dynamics.
 *
 * Known limits:
 * - The links are rigid within the uncertainty of their stiffness; the frictions
 *   are estimates.
 * - Beyond about 90 mm of sag, the motion is plausible but not accurate. Well
 *   before, the chain skips under power, as a real one does.
 * - The runs do not touch a wheel between two pins, and the chain never falls
 *   sideways.
 * - A chain too short is a picture: see OverstretchedChain.
 * - The legs are too weak to reach 120 rpm with the biggest gears.
 * - The simulated rollers are slightly bigger than the drawn ones, which may
 *   show a gap of 0.2 mm.
 */
export class DynamicChain implements ChainSimulator {
  pins: Float64Array = new Float64Array(0);
  load: Float64Array = new Float64Array(0);
  crankAngle = 0;
  sprocketAngle = 0;
  wheelSpeed = 0;
  crankSpeed = 0;
  power = 0;
  upperTension = 0;
  lowerTension = 0;
  time = 0;
  /** Times the chain was laid again after an impossible state */
  recoveries = 0;
  /** The mechanics, in SI units */
  dynamics!: Dynamics;

  private readonly params: Params;
  private readonly rider: Rider;
  private setup!: ChainSetup;
  private fit!: Fit;
  private overstretched: OverstretchedChain | null = null;
  /** The chainstay, and the total wear of the links: the user moves them */
  private readonly chainstay = new Slide(0);
  private readonly wear = new Slide(0);
  /** Time not simulated yet, s */
  private late = 0;

  constructor(setup: ChainSetup, params: Partial<Params> = {}) {
    this.params = { ...DEFAULT_PARAMS, ...params };
    this.rider = new Rider(this.params);
    this.start(setup);
  }

  get stalled(): boolean {
    return this.rider.stalled;
  }

  /** Turns of the wheel for one turn of the cranks */
  private get ratio(): number {
    return this.setup.chainring / this.setup.sprocket;
  }

  get status(): ChainStatus {
    return this.fit.status;
  }

  /** Free length of the chain, mm: negative when stretched */
  get slack(): number {
    return this.fit.slack * 1000;
  }

  get tightTension(): number {
    return Math.max(this.upperTension, this.lowerTension);
  }

  get slackTension(): number {
    return Math.min(this.upperTension, this.lowerTension);
  }

  /** Something moves faster than the eye can see */
  get moving(): boolean {
    const { dynamics, chainstay, wear } = this;
    const { w } = dynamics.drivetrain;
    if (!chainstay.arrived || !wear.arrived) return true;
    const pins = this.overstretched ? 0 : dynamics.fastestPin;
    return pins > STILL || Math.abs(w[RING]) + Math.abs(w[COG]) > STILL;
  }

  configure(setup: ChainSetup): void {
    const old = this.setup;
    if (old.chainring !== setup.chainring || old.sprocket !== setup.sprocket) {
      this.start(setup);
      return;
    }
    const atRest = !this.moving;
    if (atRest) this.dynamics.rest();
    const first = pinOnFirstSeat(this.dynamics.drivetrain);
    const otherLinks = old.links !== setup.links;
    this.setup = { ...setup };
    if (otherLinks) this.resize();
    this.applySetup();
    const { chainstay, wear } = this;
    const change =
      Math.abs(chainstay.target - chainstay.value) +
      Math.abs(wear.target - wear.value);
    const isShort = this.status === "short";
    if (isShort || this.overstretched || otherLinks || change > BIG_CHANGE) {
      this.lay(first, atRest ? REST : RELAY);
    } else if (atRest && (change > 0 || old.bbDrop !== setup.bbDrop)) {
      this.lay(first, REST);
    }
    this.publish();
  }

  reset(): void {
    const { dynamics } = this;
    const { a } = dynamics.drivetrain;
    a.fill(Math.PI / 2);
    dynamics.rest();
    this.time = this.late = this.power = 0;
    this.lay(0, REST);
    this.publish();
  }

  launch(effort: PowerEffort): void {
    const { dynamics, rider, params, ratio } = this;
    const { drivetrain: d } = dynamics;
    const wheel = -steadyWheel(effort, params, ratio, false);
    d.w[COG] = wheel;
    rider.heed(effort, ratio, wheel, false);
    rider.start(wheel / ratio);
    rollLikeBelt(d, true);
    if (!this.overstretched) dynamics.restart();
    this.power = wheel ? effort.power : 0;
    this.publish();
  }

  step(dt: number, effort: Effort): void {
    if (!(dt > 0)) return;
    const { dynamics } = this;
    this.late = Math.min(this.late + dt, MAX_STEP);
    const links = this.setup.links;
    const end = dynamics.iterations + (BUDGET * dt) / links;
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
    const { drivetrain: d } = dynamics;
    if (
      !this.overstretched &&
      (windings(d, 0) !== 1 || windings(d, d.chainstay) !== 1)
    ) {
      this.recover();
    }
    this.publish();
  }

  debugLines(): string[] {
    const force = (v: number) => v.toFixed(0);
    const rpm = (-this.dynamics.drivetrain.w[RING] * 30) / Math.PI;
    return [
      t.debug.chain(this.status, decimal(this.slack, 2)),
      t.debug.upperRun(force(this.upperTension)),
      t.debug.lowerRun(force(this.lowerTension)),
      t.debug.crank(decimal(rpm, 1), decimal(-this.rider.torque, 1)),
      t.debug.simulated(decimal(this.time, 1)),
    ];
  }

  /** New teeth: nothing is kept */
  private start(setup: ChainSetup): void {
    this.setup = { ...setup };
    const wheels = [setup.chainring, setup.sprocket].map((teeth) =>
      createWheel(teeth, this.params),
    ) as Drivetrain["wheels"];
    this.dynamics = new Dynamics(
      new Drivetrain(setup.links, wheels),
      this.rider,
      this.params,
    );
    this.applySetup();
    this.reset();
  }

  /** Other number of links: only the wheels keep their motion */
  private resize(): void {
    const { a, w, wheels } = this.dynamics.drivetrain;
    const d = new Drivetrain(this.setup.links, wheels);
    d.a.set(a);
    d.w.set(w);
    this.dynamics = new Dynamics(d, this.rider, this.params);
  }

  private applySetup(): void {
    const { dynamics, params } = this;
    const { links, chainstay, bbDrop, wear } = this.setup;
    const { drivetrain: d } = dynamics;
    const { pitch, gravity } = params;
    this.chainstay.target = chainstay / 1000;
    this.wear.target = wear * links * pitch;
    const drop = Math.min(0.99, bbDrop / chainstay);
    d.gx = gravity * drop;
    d.gy = -gravity * Math.sqrt(1 - drop * drop);
    this.fit = measureFit(d, chainstay / 1000, params, wear);
    dynamics.coarse = this.fit.coarse;
    this.late = Math.min(this.late, dynamics.h);
  }

  /** Dimensions of this moment, on their way to those of the setup */
  private applyLengths(): void {
    const { drivetrain: d } = this.dynamics;
    const { pitch, jointPlay } = this.params;
    const { links } = this.setup;
    const wear = this.wear.value / (links * pitch);
    d.chainstay = this.chainstay.value;
    for (let i = 0; i < links; i++) {
      // The pins and the bushings wear in the outer links: the rollers of an
      // inner one stay at one pitch. The half link of an odd chain has both ends
      const isHalfLink = links % 2 === 1 && i === links - 1;
      const joints = isHalfLink ? 1 : i % 2 ? 2 : 0;
      d.longest[i] = pitch * (1 + joints * wear) + (joints * jointPlay) / 2;
      d.shortest[i] = pitch - (joints * jointPlay) / 2;
    }
  }

  /** Puts the chain on the teeth, with the speeds of the wheels */
  private lay(first: number, effort: typeof REST): void {
    const { dynamics, rider, fit } = this;
    const { drivetrain: d } = dynamics;
    this.chainstay.jump(this.chainstay.target);
    this.wear.jump(this.wear.target);
    this.applyLengths();
    if (fit.status === "short") {
      this.overstretched = new OverstretchedChain(d, first);
      this.overstretched.draw(d.a[RING]);
      return;
    }
    this.overstretched = null;
    const lowerTight = rider.torque > HOLDING_BACK && fit.sag < MAX_UPPER_SAG;
    layChain(d, fit, first, lowerTight);
    rollLikeBelt(d, fit.status === "ok");
    let pull = fit.slack < 0 ? 0 : null;
    if (effort === REST) pull = REST_PULL;
    dynamics.relax({ ...effort, pull });
    dynamics.restart();
    if (effort === REST) dynamics.hold();
  }

  private substep(effort: Effort): void {
    const { dynamics, rider } = this;
    const { drivetrain: d } = dynamics;
    this.move(rider.heed(effort, this.ratio, d.w[COG], false));
    const power = rider.torque * d.w[RING];
    this.power += (power - this.power) * (dynamics.h / POWER_SMOOTHING);
  }

  private move(rpm: number): void {
    const { overstretched, dynamics, rider, params } = this;
    if (overstretched) {
      overstretched.substep(rider, params, rpm, dynamics.h);
      return;
    }
    if (!this.chainstay.arrived || !this.wear.arrived) {
      this.chainstay.move(dynamics.h);
      this.wear.move(dynamics.h);
      this.applyLengths();
    }
    if (!dynamics.substep(rpm)) this.recover();
  }

  /** The state makes no sense any more: the chain is laid again */
  private recover(): void {
    const { dynamics } = this;
    const { a, w, q } = dynamics.drivetrain;
    this.recoveries++;
    if ([...a, ...w, ...q].every(Number.isFinite)) {
      this.lay(pinOnFirstSeat(dynamics.drivetrain), RELAY);
    } else {
      a.fill(Math.PI / 2);
      dynamics.rest();
      this.lay(0, RELAY);
    }
  }

  /** Values of the interface, between the last two substeps */
  private publish(): void {
    const { dynamics, overstretched } = this;
    const { drivetrain: d } = dynamics;
    const { n, a, a1, q, q1, w } = d;
    if (this.load.length !== n) {
      this.pins = new Float64Array(2 * n);
      this.load = new Float64Array(n);
    }
    if (overstretched) {
      this.crankAngle = a[RING] + this.late * w[RING];
      overstretched.draw(this.crankAngle);
      this.sprocketAngle = a[COG];
      for (let i = 0; i < 2 * n; i++) this.pins[i] = 1000 * q[i];
    } else {
      const t = Math.min(1, this.late / dynamics.h);
      this.crankAngle = a1[RING] + t * (a[RING] - a1[RING]);
      this.sprocketAngle = a1[COG] + t * (a[COG] - a1[COG]);
      for (let i = 0; i < 2 * n; i++) {
        this.pins[i] = 1000 * (q1[i] + t * (q[i] - q1[i]));
      }
      this.showAtTarget();
    }
    this.wheelSpeed = -w[COG];
    this.crankSpeed = -w[RING];
    this.publishTensions();
  }

  /** The bike is drawn with the final chainstay while the wheel still slides */
  private showAtTarget(): void {
    const { pins, chainstay } = this;
    const [ring, cog] = this.dynamics.drivetrain.wheels;
    const by = 1000 * (chainstay.target - chainstay.value);
    if (by === 0) return;
    for (let i = 0; i < pins.length; i += 2) {
      const x = pins[i] / 1000;
      pins[i] += by * partBetween(x, ring, cog, chainstay.value);
    }
  }

  private publishTensions(): void {
    const { load, dynamics, overstretched } = this;
    const { drivetrain: d, shownTension } = dynamics;
    const { n, q, chainstay } = d;
    let upper = 0;
    let lower = 0;
    let uppers = 0;
    let lowers = 0;
    for (let i = 0; i < n; i++) {
      const I = 2 * i;
      const J = i + 1 === n ? 0 : I + 2;
      let t = shownTension[i];
      if (overstretched) {
        const x = q[J] - q[I];
        const y = q[J + 1] - q[I + 1];
        const stretch = Math.max(0, Math.sqrt(x * x + y * y) - d.longest[i]);
        t = Math.min(BREAKING_LOAD, this.params.linkStiffness * stretch);
      }
      load[i] = Math.sign(t) * Math.min(1, Math.sqrt(Math.abs(t) / FULL_LOAD));
      const x = q[I];
      if (x <= 0.3 * chainstay || x >= 0.6 * chainstay) continue;
      if (q[J] < x) {
        upper += t;
        uppers++;
      } else {
        lower += t;
        lowers++;
      }
    }
    this.upperTension = uppers ? upper / uppers : 0;
    this.lowerTension = lowers ? lower / lowers : 0;
  }
}
