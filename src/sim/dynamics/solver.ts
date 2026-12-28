/**
 * Symmetric linear system of the chain: 2 unknowns for each pin, coupled with
 * the two next pins around the loop, and 2 rotors coupled with all the pins.
 */
export class CyclicSystem {
  readonly n: number;
  /** xx, xy, yy of the block of each pin */
  readonly diagonal: Float64Array;
  /** Block of the rows of pin i + 1 and of the columns of pin i, by rows */
  readonly next: Float64Array;
  /** Same, for the rows of pin i + 2 */
  readonly skip: Float64Array;
  /** Rows of the rotors: x, y for the first one, then for the second one */
  readonly border: Float64Array;
  /** Diagonal of the rotors */
  readonly rotorDiagonal: Float64Array;
  /** Right hand side of the pins, then their solution */
  readonly pins: Float64Array;
  /** Right hand side of the rotors, then their solution */
  readonly rotors: Float64Array;

  /** Inverses of the pivots, and the factors under them */
  protected readonly inverse: Float64Array;
  protected readonly nextFactor: Float64Array;
  protected readonly skipFactor: Float64Array;
  /** 6 rows for each pin: x, y of pin n - 2, x, y of pin n - 1, the rotors */
  protected readonly far: Float64Array;
  private readonly farFactor: Float64Array;
  protected readonly dense: Float64Array = new Float64Array(36);
  protected readonly denseSide: Float64Array = new Float64Array(6);

  /** More rotors, and more rows of the border, are for the class below */
  constructor(n: number, rotors = 2, rows = 2) {
    this.n = n;
    this.rotorDiagonal = new Float64Array(rotors);
    this.rotors = new Float64Array(rotors);
    this.diagonal = new Float64Array(3 * n);
    this.next = new Float64Array(4 * n);
    this.skip = new Float64Array(4 * n);
    this.border = new Float64Array(2 * rows * n);
    this.pins = new Float64Array(2 * n);
    this.inverse = new Float64Array(3 * n);
    this.nextFactor = new Float64Array(4 * n);
    this.skipFactor = new Float64Array(4 * n);
    this.far = new Float64Array(12 * n);
    this.farFactor = new Float64Array(12 * n);
  }

  /**
   * Block LDLt: the pins 0 to n - 3 are eliminated in order, what is left is a
   * dense system of 6 unknowns. The matrix is destroyed.
   */
  solve(): void {
    this.moveFarCouplings();
    this.eliminate();
    solveSymmetric(this.dense, this.denseSide, 6);
    this.substitute();
  }

  /** The couplings with the last 2 pins, which close the loop, go in far */
  protected moveFarCouplings(): void {
    const { n, diagonal, next, skip, border, far, dense, denseSide } = this;
    const { rotorDiagonal, pins, rotors } = this;
    const last = n - 1;
    const m = n - 2;
    far.fill(0);
    for (let i = 0; i < m; i++) {
      for (let k = 0; k < 4; k++) far[12 * i + 8 + k] = border[4 * i + k];
    }
    // Pins 0 and 1, seen from the end of the loop: transposed blocks
    for (let k = 0; k < 4; k++) {
      const t = 2 * (k & 1) + (k >> 1);
      far[4 + k] += next[4 * last + t];
      far[k] += skip[4 * m + t];
      far[12 + 4 + k] += skip[4 * last + t];
    }
    // Pins n - 3 and n - 4
    for (let k = 0; k < 4; k++) {
      const a = 4 * (m - 1) + k;
      const b = 4 * (m - 2) + k;
      far[12 * (m - 1) + k] += next[a];
      far[12 * (m - 1) + 4 + k] += skip[a];
      far[12 * (m - 2) + k] += skip[b];
      next[a] = skip[a] = skip[b] = 0;
    }
    // Lower half of the dense part, by rows of 6
    dense.fill(0);
    for (let k = 0; k < 2; k++) {
      const d = 3 * (m + k);
      dense[14 * k] = diagonal[d];
      dense[14 * k + 6] = diagonal[d + 1];
      dense[14 * k + 7] = diagonal[d + 2];
      dense[12 + k] = next[4 * m + k];
      dense[18 + k] = next[4 * m + 2 + k];
      for (let r = 0; r < 2; r++) {
        dense[6 * (4 + r) + k] = border[4 * m + 2 * r + k];
        dense[6 * (4 + r) + 2 + k] = border[4 * last + 2 * r + k];
      }
      dense[7 * (4 + k)] = rotorDiagonal[k];
      denseSide[4 + k] = rotors[k];
    }
    for (let k = 0; k < 4; k++) denseSide[k] = pins[2 * m + k];
  }

