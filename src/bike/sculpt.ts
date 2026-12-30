import * as THREE from "three";
import type { Field } from "./shapes.ts";

/* Forged, cast or moulded parts, described by the distance to their surface */

/** Signed distance to the surface of a solid, negative inside */
export type Solid = (x: number, y: number, z: number) => number;

type Triple = [number, number, number];

/** Convex corner between two or three faces, rounded */
export function corner(a: number, b: number, c = -Infinity): number {
  const inside = Math.min(Math.max(a, b, c), 0);
  if (a < 0) a = 0;
  if (b < 0) b = 0;
  if (c < 0) c = 0;
  return inside + Math.sqrt(a * a + b * b + c * c);
}

/** Box with rounded edges */
export function box([cx, cy, cz]: Triple, [hx, hy, hz]: Triple, r = 1): Solid {
  return (x, y, z) => {
    const dx = Math.abs(x - cx) - hx + r;
    const dy = Math.abs(y - cy) - hy + r;
    const dz = Math.abs(z - cz) - hz + r;
    return corner(dx, dy, dz) - r;
  };
}

/** Round bar with spherical ends, which may get thinner */
export function pill(a: Triple, b: Triple, ra: number, rb = ra): Solid {
  const [dx, dy, dz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const square = dx * dx + dy * dy + dz * dz || 1;
  return (x, y, z) => {
    const px = x - a[0];
    const py = y - a[1];
    const pz = z - a[2];
    const raw = (px * dx + py * dy + pz * dz) / square;
    const t = raw < 0 ? 0 : raw > 1 ? 1 : raw;
    const ex = px - t * dx;
    const ey = py - t * dy;
    const ez = pz - t * dz;
    return Math.sqrt(ex * ex + ey * ey + ez * ez) - ra - (rb - ra) * t;
  };
}

/** Cylinder from a to b, with rounded edges */
export function barrel(a: Triple, b: Triple, radius: number, r = 0.8): Solid {
  const axis = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const length = Math.hypot(...axis);
  const [ux, uy, uz] = axis.map((v) => v / length);
  return (x, y, z) => {
    const px = x - a[0];
    const py = y - a[1];
    const pz = z - a[2];
    const along = px * ux + py * uy + pz * uz;
    const side = Math.sqrt(
      Math.max(0, px * px + py * py + pz * pz - along * along),
    );
    const dr = side - radius + r;
    const dl = Math.abs(along - length / 2) - length / 2 + r;
    return corner(dr, dl) - r;
  };
}

/** Cells of the outline of a polygon along its longest size, and around it */
const CELLS = 24;
const MARGIN = 6;

/** Distance to the outline of a polygon with rounded corners, positive inside */
export function polygonField(points: [number, number][], r = 0): Field {
  // Plain numbers for each side, as it is called hundreds of thousands times
  const all = Float64Array.from(
    points.flatMap(([bx, by], i) => {
      const [ax, ay] = points[(i + 1) % points.length];
      const [ex, ey] = [bx - ax, by - ay];
      return [ax, ay, ex, ey, 1 / (ex * ex + ey * ey)];
    }),
  );
  let [left, low, right, high] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y] of points) {
    left = Math.min(left, x);
    right = Math.max(right, x);
    low = Math.min(low, y);
    high = Math.max(high, y);
  }
  const size = Math.max(right - left, high - low) / CELLS;
  left -= MARGIN * size;
  low -= MARGIN * size;
  // Not worth it for a few sides
  const columns =
    points.length > 8 ? Math.ceil((right - left) / size) + MARGIN : 0;
  const rows = columns && Math.ceil((high - low) / size) + MARGIN;
  /** Sides which matter in each cell, once a point is asked there */
  const cells = new Array<typeof all | undefined>(columns * rows);
  /** Cells which are inside, but for the sides above */
  const within = new Uint8Array(columns * rows);

  const fill = (cell: number, column: number, row: number): typeof all => {
    const tiny = 1e-6 * size;
    const x0 = left + column * size - tiny;
    const y0 = low + row * size - tiny;
    const [x1, y1] = [x0 + size + 2 * tiny, y0 + size + 2 * tiny];
    const [x, y] = [(x0 + x1) / 2, (y0 + y1) / 2];
    const distances: number[] = [];
    let least = Infinity;
    for (let i = 0; i < all.length; i += 5) {
      const [wx, wy] = [x - all[i], y - all[i + 1]];
      const [ex, ey] = [all[i + 2], all[i + 3]];
      const t = Math.max(0, Math.min(1, (wx * ex + wy * ey) * all[i + 4]));
      const d = Math.hypot(wx - t * ex, wy - t * ey);
      distances.push(d);
      if (d < least) least = d;
    }
    // The closest side of the middle may be further from a corner, by half of a
    // diagonal, and another one closer to it by as much
    const reach = least + 1.001 * Math.SQRT2 * (x1 - x0);
    const kept: number[] = [];
    for (let i = 0; i < all.length; i += 5) {
      const [ax, ay] = [all[i], all[i + 1]];
      const [bx, by] = [ax + all[i + 2], ay + all[i + 3]];
      const [bottom, top] = [Math.min(ay, by), Math.max(ay, by)];
      // Is it on the right of the points, at their height?
      const never =
        y1 < bottom - tiny || y0 > top + tiny || x0 > Math.max(ax, bx) + tiny;
      const always =
        y0 > bottom + tiny && y1 < top - tiny && x1 < Math.min(ax, bx) - tiny;
      // A side without length has no distance: it was never the closest one
      if (!(distances[i / 5] > reach) || !(never || always))
        kept.push(...all.subarray(i, i + 5));
      else if (always) within[cell] ^= 1;
    }
    return (cells[cell] = Float64Array.from(kept));
  };

  // The last point is asked again by the next cells of an extruded shape
  let [lastX, lastY, last] = [NaN, NaN, 0];
  return (x, y) => {
    if (x === lastX && y === lastY) return last;
    let sides = all;
    let inside = false;
    const column = Math.floor((x - left) / size);
    const row = Math.floor((y - low) / size);
    if (column >= 0 && column < columns && row >= 0 && row < rows) {
      const cell = row * columns + column;
      sides = cells[cell] ?? fill(cell, column, row);
      inside = within[cell] === 1;
    }
    let square = Infinity;
    for (let i = 0; i < sides.length; i += 5) {
      const ex = sides[i + 2];
      const ey = sides[i + 3];
      const wx = x - sides[i];
      const wy = y - sides[i + 1];
      const raw = (wx * ex + wy * ey) * sides[i + 4];
      const t = raw < 0 ? 0 : raw > 1 ? 1 : raw;
      const px = wx - t * ex;
      const py = wy - t * ey;
      const d = px * px + py * py;
      if (d < square) square = d;
      if (wy < 0 !== wy < ey && wx < (wy * ex) / ey) inside = !inside;
    }
    lastX = x;
    lastY = y;
    last = (inside ? 1 : -1) * Math.sqrt(square) + r;
    return last;
  };
}

