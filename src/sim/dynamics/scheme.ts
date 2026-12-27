/**
 * How the rates are computed, and what the current Newton iteration knows.
 * The rate of any value X is now * X + last * X1 + before * X2.
 */
export class Scheme {
  /** Duration of the step, s: a field, as a number given to a method is allocated */
  h = 0;
  /** Coefficients, 1/s */
  now = 0;
  last = 0;
  before = 0;
  /** Weight of the pins in the matrix, N/m */
  inertia = 0;
  /** At rest: no speed, no friction, only the search of an equilibrium */
  still = false;
  /** The tensions and the forces of the teeth are unknowns of their own */
  mixed = false;

  /** Second order backward differentiation, or backward Euler */
  move(secondOrder: boolean, pinMass: number): void {
    const { h } = this;
    this.now = (secondOrder ? 1.5 : 1) / h;
    this.last = (secondOrder ? -2 : -1) / h;
    this.before = secondOrder ? 0.5 / h : 0;
    this.inertia = pinMass * this.now * this.now;
    this.still = false;
  }

  /** The bigger the step h, the faster the pins go to their equilibrium */
  rest(h: number, pinMass: number): void {
    this.h = h;
    this.now = this.last = this.before = 0;
    this.inertia = pinMass / (h * h);
    this.still = true;
    this.mixed = false;
  }

  /**
   * Smallest stiffness across a squeezed link, or a roller on a hollow: below,
   * the matrix would not be positive any more.
   */
  get buckling(): number {
    return -0.2 * this.inertia;
  }
}
