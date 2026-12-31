import * as THREE from "three";

/*
 * Top of a saddle, for the body which sits on it: a grid of heights, mm. Both
 * sides are the same; the axes are the ones of the bike, from the saddle.
 */

const STEP = 3;
/** From the back to the front, and from the middle to the side */
const [BACK, FRONT, SIDE] = [-165, 195, 90];
const COLUMNS = Math.round((FRONT - BACK) / STEP) + 1;
const ROWS = Math.round(SIDE / STEP) + 1;

export class Seat {
  private readonly tops = new Float32Array(COLUMNS * ROWS).fill(-Infinity);
  /** Half width of each column, 0 when there is no saddle */
  private readonly widths = new Float32Array(COLUMNS);

  constructor(saddle: THREE.Object3D) {
    saddle.updateWorldMatrix(true, true);
    const from = saddle.matrixWorld.clone().invert();
    const corners = [0, 1, 2].map(() => new THREE.Vector3());
    saddle.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const { index, attributes } = o.geometry as THREE.BufferGeometry;
      const matrix = from.clone().multiply(o.matrixWorld);
      const count = (index ?? attributes.position).count;
      for (let t = 0; t + 2 < count; t += 3) {
        corners.forEach((p, k) =>
          p
            .fromBufferAttribute(
              attributes.position,
              index ? index.getX(t + k) : t + k,
            )
            .applyMatrix4(matrix),
        );
        this.cover(corners);
      }
    });
    for (let i = 0; i < COLUMNS; i++) {
      let last = -1;
      for (let j = 0; j < ROWS; j++)
        if (this.tops[i * ROWS + j] > -1e3) last = j;
      this.widths[i] = last < 1 ? 0 : last * STEP;
      // Over a hole in the middle, as high as its edge
      for (let j = last - 1; j >= 0; j--) {
        const at = i * ROWS + j;
        if (this.tops[at] < this.tops[at + 1] - 6)
          this.tops[at] = this.tops[at + 1];
      }
      // Outside, as its edge
      for (let j = last + 1; last >= 0 && j < ROWS; j++)
        this.tops[i * ROWS + j] = this.tops[i * ROWS + last];
    }
    this.extend();
  }

  /** Columns without a saddle are as high as the next ones which have it */
  private extend(): void {
    const { widths, tops } = this;
    const full = Array.from(widths.keys()).filter((i) => widths[i] > 0);
    if (!full.length) return;
    for (let i = 0; i < COLUMNS; i++) {
      if (widths[i]) continue;
      const near = full.reduce((a, b) =>
        Math.abs(b - i) < Math.abs(a - i) ? b : a,
      );
      tops.copyWithin(i * ROWS, near * ROWS, (near + 1) * ROWS);
    }
  }

  /** A triangle hides what is under it */
  private cover([a, b, c]: THREE.Vector3[]): void {
    const area = (b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z);
    if (Math.abs(area) < 1e-6) return;
    const first = (v: number) => Math.max(0, Math.ceil((v - BACK) / STEP));
    const last = Math.min(
      COLUMNS - 1,
      Math.floor((Math.max(a.x, b.x, c.x) - BACK) / STEP),
    );
    const [low, high] = [Math.min(a.z, b.z, c.z), Math.max(a.z, b.z, c.z)];
    for (let i = first(Math.min(a.x, b.x, c.x)); i <= last; i++) {
      const x = BACK + i * STEP;
      for (let k = Math.ceil(low / STEP); k * STEP <= high; k++) {
        const j = Math.abs(k);
        if (j >= ROWS) continue;
        const z = k * STEP;
        const u = ((x - a.x) * (c.z - a.z) - (c.x - a.x) * (z - a.z)) / area;
        const v = ((b.x - a.x) * (z - a.z) - (x - a.x) * (b.z - a.z)) / area;
        if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) continue;
        const y = a.y + u * (b.y - a.y) + v * (c.y - a.y);
        const at = i * ROWS + j;
        if (y > this.tops[at]) this.tops[at] = y;
      }
    }
  }

  /** Half of the width there */
  width(x: number): number {
    const at = (x - BACK) / STEP;
    const i = Math.floor(at);
    if (i < 0 || i >= COLUMNS - 1) return 0;
    const { widths } = this;
    return widths[i] + (at - i) * (widths[i + 1] - widths[i]);
  }

  /** Height of the top, from the middle of the rails; within the width */
  top(x: number, z: number): number {
    const i = Math.min(Math.max(Math.round((x - BACK) / STEP), 0), COLUMNS - 1);
    const at = Math.min(Math.abs(z) / STEP, ROWS - 1.001);
    const j = Math.floor(at);
    const [a, b] = [this.tops[i * ROWS + j], this.tops[i * ROWS + j + 1]];
    return a + (at - j) * (b - a);
  }
}

const known = new WeakMap<THREE.BufferGeometry, Seat>();

/** Drawn once for each saddle */
export function seatOf(saddle: THREE.Object3D): Seat | null {
  let first: THREE.BufferGeometry | null = null;
  saddle.traverse((o) => {
    if (o instanceof THREE.Mesh) first ??= o.geometry as THREE.BufferGeometry;
  });
  if (!first) return null;
  const seat = known.get(first) ?? new Seat(saddle);
  known.set(first, seat);
  return seat;
}
