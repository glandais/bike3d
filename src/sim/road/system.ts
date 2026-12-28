import { CyclicSystem, solveSymmetric } from "../dynamics/solver.ts";

/** Crank and cassette come first, as for a fixed gear */
export const CAGE = 2;
export const WHEEL = 3;

const SIZE = 8;

/**
 * Linear system of a chain with derailleurs: the cage of the rear derailleur is
 * coupled with the pins on its pulleys, and the rear wheel only with the
 * cassette. The cage has the last row of the border, 2 values for each pin.
 */
export class CageSystem extends CyclicSystem {
  /** Stiffness between the cassette and the wheel, N m/rad */
  ratchet = 0;
  private readonly cage: Float64Array;
  private readonly all = new Float64Array(SIZE * SIZE);
  private readonly side = new Float64Array(SIZE);

  constructor(n: number) {
    super(n, 4, 3);
    this.cage = new Float64Array(2 * n);
  }

  override solve(): void {
    const { n, border, all, side, dense, denseSide, rotorDiagonal } = this;
    const { cage, rotors, pins, ratchet } = this;
    this.moveFarCouplings();
    this.eliminate();
    for (let i = 0; i < 6; i++) {
      side[i] = denseSide[i];
      for (let j = 0; j <= i; j++) all[SIZE * i + j] = dense[6 * i + j];
    }
    cage.set(border.subarray(4 * n));
    side[6] = rotors[CAGE];
    all.fill(0, 6 * SIZE);
    all[6 * SIZE + 6] = rotorDiagonal[CAGE];
    this.eliminateCage();
    side[7] = rotors[WHEEL];
    all[7 * SIZE + 5] = -ratchet;
    all[7 * SIZE + 7] = rotorDiagonal[WHEEL];
    solveSymmetric(all, side, SIZE);
    rotors[CAGE] = side[6];
    rotors[WHEEL] = side[7];
    for (let i = 0; i < 6; i++) denseSide[i] = side[i];
    // What is known of the cage goes to the right hand side
    for (let i = 0; i < 2 * (n - 2); i++) pins[i] -= cage[i] * side[6];
    this.substitute();
  }

  /** Same elimination as the other rows, with the factors which are known now */
  private eliminateCage(): void {
    const { n, cage, inverse, nextFactor, skipFactor, far, pins } = this;
    const { all, side } = this;
    const row = 6 * SIZE;
    for (let i = 0; i < n - 2; i++) {
      const x = cage[2 * i];
      const y = cage[2 * i + 1];
      if (x === 0 && y === 0) continue;
      const d = 3 * i;
      const e = 4 * i;
      const b = 12 * i;
      const p = x * inverse[d] + y * inverse[d + 1];
      const q = x * inverse[d + 1] + y * inverse[d + 2];
      cage[2 * i + 2] -= x * nextFactor[e] + y * nextFactor[e + 1];
      cage[2 * i + 3] -= x * nextFactor[e + 2] + y * nextFactor[e + 3];
      cage[2 * i + 4] -= x * skipFactor[e] + y * skipFactor[e + 1];
      cage[2 * i + 5] -= x * skipFactor[e + 2] + y * skipFactor[e + 3];
      for (let k = 0; k < 6; k++) {
        all[row + k] -= p * far[b + 2 * k] + q * far[b + 2 * k + 1];
      }
      all[row + 6] -= p * x + q * y;
      side[6] -= p * pins[2 * i] + q * pins[2 * i + 1];
    }
    for (let k = 0; k < 4; k++) all[row + k] += cage[2 * (n - 2) + k];
  }
}
