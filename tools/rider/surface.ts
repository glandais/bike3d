/* A mesh whose vertices carry numbers, which it can cut and refine */

/** Numbers of a vertex: they are all mixed when an edge is cut */
export interface Vertex {
  /** Place, cm */
  p: number[];
  /** Weight of each joint */
  w: Map<number, number>;
  /** Move of each corrective shape, three numbers each */
  b: Float32Array;
  /** Tint */
  c: number[];
  /** Out of the body, kept from before the cuts and their tiny triangles */
  n: number[];
}

export type Triangle = [number, number, number];
export type Field = (v: Vertex) => number;

const mixOf = (a: Vertex, b: Vertex, t: number): Vertex => {
  const mix = (x: number, y: number) => x + (y - x) * t;
  const w = new Map<number, number>();
  for (const [j, v] of a.w) w.set(j, v * (1 - t));
  for (const [j, v] of b.w) w.set(j, (w.get(j) ?? 0) + v * t);
  return {
    p: a.p.map((x, i) => mix(x, b.p[i])),
    c: a.c.map((x, i) => mix(x, b.c[i])),
    n: unit(a.n.map((x, i) => mix(x, b.n[i]))),
    b: a.b.map((x, i) => mix(x, b.b[i])),
    w,
  };
};

export const sub = (a: number[], b: number[]) => a.map((x, i) => x - b[i]);
export const dot = (a: number[], b: number[]) =>
  a.reduce((sum, x, i) => sum + x * b[i], 0);
export const cross = (a: number[], b: number[]) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const unit = (a: number[]) => {
  const n = Math.hypot(...a) || 1;
  return a.map((x) => x / n);
};

export class Surface {
  vertices: Vertex[];
  triangles: Triangle[];

  constructor(vertices: Vertex[], triangles: Triangle[]) {
    this.vertices = vertices;
    this.triangles = triangles;
  }

  normals(): number[][] {
    const n = this.vertices.map(() => [0, 0, 0]);
    for (const t of this.triangles) {
      const [a, b, c] = t.map((i) => this.vertices[i].p);
      const f = cross(sub(b, a), sub(c, a));
      for (const i of t) for (let k = 0; k < 3; k++) n[i][k] += f[k];
    }
    return n.map(unit);
  }

  /** Cuts edges, each at its own place, and the triangles which have them */
  private split(place: (a: number, b: number) => Vertex | null): void {
    const cuts = new Map<string, number | null>();
    const cut = (a: number, b: number): number | null => {
      const key = a < b ? `${a} ${b}` : `${b} ${a}`;
      if (!cuts.has(key)) {
        const v = place(Math.min(a, b), Math.max(a, b));
        cuts.set(key, v ? this.vertices.push(v) - 1 : null);
      }
      return cuts.get(key)!;
    };
    const far = (a: number, b: number) =>
      Math.hypot(...sub(this.vertices[a].p, this.vertices[b].p));
    const done: Triangle[] = [];
    for (const [a, b, c] of this.triangles) {
      const [x, y, z] = [cut(a, b), cut(b, c), cut(c, a)];
      const n = [x, y, z].filter((v) => v !== null).length;
      if (n === 0) done.push([a, b, c]);
      else if (n === 3) {
        done.push([a, x!, z!], [x!, b, y!], [z!, y!, c], [x!, y!, z!]);
      } else {
        // Turned so that the first edge is cut, and the last one is not
        const [p, q, r, u, v] =
          n === 1
            ? x !== null
              ? [a, b, c, x, null]
              : y !== null
                ? [b, c, a, y, null]
                : [c, a, b, z, null]
            : z === null
              ? [a, b, c, x, y]
              : x === null
                ? [b, c, a, y, z]
                : [c, a, b, z, x];
        if (v === null) done.push([p, u!, r], [u!, q, r]);
        else {
          done.push([u!, q, v]);
          if (far(p, v) < far(u!, r)) done.push([p, u!, v], [p, v, r]);
          else done.push([p, u!, r], [u!, v, r]);
        }
      }
    }
    this.triangles = done;
  }

  /** Halves the edges which are longer than wanted, on a curved surface */
  refine(longest: (p: number[]) => number): void {
    const n = this.normals();
    this.split((a, b) => {
      const [u, v] = [this.vertices[a], this.vertices[b]];
      const edge = sub(v.p, u.p);
      const middle = mixOf(u, v, 0.5);
      if (Math.hypot(...edge) < longest(middle.p)) return null;
      // Curved PN triangles, of Vlachos
      const [p, q] = [dot(edge, n[a]) / 8, -dot(edge, n[b]) / 8];
      middle.p = middle.p.map((x, k) => x - p * n[a][k] - q * n[b][k]);
      return middle;
    });
  }

  /** Cuts along the line where a field changes of sign */
  cut(field: Field): void {
    const value = this.vertices.map(field);
    // A vertex which is almost on the line goes on it: no thin triangles. Never
    // further than a part of its shortest edge, or small ones would be crushed
    const reach = this.vertices.map(() => 1);
    for (const t of this.triangles) {
      t.forEach((a, k) => {
        const b = t[(k + 1) % 3];
        const long = Math.hypot(...sub(this.vertices[a].p, this.vertices[b].p));
        reach[a] = Math.min(reach[a], 0.3 * long);
        reach[b] = Math.min(reach[b], 0.3 * long);
      });
    }
    this.vertices.forEach((v, i) => {
      if (value[i] === 0 || Math.abs(value[i]) > 1) return;
      const slope = [0, 1, 2].map((c) => {
        const p = v.p.map((x, k) => (k === c ? x + 1e-3 : x));
        return (field({ ...v, p }) - value[i]) / 1e-3;
      });
      const by = value[i] / dot(slope, slope);
      if (Math.abs(by) * Math.hypot(...slope) > reach[i]) return;
      v.p = v.p.map((x, k) => x - by * slope[k]);
      value[i] = 0;
    });
    this.split((a, b) => {
      if (value[a] * value[b] >= 0) return null;
      const t = value[a] / (value[a] - value[b]);
      return mixOf(this.vertices[a], this.vertices[b], t);
    });
  }
}