  protected eliminate(): void {
    const { n, diagonal, next, skip, pins, inverse } = this;
    const { nextFactor, skipFactor, far, farFactor, dense, denseSide } = this;
    let t0 = denseSide[0];
    let s00 = dense[0];
    let t1 = denseSide[1];
    let s10 = dense[6];
    let s11 = dense[7];
    let t2 = denseSide[2];
    let s20 = dense[12];
    let s21 = dense[13];
    let s22 = dense[14];
    let t3 = denseSide[3];
    let s30 = dense[18];
    let s31 = dense[19];
    let s32 = dense[20];
    let s33 = dense[21];
    let t4 = denseSide[4];
    let s40 = dense[24];
    let s41 = dense[25];
    let s42 = dense[26];
    let s43 = dense[27];
    let s44 = dense[28];
    let t5 = denseSide[5];
    let s50 = dense[30];
    let s51 = dense[31];
    let s52 = dense[32];
    let s53 = dense[33];
    let s54 = dense[34];
    let s55 = dense[35];
    // The couplings which leave the pins 0 to n - 3 are 0: no special case
    for (let i = 0; i < n - 2; i++) {
      const d = 3 * i;
      const e = 4 * i;
      const b = 12 * i;
      const xx = diagonal[d];
      const xy = diagonal[d + 1];
      const yy = diagonal[d + 2];
      const determinant = 1 / (xx * yy - xy * xy);
      const pxx = yy * determinant;
      const pxy = -xy * determinant;
      const pyy = xx * determinant;
      inverse[d] = pxx;
      inverse[d + 1] = pxy;
      inverse[d + 2] = pyy;
      const u = pins[2 * i];
      const v = pins[2 * i + 1];
      const e0 = next[e];
      const e1 = next[e + 1];
      const e2 = next[e + 2];
      const e3 = next[e + 3];
      const f0 = skip[e];
      const f1 = skip[e + 1];
      const f2 = skip[e + 2];
      const f3 = skip[e + 3];
      const g0 = e0 * pxx + e1 * pxy;
      const g1 = e0 * pxy + e1 * pyy;
      const g2 = e2 * pxx + e3 * pxy;
      const g3 = e2 * pxy + e3 * pyy;
      const h0 = f0 * pxx + f1 * pxy;
      const h1 = f0 * pxy + f1 * pyy;
      const h2 = f2 * pxx + f3 * pxy;
      const h3 = f2 * pxy + f3 * pyy;
      nextFactor[e] = g0;
      nextFactor[e + 1] = g1;
      nextFactor[e + 2] = g2;
      nextFactor[e + 3] = g3;
      skipFactor[e] = h0;
      skipFactor[e + 1] = h1;
      skipFactor[e + 2] = h2;
      skipFactor[e + 3] = h3;
      diagonal[d + 3] -= g0 * e0 + g1 * e1;
      diagonal[d + 4] -= g0 * e2 + g1 * e3;
      diagonal[d + 5] -= g2 * e2 + g3 * e3;
      next[e + 4] -= h0 * e0 + h1 * e1;
      next[e + 5] -= h0 * e2 + h1 * e3;
      next[e + 6] -= h2 * e0 + h3 * e1;
      next[e + 7] -= h2 * e2 + h3 * e3;
      diagonal[d + 6] -= h0 * f0 + h1 * f1;
      diagonal[d + 7] -= h0 * f2 + h1 * f3;
      diagonal[d + 8] -= h2 * f2 + h3 * f3;
      pins[2 * i + 2] -= g0 * u + g1 * v;
      pins[2 * i + 3] -= g2 * u + g3 * v;
      pins[2 * i + 4] -= h0 * u + h1 * v;
      pins[2 * i + 5] -= h2 * u + h3 * v;
      // The 6 rows of far, unrolled: they take half of the time
      const x0 = far[b + 0];
      const y0 = far[b + 1];
      const p0 = x0 * pxx + y0 * pxy;
      const q0 = x0 * pxy + y0 * pyy;
      farFactor[b + 0] = p0;
      farFactor[b + 1] = q0;
      far[b + 12] -= p0 * e0 + q0 * e1;
      far[b + 13] -= p0 * e2 + q0 * e3;
      far[b + 24] -= p0 * f0 + q0 * f1;
      far[b + 25] -= p0 * f2 + q0 * f3;
      t0 -= p0 * u + q0 * v;
      s00 -= p0 * x0 + q0 * y0;
      const x1 = far[b + 2];
      const y1 = far[b + 3];
      const p1 = x1 * pxx + y1 * pxy;
      const q1 = x1 * pxy + y1 * pyy;
      farFactor[b + 2] = p1;
      farFactor[b + 3] = q1;
      far[b + 14] -= p1 * e0 + q1 * e1;
      far[b + 15] -= p1 * e2 + q1 * e3;
      far[b + 26] -= p1 * f0 + q1 * f1;
      far[b + 27] -= p1 * f2 + q1 * f3;
      t1 -= p1 * u + q1 * v;
      s10 -= p1 * x0 + q1 * y0;
      s11 -= p1 * x1 + q1 * y1;
      const x2 = far[b + 4];
      const y2 = far[b + 5];
      const p2 = x2 * pxx + y2 * pxy;
      const q2 = x2 * pxy + y2 * pyy;
      farFactor[b + 4] = p2;
      farFactor[b + 5] = q2;
      far[b + 16] -= p2 * e0 + q2 * e1;
      far[b + 17] -= p2 * e2 + q2 * e3;
      far[b + 28] -= p2 * f0 + q2 * f1;
      far[b + 29] -= p2 * f2 + q2 * f3;
      t2 -= p2 * u + q2 * v;
      s20 -= p2 * x0 + q2 * y0;
      s21 -= p2 * x1 + q2 * y1;
      s22 -= p2 * x2 + q2 * y2;
      const x3 = far[b + 6];
      const y3 = far[b + 7];
      const p3 = x3 * pxx + y3 * pxy;
      const q3 = x3 * pxy + y3 * pyy;
      farFactor[b + 6] = p3;
      farFactor[b + 7] = q3;
      far[b + 18] -= p3 * e0 + q3 * e1;
      far[b + 19] -= p3 * e2 + q3 * e3;
      far[b + 30] -= p3 * f0 + q3 * f1;
      far[b + 31] -= p3 * f2 + q3 * f3;
      t3 -= p3 * u + q3 * v;
      s30 -= p3 * x0 + q3 * y0;
      s31 -= p3 * x1 + q3 * y1;
      s32 -= p3 * x2 + q3 * y2;
      s33 -= p3 * x3 + q3 * y3;
      const x4 = far[b + 8];
      const y4 = far[b + 9];
      const p4 = x4 * pxx + y4 * pxy;
      const q4 = x4 * pxy + y4 * pyy;
      farFactor[b + 8] = p4;
      farFactor[b + 9] = q4;
      far[b + 20] -= p4 * e0 + q4 * e1;
      far[b + 21] -= p4 * e2 + q4 * e3;
      far[b + 32] -= p4 * f0 + q4 * f1;
      far[b + 33] -= p4 * f2 + q4 * f3;
      t4 -= p4 * u + q4 * v;
      s40 -= p4 * x0 + q4 * y0;
      s41 -= p4 * x1 + q4 * y1;
      s42 -= p4 * x2 + q4 * y2;
      s43 -= p4 * x3 + q4 * y3;
      s44 -= p4 * x4 + q4 * y4;
      const x5 = far[b + 10];
      const y5 = far[b + 11];
      const p5 = x5 * pxx + y5 * pxy;
      const q5 = x5 * pxy + y5 * pyy;
      farFactor[b + 10] = p5;
      farFactor[b + 11] = q5;
      far[b + 22] -= p5 * e0 + q5 * e1;
      far[b + 23] -= p5 * e2 + q5 * e3;
      far[b + 34] -= p5 * f0 + q5 * f1;
      far[b + 35] -= p5 * f2 + q5 * f3;
      t5 -= p5 * u + q5 * v;
      s50 -= p5 * x0 + q5 * y0;
      s51 -= p5 * x1 + q5 * y1;
      s52 -= p5 * x2 + q5 * y2;
      s53 -= p5 * x3 + q5 * y3;
      s54 -= p5 * x4 + q5 * y4;
      s55 -= p5 * x5 + q5 * y5;
    }
    denseSide[0] = t0;
    dense[0] = s00;
    denseSide[1] = t1;
    dense[6] = s10;
    dense[7] = s11;
    denseSide[2] = t2;
    dense[12] = s20;
    dense[13] = s21;
    dense[14] = s22;
    denseSide[3] = t3;
    dense[18] = s30;
    dense[19] = s31;
    dense[20] = s32;
    dense[21] = s33;
    denseSide[4] = t4;
    dense[24] = s40;
    dense[25] = s41;
    dense[26] = s42;
    dense[27] = s43;
    dense[28] = s44;
    denseSide[5] = t5;
    dense[30] = s50;
    dense[31] = s51;
    dense[32] = s52;
    dense[33] = s53;
    dense[34] = s54;
    dense[35] = s55;
  }

