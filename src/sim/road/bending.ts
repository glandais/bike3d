/**
 * Symmetric linear system of a closed chain: one unknown for each pin, coupled
 * with the two next ones around the loop.
 */
export class BendingSystem {
  readonly n: number;
  readonly diagonal: Float64Array;
  /** Between the pins i and i + 1, then i and i + 2 */
  readonly next: Float64Array;
  readonly skip: Float64Array;
  /** Right hand side, then the solution */
  readonly side: Float64Array;
  /** Couplings of each pin with the last two */
  private readonly far: Float64Array;

  constructor(n: number) {
    this.n = n;
    this.diagonal = new Float64Array(n);
    this.next = new Float64Array(n);
    this.skip = new Float64Array(n);
    this.side = new Float64Array(n);
    this.far = new Float64Array(2 * n);
  }

  /** LDLt: the last two pins close the loop. The matrix is destroyed */
  solve(): void {
    const { n, diagonal, next, skip, side, far } = this;
    const m = n - 2;
    const l = n - 1;
    far.fill(0);
    far[0] += skip[m];
    far[1] += next[l];
    far[3] += skip[l];
    far[2 * (m - 2)] += skip[m - 2];
    far[2 * (m - 1)] += next[m - 1];
    far[2 * (m - 1) + 1] += skip[m - 1];
    skip[m - 2] = next[m - 1] = skip[m - 1] = 0;
    let a = diagonal[m];
    let b = next[m];
    let c = diagonal[l];
    let s = side[m];
    let t = side[l];
    for (let i = 0; i < m; i++) {
      const pivot = 1 / diagonal[i];
      const e = next[i] * pivot;
      const f = skip[i] * pivot;
      const x = far[2 * i];
      const y = far[2 * i + 1];
      const value = side[i];
      if (i + 1 < m) {
        diagonal[i + 1] -= e * next[i];
        next[i + 1] -= f * next[i];
        far[2 * i + 2] -= e * x;
        far[2 * i + 3] -= e * y;
        side[i + 1] -= e * value;
      }
      if (i + 2 < m) {
        diagonal[i + 2] -= f * skip[i];
        far[2 * i + 4] -= f * x;
        far[2 * i + 5] -= f * y;
        side[i + 2] -= f * value;
      }
      a -= x * x * pivot;
      b -= x * y * pivot;
      c -= y * y * pivot;
      s -= x * value * pivot;
      t -= y * value * pivot;
    }
    const determinant = a * c - b * b;
    const u = (c * s - b * t) / determinant;
    const v = (a * t - b * s) / determinant;
    side[m] = u;
    side[l] = v;
    for (let i = m - 1; i >= 0; i--) {
      let sum = side[i] - far[2 * i] * u - far[2 * i + 1] * v;
      if (i + 1 < m) sum -= next[i] * side[i + 1];
      if (i + 2 < m) sum -= skip[i] * side[i + 2];
      side[i] = sum / diagonal[i];
    }
  }
}
