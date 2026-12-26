import { HALF_LINK } from "./constants.ts";

export default class BikeGearingState {
  private internalf: number = 51;
  private internalr: number = 15;

  // Teeth counts and derived properties
  fda: number = 0;
  fradius: number = 0;
  rda: number = 0;
  rradius: number = 0;

  // Chainstay length (mm)
  cs: number = 406;

  // Chain length in rivets
  cl: number = 98;

  // Front angles and cog indices: up and bottom
  fa: number = 0;
  fcu: number = 0;
  fru: number = 0;
  fcb: number = 0;
  frb: number = 0;

  // Rear angles and cog indices: up and bottom
  ra: number = 0;
  rcu: number = 0;
  rru: number = 0;
  rcb: number = 0;
  rrb: number = 0;

  rotationSpeed: number = 80.0;
  halfLinkChain: number = HALF_LINK;
  /** Turn of the rear wheel during the last step */
  turned: number = 0;
  iterations: number = 0;

  constructor() {
    this.f = 51;
    this.r = 15;
  }

  /** Number of teeth front */
  get f(): number {
    return this.internalf;
  }

  set f(value: number) {
    this.internalf = value;
    this.fda = (2.0 * Math.PI) / this.internalf;
    this.fradius = HALF_LINK / 2 / Math.sin(this.fda / 2.0);
  }

  /** Number of teeth rear */
  get r(): number {
    return this.internalr;
  }

  set r(value: number) {
    this.internalr = value;
    this.rda = (2.0 * Math.PI) / this.internalr;
    this.rradius = HALF_LINK / 2 / Math.sin(this.rda / 2.0);
  }

  getRivetIndex(i: number): number {
    while (i < 0) {
      i = i + this.cl;
    }
    return i % this.cl;
  }
}