  protected substitute(): void {
    const { n, pins, rotors, inverse, nextFactor, skipFactor, farFactor } =
      this;
    const { denseSide } = this;
    const u0 = denseSide[0];
    const u1 = denseSide[1];
    const u2 = denseSide[2];
    const u3 = denseSide[3];
    const u4 = denseSide[4];
    const u5 = denseSide[5];
    const m = n - 2;
    pins[2 * m] = u0;
    pins[2 * m + 1] = u1;
    pins[2 * m + 2] = u2;
    pins[2 * m + 3] = u3;
    rotors[0] = u4;
    rotors[1] = u5;
    for (let i = m - 1; i >= 0; i--) {
      const x = 2 * i;
      const d = 3 * i;
      const e = 4 * i;
      const b = 12 * i;
      const y0 = pins[x];
      const y1 = pins[x + 1];
      const z0 = pins[x + 2];
      const z1 = pins[x + 3];
      const z2 = pins[x + 4];
      const z3 = pins[x + 5];
      pins[x] =
        inverse[d] * y0 +
        inverse[d + 1] * y1 -
        (nextFactor[e] * z0 +
          nextFactor[e + 2] * z1 +
          skipFactor[e] * z2 +
          skipFactor[e + 2] * z3) -
        (farFactor[b] * u0 +
          farFactor[b + 2] * u1 +
          farFactor[b + 4] * u2 +
          farFactor[b + 6] * u3 +
          farFactor[b + 8] * u4 +
          farFactor[b + 10] * u5);
      pins[x + 1] =
        inverse[d + 1] * y0 +
        inverse[d + 2] * y1 -
        (nextFactor[e + 1] * z0 +
          nextFactor[e + 3] * z1 +
          skipFactor[e + 1] * z2 +
          skipFactor[e + 3] * z3) -
        (farFactor[b + 1] * u0 +
          farFactor[b + 3] * u1 +
          farFactor[b + 5] * u2 +
          farFactor[b + 7] * u3 +
          farFactor[b + 9] * u4 +
          farFactor[b + 11] * u5);
    }
  }
}

/** LDLt of the lower half of a dense system, by rows; both are destroyed */
export function solveSymmetric(
  dense: Float64Array,
  side: Float64Array,
  size: number,
): void {
  for (let j = 0; j < size; j++) {
    const pivot = dense[(size + 1) * j];
    for (let i = j + 1; i < size; i++) {
      const l = dense[size * i + j] / pivot;
      for (let k = j + 1; k <= i; k++) {
        dense[size * i + k] -= l * dense[size * k + j];
      }
      side[i] -= l * side[j];
    }
  }
  for (let j = size - 1; j >= 0; j--) {
    let sum = side[j];
    for (let i = j + 1; i < size; i++) sum -= dense[size * i + j] * side[i];
    side[j] = sum / dense[(size + 1) * j];
  }
}
