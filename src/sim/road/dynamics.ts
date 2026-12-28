import { COG, RING } from "../dynamics/drivetrain.ts";
import { ChainDynamics, HELD, LIGHT } from "../dynamics/newton.ts";
import type { Params } from "../dynamics/params.ts";
import type { Rider } from "../dynamics/rider.ts";
import { CAGE_BACK, CAGE_FORWARD } from "./layout.ts";
import { CAGE_INERTIA, CASSETTE_INERTIA, WHEELS_INERTIA } from "./params.ts";
import type { RoadState } from "./state.ts";
import { CAGE, CageSystem, WHEEL } from "./system.ts";

/** Ratchet of the free hub: teeth, and stiffness, N m/rad (estimates) */
const RATCHET_STEP = (2 * Math.PI) / 36;
const RATCHET_STIFFNESS = 3e4;
/** Drag of the pawls when coasting, N m; it fades below this speed, rad/s */
const PAWL_DRAG = 0.1;
const PAWL_SLIP = 0.5;
/** Changes of the torque of the ratchet which do not matter, N m */
const NEGLIGIBLE = 0.01;
/**
 * Spring of the cage, by the length of the cage: at the end of its travel, N,
 * and for each radian, N/rad. About 20 N in the lower run, 35 N on the biggest
 * sprockets (estimate).
 */
const CAGE_FORCE = 24;
const CAGE_STIFFNESS = 9;
/** Friction of the cage, N m s (estimate) */
const CAGE_DAMPING = 0.02;
/** Ends of the travel of the cage, N m/rad */
const STOP_STIFFNESS = 1000;

/**
 * Motion of a drivetrain with derailleurs. The crank and the cassette turn with
 * the chain; the cassette drives the wheel through a ratchet, only forward; the
 * cage is pulled backwards by its spring, and takes what the sprockets leave.
 */
export class RoadDynamics extends ChainDynamics<RoadState> {
  /** The ratchet holds when the cassette is ahead of the wheel by this, rad */
  private holding = 0;
  /** Its torque, as an unknown of its own and at the current position, N m */
  private solved = 0;
  private torque = 0;
  private readonly cage: CageSystem;
  private readonly cageLength: number;

  constructor(state: RoadState, rider: Rider, p: Params, cageLength: number) {
    const system = new CageSystem(state.n);
    const wheel = p.wheelInertia + WHEELS_INERTIA;
    const inertias = [p.crankInertia, CASSETTE_INERTIA, CAGE_INERTIA, wheel];
    super(state, rider, p, system, inertias, WHEEL);
    this.cage = system;
    this.cageLength = cageLength;
  }

  /** The cassette holds the wheel, from here */
  engage(): void {
    const { a } = this.drivetrain;
    this.holding = a[COG] - a[WHEEL];
    this.solved = 0;
  }

  override substep(rpm: number): boolean {
    const sane = super.substep(rpm);
    const { a } = this.drivetrain;
    const ahead = a[COG] - a[WHEEL];
    // The pawls fall behind the next teeth
    const passed = Math.floor((ahead - this.holding) / RATCHET_STEP);
    if (passed > 0) this.holding += passed * RATCHET_STEP;
    return sane;
  }

  protected wheelTorque(): number {
    return -Math.max(0, this.solved);
  }

  protected holdRotors(h: number): void {
    const { restStiffness } = this;
    restStiffness[RING] = restStiffness[WHEEL] = HELD;
    restStiffness[COG] = restStiffness[CAGE] = LIGHT / (h * h);
  }

  protected override addRotors(): void {
    const { cage: system, scheme, cageLength } = this;
    const { a, w } = this.drivetrain;
    const { rotors, rotorDiagonal } = system;
    const angle = a[CAGE];
    const wound = angle - CAGE_BACK;
    rotors[CAGE] -= cageLength * (CAGE_FORCE + CAGE_STIFFNESS * wound);
    rotorDiagonal[CAGE] += cageLength * CAGE_STIFFNESS;
    const beyond = Math.max(0, angle - CAGE_FORWARD) + Math.min(0, wound);
    if (beyond !== 0) {
      rotors[CAGE] -= STOP_STIFFNESS * beyond;
      rotorDiagonal[CAGE] += STOP_STIFFNESS;
    }
    system.ratchet = 0;
    if (scheme.still) return;
    const { now, mixed } = scheme;
    rotors[CAGE] -= CAGE_DAMPING * w[CAGE];
    rotorDiagonal[CAGE] += CAGE_DAMPING * now;

    const slip = (w[COG] - w[WHEEL]) / PAWL_SLIP;
    const s = 1 / Math.sqrt(1 + slip * slip);
    rotors[COG] -= PAWL_DRAG * slip * s;
    rotorDiagonal[COG] += (PAWL_DRAG / PAWL_SLIP) * s * s * s * now;

    const gap = a[COG] - a[WHEEL] - this.holding;
    if (!mixed) this.solved = Math.max(0, -RATCHET_STIFFNESS * gap);
    this.torque = 0;
    if (gap >= 0 && this.solved <= 0) return;
    this.torque = -RATCHET_STIFFNESS * gap;
    system.ratchet = RATCHET_STIFFNESS;
    rotors[COG] += this.torque;
    rotors[WHEEL] -= this.torque;
    rotorDiagonal[COG] += RATCHET_STIFFNESS;
    rotorDiagonal[WHEEL] += RATCHET_STIFFNESS;
  }

  protected override acceptRotors(): number {
    const { cage, solved, torque } = this;
    if (this.scheme.still) return 0;
    let next = 0;
    if (cage.ratchet) {
      const turn = cage.rotors[COG] - cage.rotors[WHEEL];
      next = Math.max(0, torque - RATCHET_STIFFNESS * turn);
    }
    this.solved = next;
    const changed = next > 0 !== solved > 0;
    return changed && Math.abs(next - solved) > NEGLIGIBLE ? 1 : 0;
  }

  /** The distance of the ride is read on the wheel: it is never wrapped */
  protected override wrapAngles(): void {
    const { a, a1, a2 } = this.drivetrain;
    const ahead = a[COG];
    const wheel = [a[WHEEL], a1[WHEEL], a2[WHEEL]];
    super.wrapAngles();
    [a[WHEEL], a1[WHEEL], a2[WHEEL]] = wheel;
    this.holding += a[COG] - ahead;
  }
}
