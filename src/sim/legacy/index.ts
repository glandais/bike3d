import type { ChainSetup, ChainSimulator } from "../chain.ts";
import { HALF_LINK } from "./constants.ts";
import BikeGearingComputer from "./computer.ts";
import BikeGearingRivetsCalculator from "./rivet_calculator.ts";
import BikeGearingState from "./state.ts";

/** Longest time computed at once, in seconds: a few teeth */
const MAX_STEP = 1 / 60;

/**
 * The simulation of bikegearing: quasi-static, the slack is a catenary between
 * two sprockets. It has no mass, and gravity is perpendicular to the chainstay.
 */
export class KinematicChain implements ChainSimulator {
  private readonly state = new BikeGearingState();
  private readonly rivets = new BikeGearingRivetsCalculator(this.state);
  private readonly computer = new BikeGearingComputer(this.state, this.rivets);
  pins = new Float64Array(0);
  load = new Float64Array(0);
  wheelSpeed = 0;

  constructor(setup: ChainSetup) {
    // Teeth which cannot be the ones of the setup, to start from scratch
    this.state.f = 3;
    this.configure(setup);
  }

  get crankAngle(): number {
    return -this.state.fa;
  }

  get sprocketAngle(): number {
    return -this.state.ra;
  }

  configure(setup: ChainSetup): void {
    const { state } = this;
    const restart = state.f !== setup.chainring || state.r !== setup.sprocket;
    if (state.f !== setup.chainring) state.f = setup.chainring;
    if (state.r !== setup.sprocket) state.r = setup.sprocket;
    state.cs = setup.chainstay;
    state.halfLinkChain = HALF_LINK * (1 + setup.wear);
    if (restart) state.cl = setup.links;
    else this.setLinks(setup.links);
    if (restart) this.reset();
    else this.settle();
  }

  /** The links are added to, or taken from, the slack */
  private setLinks(links: number): void {
    const { state } = this;
    const added = links - state.cl;
    if (!added) return;
    const df = state.getRivetIndex(state.fru - state.frb);
    const dr = state.getRivetIndex(state.rrb - state.rru);
    state.cl = links;
    if (state.rotationSpeed > 0) {
      state.frb += added;
      state.fru = state.frb + df;
      state.rru = state.rrb - dr;
    } else {
      state.rru += added;
      state.rrb = state.rru + dr;
      state.frb = state.fru - df;
    }
  }

  reset(): void {
    this.computer.reset();
    this.settle();
  }

  private settle(): void {
    this.computer.compute(0);
    this.publish();
  }

  step(dt: number, rpm: number): void {
    if (dt <= 0) return;
    this.state.rotationSpeed = rpm;
    const steps = Math.ceil(dt / MAX_STEP);
    let turned = 0;
    for (let i = 0; i < steps; i++) {
      this.computer.compute(dt / steps);
      turned += this.state.turned;
    }
    this.wheelSpeed = turned / dt;
    this.publish();
  }

  private publish(): void {
    const { state } = this;
    const rivets = this.rivets.getRivets();
    if (this.pins.length !== 2 * rivets.length) {
      this.pins = new Float64Array(2 * rivets.length);
      this.load = new Float64Array(rivets.length);
    }
    // Here y goes down
    rivets.forEach((p, i) => {
      if (!p) return;
      this.pins[2 * i] = p.x;
      this.pins[2 * i + 1] = -p.y;
      const next = rivets[(i + 1) % rivets.length];
      if (!next) return;
      const d = p.dist(next);
      let stretch = 0;
      if (d < HALF_LINK) stretch = d / HALF_LINK - 1;
      else if (d > state.halfLinkChain) stretch = d / state.halfLinkChain - 1;
      // 5% is a chain which should be broken
      this.load[i] = Math.max(-1, Math.min(1, stretch / 0.05));
    });
  }

  debugLines(): string[] {
    const { state } = this;
    return [
      `Front: ${state.fcu}/${state.fru} ${state.fcb}/${state.frb}`,
      `Rear: ${state.rcu}/${state.rru} ${state.rcb}/${state.rrb}`,
      `Iterations: ${state.iterations}`,
    ];
  }
}