/** Flat shape between two heights, with rounded edges */
export function slab(field: Field, z0: number, z1: number, r = 1): Solid {
  const [middle, half] = [(z0 + z1) / 2, (z1 - z0) / 2];
  return (x, y, z) => {
    const d = r - field(x, y);
    const h = Math.abs(z - middle) - half + r;
    return corner(d, h) - r;
  };
}

/** Solids melted together; k: size of the fillets */
export function melt(k: number, ...solids: Solid[]): Solid {
  return (x, y, z) => {
    let d = solids[0](x, y, z);
    for (let i = 1; i < solids.length; i++) {
      const e = solids[i](x, y, z);
      const h = k > 0 ? Math.max(k - Math.abs(d - e), 0) / k : 0;
      d = Math.min(d, e) - (h * h * k) / 4;
    }
    return d;
  };
}

/** A solid without others; k: size of the rounded edges */
export function carve(k: number, solid: Solid, ...tools: Solid[]): Solid {
  return (x, y, z) => {
    let d = solid(x, y, z);
    for (const tool of tools) {
      const e = -tool(x, y, z);
      const h = Math.max(k - Math.abs(d - e), 0) / k;
      d = Math.max(d, e) + (h * h * k) / 4;
    }
    return d;
  };
}

/** Same solid, in the axes of an object placed by a matrix without scale */
export function placed(matrix: THREE.Matrix4, solid: Solid): Solid {
  const e = matrix.clone().invert().elements;
  return (x, y, z) =>
    solid(
      e[0] * x + e[4] * y + e[8] * z + e[12],
      e[1] * x + e[5] * y + e[9] * z + e[13],
      e[2] * x + e[6] * y + e[10] * z + e[14],
    );
}

