import { NOWHERE } from "../dynamics/drivetrain.ts";
import { BendingSystem } from "./bending.ts";
import { CASSETTE_ZONE, RINGS_ZONE, type RoadState } from "./state.ts";

/** Sideways stiffness of a chain which bends, by its pitch cubed, N/m (estimate) */
const BENDING = 1.5e4;
/** Teeth, pulleys and cages against the plates, N/m (estimate) */
const GUIDING = 1e6;
/** Friction of the plates on each other, for each pin, N s/m (estimate) */
const FRICTION = 0.5;
/** Teeth take a roller to their middle at this speed, m/s */
const CENTERING = 0.6;
/**
 * Instead of a wheel, for a pin pushed by a cage or by the side of a sprocket:
 * the first of the numbers which tell by which one, and from which side.
 */
const LIMITED = 64;
/** Weakest rubbing which is heard, N, and how long it is shown, s */
const RUBBING = 0.5;
const RUBBING_TIME = 0.2;

/** What pushes the chain sideways, m */
export interface LateralGuides {
  /** Of each wheel; the pulleys move with the rear derailleur */
  wheels: Float64Array;
  /** Cage of the front derailleur: middle, from the rear axle */
  cageX: number;
  cageZ: number;
  /** Free move of the chain in it, on each side, and half of its length */
  cagePlay: number;
  cageReach: number;
  /** Above the axle of the bottom bracket, the upper run is in this cage */
  cageY: number;
  /** Between the middles of the chain and of a sprocket which touch, m */
  ringClearance: number;
  cogClearance: number;
  /** The chain should not touch the big chainring: tells when it does */
  listening: boolean;
}

/**
 * Sideways motion of the chain: a string, stretched by the tensions of the links,
 * which bends little. It is held by the teeth and the pulleys, and pushed by the
 * cage of the front derailleur and by the sides of the bigger sprockets.
 */
export class Lateral {
  z: Float64Array;
  z1: Float64Array;
  private readonly v: Float64Array;
  /** What guides each pin, and how far it still is from its middle */
  private readonly held: Int8Array;
  private readonly aside: Float64Array;
  private readonly system: BendingSystem;
  private sinceRubbing = Infinity;

  constructor(n: number) {
    this.z = new Float64Array(n);
    this.z1 = new Float64Array(n);
    this.v = new Float64Array(n);
    this.aside = new Float64Array(n);
    this.held = new Int8Array(n);
    this.system = new BendingSystem(n);
  }

  get rubbing(): boolean {
    return this.sinceRubbing < RUBBING_TIME;
  }

  /** At rest: the pins on a wheel in its middle, the others in between */
  reset(d: RoadState, guides: LateralGuides, pinMass: number): void {
    const { n, wheel } = d;
    const { z, v, aside, held } = this;
    const isHeld = (i: number) => wheel[i] !== NOWHERE;
    const first = Math.max(
      0,
      wheel.findIndex((w) => w !== NOWHERE),
    );
    for (let k = 0; k < n; k++) {
      const i = (first + k) % n;
      let after = 0;
      while (after < n && !isHeld((i + after) % n)) after++;
      const last = guides.wheels[wheel[(i + after) % n]] ?? 0;
      const before = z[(i + n - 1) % n];
      z[i] = after ? before + (last - before) / (after + 1) : last;
    }
    v.fill(0);
    aside.fill(0);
    held.set(wheel);
    this.sinceRubbing = Infinity;
    for (let i = 0; i < 60; i++) this.step(d, guides, pinMass, 0.005);
    v.fill(0);
    this.z1.set(z);
  }

  /** h: duration, s */
  step(d: RoadState, guides: LateralGuides, pinMass: number, h: number): void {
    const { n, wheel, tension, q, longest } = d;
    const { v, aside, held, system } = this;
    const { diagonal, next, skip, side } = system;
    [this.z, this.z1] = [this.z1, this.z];
    const { z, z1 } = this;
    const inertia = pinMass / (h * h) + FRICTION / h;
    next.fill(0);
    skip.fill(BENDING);
    for (let i = 0; i < n; i++) {
      diagonal[i] = inertia + 6 * BENDING;
      side[i] = inertia * z1[i] + (pinMass / h) * v[i];
    }
    for (let i = 0; i < n; i++) {
      const j = i + 1 === n ? 0 : i + 1;
      const k = Math.max(0, tension[i]) / longest[i];
      diagonal[i] += k;
      diagonal[j] += k;
      next[i] = -k - 4 * BENDING;
    }
    let pushed = 0;
    const most = CENTERING * h;
    for (let i = 0; i < n; i++) {
      // On its teeth, or in front of them
      const line = wheel[i] !== NOWHERE ? wheel[i] : d.lineOf(i);
      if (line !== NOWHERE) {
        const middle = guides.wheels[line];
        if (held[i] !== line) {
          held[i] = line;
          aside[i] = z1[i] - middle;
        }
        // Between two sprockets nothing holds it firmly: it yields to the tension
        const near = 2 * q[2 * i] > d.hub[0] ? RINGS_ZONE : CASSETTE_ZONE;
        if (wheel[i] === NOWHERE && d.isBetween(near, i)) {
          aside[i] = z1[i] - middle;
        }
        aside[i] -= Math.max(-most, Math.min(most, aside[i]));
        diagonal[i] += GUIDING;
        side[i] += GUIDING * (middle + aside[i]);
        continue;
      }
      let low = -Infinity;
      let high = Infinity;
      if (
        Math.abs(q[2 * i] - guides.cageX) < guides.cageReach &&
        q[2 * i + 1] > guides.cageY
      ) {
        low = guides.cageZ - guides.cagePlay;
        high = guides.cageZ + guides.cagePlay;
      }
      const wall = d.wallOf(i);
      let rubs = false;
      if (wall !== NOWHERE) {
        // The chain is on the side of the smaller sprockets: they are inside for
        // the chainrings, outside for the cassette
        const middle = guides.wheels[wall];
        rubs = wall < d.firstCog;
        if (rubs) high = Math.min(high, middle - guides.ringClearance);
        else low = Math.max(low, middle + guides.cogClearance);
      }
      const free = z1[i] + h * v[i];
      const limit = free > high ? high : free < low ? low : NaN;
      if (Number.isNaN(limit)) {
        held[i] = NOWHERE;
        continue;
      }
      // A limit which comes across the chain moves it smoothly
      const by = LIMITED + 2 * (wall + 1) + Number(limit === high);
      if (held[i] !== by) {
        held[i] = by;
        aside[i] = z1[i] - limit;
      }
      aside[i] -= Math.max(-most, Math.min(most, aside[i]));
      diagonal[i] += GUIDING;
      side[i] += GUIDING * (limit + aside[i]);
      if (rubs && limit === high && guides.listening) {
        pushed = Math.max(pushed, GUIDING * (z1[i] - high));
      }
    }
    system.solve();
    for (let i = 0; i < n; i++) {
      z[i] = side[i];
      v[i] = (z[i] - z1[i]) / h;
    }
    this.sinceRubbing = pushed > RUBBING ? 0 : this.sinceRubbing + h;
  }
}
