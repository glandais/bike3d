import { COG, RING, type Drivetrain } from "./drivetrain.ts";
import { ChainDynamics, HELD, LIGHT } from "./newton.ts";
import type { Params } from "./params.ts";
import type { Rider } from "./rider.ts";
import { Runs } from "./runs.ts";
import { CyclicSystem } from "./solver.ts";

export { BREAKING_LOAD } from "./newton.ts";

/** Motion of a fixed gear: the sprocket is the rear wheel */
export class Dynamics extends ChainDynamics<Drivetrain> {
  private readonly runs: Runs;

  constructor(drivetrain: Drivetrain, rider: Rider, p: Params) {
    const { n } = drivetrain;
    const inertias = [p.crankInertia, p.wheelInertia];
    super(drivetrain, rider, p, new CyclicSystem(n), inertias, COG);
    this.runs = new Runs(n);
    this.pushed = this.runs.force;
  }

  protected wheelTorque(): number {
    return this.contacts.torqueOn(this.drivetrain, COG);
  }

  protected prepare(): void {
    if (this.coarse) this.runs.update(this.drivetrain);
  }

  protected holdRotors(h: number, pull: number | null): void {
    const { restTorque, restStiffness } = this;
    restTorque[COG] = pull ?? 0;
    restStiffness[RING] = HELD;
    restStiffness[COG] = pull === null ? HELD : LIGHT / (h * h);
  }
}