/** Mesh of a solid, as it goes from a worker to the page */
export interface Mould {
  positions: Float32Array;
  normals: Float32Array;
  index: Uint32Array;
}

/**
 * Meshes already computed, here or in a worker. The key has the distances from
 * the surface all over the solid: any change of its shape gives another key.
 */
export const moulds = new Map<string, Mould>();

/** A copy, as the parts move and mirror their geometry */
function cast({ positions, normals, index }: Mould): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.BufferAttribute(positions.slice(), 3),
  );
  geometry.setAttribute(
    "normal",
    new THREE.BufferAttribute(normals.slice(), 3),
  );
  geometry.setIndex(new THREE.BufferAttribute(index.slice(), 1));
  return geometry;
}

/** Cells skipped at once, when they are far from the surface */
const BLOCK = 5;

/**
 * Mesh of a solid inside bounds, one vertex per cell which its surface crosses.
 * The vertices are put on the surface, whose slope gives the normals.
 */
export function sculpt(
  solid: Solid,
  [x0, y0, z0, x1, y1, z1]: [number, number, number, number, number, number],
  cell = 1,
): THREE.BufferGeometry {
  const [nx, ny, nz] = [x1 - x0, y1 - y0, z1 - z0].map(
    (size) => Math.ceil(size / cell / BLOCK) * BLOCK + 1,
  );
  const centres: number[] = [];
  const half = BLOCK / 2;
  // FNV-1a, on the bits of the distances
  let hash = 0x811c9dc5;
  const float = new Float32Array(1);
  const bits = new Uint32Array(float.buffer);
  for (let bk = 0; bk < nz; bk += BLOCK) {
    for (let bj = 0; bj < ny; bj += BLOCK) {
      for (let bi = 0; bi < nx; bi += BLOCK) {
        const far = solid(
          x0 + (bi + half) * cell,
          y0 + (bj + half) * cell,
          z0 + (bk + half) * cell,
        );
        centres.push(far);
        float[0] = far;
        hash = Math.imul(hash ^ bits[0], 0x01000193);
        hash ^= hash >>> 15;
      }
    }
  }
  const key = [x0, y0, z0, x1, y1, z1, cell, hash].join();
  const known = moulds.get(key);
  if (known) return cast(known);

  const values = new Float32Array(nx * ny * nz);
  const id = (i: number, j: number, k: number) => (k * ny + j) * nx + i;
  const layer = nx * ny;
  const reach = (BLOCK / 2 + 1) * cell * Math.sqrt(3) * 1.15;
  /** Blocks which the surface may cross */
  const near: [number, number, number][] = [];
  let block = 0;
  for (let bk = 0; bk < nz; bk += BLOCK) {
    for (let bj = 0; bj < ny; bj += BLOCK) {
      for (let bi = 0; bi < nx; bi += BLOCK) {
        const far = centres[block++];
        const skipped = Math.abs(far) > reach;
        if (!skipped) near.push([bi, bj, bk]);
        const size = Math.min(BLOCK, nz - bk);
        for (let j = bj; j < Math.min(bj + BLOCK, ny); j++) {
          for (let i = bi; i < Math.min(bi + BLOCK, nx); i++) {
            // Along z, as many shapes have the same outline all along
            const column = id(i, j, bk);
            for (let k = 0; k < size; k++) {
              const d = skipped
                ? far
                : solid(x0 + i * cell, y0 + j * cell, z0 + (bk + k) * cell);
              values[column + k * layer] = d;
              // The next ones are on the same side, more than a cell away
              let same = Math.floor(Math.abs(d) / (1.3 * cell) - 1);
              while (same-- > 0 && k + 1 < size)
                values[column + ++k * layer] = d;
            }
          }
        }
      }
    }
  }

  const positions: number[] = [];
  const normals: number[] = [];
  const index: number[] = [];
  const vertices = new Int32Array(values.length).fill(-1);
  const normal = new THREE.Vector3();
  const e = cell * 0.25;
  const slope = (x: number, y: number, z: number) => {
    // From the corners of a tetrahedron
    const a = solid(x + e, y - e, z - e);
    const b = solid(x - e, y - e, z + e);
    const c = solid(x - e, y + e, z - e);
    const d = solid(x + e, y + e, z + e);
    normal.set(a - b - c + d, d + c - a - b, b + d - a - c).normalize();
  };
  const steps = [1, nx, nx * ny];
  for (const [bi, bj, bk] of near) {
    for (let k = bk; k < Math.min(bk + BLOCK, nz - 1); k++) {
      for (let j = bj; j < Math.min(bj + BLOCK, ny - 1); j++) {
        for (let i = bi; i < Math.min(bi + BLOCK, nx - 1); i++) {
          const origin = id(i, j, k);
          const first = values[origin] < 0;
          let crossed = false;
          for (let c = 1; c < 8 && !crossed; c++) {
            const corner =
              origin + (c & 1) + ((c >> 1) & 1) * nx + (c >> 2) * layer;
            crossed = values[corner] < 0 !== first;
          }
          if (!crossed) continue;
          const p = [0, 0, 0];
          let crossings = 0;
          for (let axis = 0; axis < 3; axis++) {
            const [u, v] = [(axis + 1) % 3, (axis + 2) % 3];
            for (let c = 0; c < 4; c++) {
              const [du, dv] = [c & 1, c >> 1];
              const from = origin + du * steps[u] + dv * steps[v];
              const [a, b] = [values[from], values[from + steps[axis]]];
              if (a < 0 === b < 0) continue;
              p[axis] += a / (a - b);
              p[u] += du;
              p[v] += dv;
              crossings++;
            }
          }
          let [x, y, z] = [
            x0 + (i + p[0] / crossings) * cell,
            y0 + (j + p[1] / crossings) * cell,
            z0 + (k + p[2] / crossings) * cell,
          ];
          slope(x, y, z);
          for (let n = 0; n < 2; n++) {
            const d = Math.max(-cell / 2, Math.min(cell / 2, solid(x, y, z)));
            x -= normal.x * d;
            y -= normal.y * d;
            z -= normal.z * d;
          }
          slope(x, y, z);
          vertices[origin] = positions.length / 3;
          positions.push(x, y, z);
          normals.push(normal.x, normal.y, normal.z);
        }
      }
    }
  }
  for (const [bi, bj, bk] of near) {
    for (let k = Math.max(1, bk); k < Math.min(bk + BLOCK, nz - 1); k++) {
      for (let j = Math.max(1, bj); j < Math.min(bj + BLOCK, ny - 1); j++) {
        for (let i = Math.max(1, bi); i < Math.min(bi + BLOCK, nx - 1); i++) {
          const origin = id(i, j, k);
          const start = values[origin] < 0;
          for (let axis = 0; axis < 3; axis++) {
            if (start === values[origin + steps[axis]] < 0) continue;
            const [u, v] = [steps[(axis + 1) % 3], steps[(axis + 2) % 3]];
            const a = vertices[origin];
            const b = vertices[origin - u];
            const c = vertices[origin - u - v];
            const d = vertices[origin - v];
            if (Math.min(a, b, c, d) < 0) continue;
            // Cut along the edges and not across them: the normals of both ends
            // of the diagonal have to be close
            const alike = (p: number, q: number) =>
              normals[3 * p] * normals[3 * q] +
              normals[3 * p + 1] * normals[3 * q + 1] +
              normals[3 * p + 2] * normals[3 * q + 2];
            const [p, q, r, s] =
              alike(a, c) >= alike(b, d) ? [a, b, c, d] : [b, c, d, a];
            if (start) index.push(p, q, r, p, r, s);
            else index.push(p, r, q, p, s, r);
          }
        }
      }
    }
  }
  const mould = {
    positions: Float32Array.from(positions),
    normals: Float32Array.from(normals),
    index: Uint32Array.from(index),
  };
  moulds.set(key, mould);
  return cast(mould);
}
