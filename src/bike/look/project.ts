import * as THREE from "three";

/** Size of the cells which sort the triangles, mm */
const CELL = 8;
/** Of the drawings above the surface, mm */
export const LIFT = 0.25;
/** Behind the edge of the surface, to meet the drawing of the other side, mm */
const WRAP = 1;

/**
 * Point of a surface at two distances along the directions of a projection.
 * Beside the surface: its edge on the way to another point, when it is given.
 */
export type Projection = (
  a: number,
  b: number,
  towards?: [a: number, b: number],
) => THREE.Vector3;

/**
 * Projects flat drawings on a surface, whatever its shape: on the side that
 * faces a viewer who sees u to the right and v upwards. What is further than the
 * limit towards the viewer is ignored, as another tube in front.
 */
export function projector(
  geometry: THREE.BufferGeometry,
  u: THREE.Vector3,
  v: THREE.Vector3,
  limit = Infinity,
): Projection {
  const w = u.clone().cross(v);
  const position = geometry.getAttribute("position");
  const index = geometry.index!;
  const flat = new Float32Array(3 * position.count);
  const p = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i);
    flat.set([p.dot(u), p.dot(v), p.dot(w)], 3 * i);
  }
  const cells = new Map<string, number[]>();
  for (let i = 0; i < index.count; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => 3 * index.getX(i + k));
    const range = (k: number) => [
      Math.floor(Math.min(flat[a + k], flat[b + k], flat[c + k]) / CELL),
      Math.floor(Math.max(flat[a + k], flat[b + k], flat[c + k]) / CELL),
    ];
    const [[x0, x1], [y0, y1]] = [range(0), range(1)];
    for (let x = x0; x <= x1; x++) {
      for (let y = y0; y <= y1; y++) {
        const key = `${x},${y}`;
        const cell = cells.get(key);
        if (cell) cell.push(a, b, c);
        else cells.set(key, [a, b, c]);
      }
    }
  }
  const heightAt = (x: number, y: number) => {
    const cell =
      cells.get(`${Math.floor(x / CELL)},${Math.floor(y / CELL)}`) ?? [];
    let height = -Infinity;
    for (let i = 0; i < cell.length; i += 3) {
      const [a, b, c] = [cell[i], cell[i + 1], cell[i + 2]];
      const [bx, by] = [flat[b] - flat[a], flat[b + 1] - flat[a + 1]];
      const [cx, cy] = [flat[c] - flat[a], flat[c + 1] - flat[a + 1]];
      const area = bx * cy - by * cx;
      if (Math.abs(area) < 1e-9) continue;
      const [dx, dy] = [x - flat[a], y - flat[a + 1]];
      const s = (dx * cy - dy * cx) / area;
      const t = (bx * dy - by * dx) / area;
      if (s < -1e-6 || t < -1e-6 || s + t > 1 + 1e-6) continue;
      const h =
        flat[a + 2] +
        s * (flat[b + 2] - flat[a + 2]) +
        t * (flat[c + 2] - flat[a + 2]);
      if (h <= limit) height = Math.max(height, h);
    }
    return height;
  };
  let last = 0;
  return (x, y, towards) => {
    let height = heightAt(x, y);
    let lift = LIFT;
    if (height === -Infinity && towards) {
      // Halves the way between a point on the surface and one beside it
      let [on, beside] = [1, 0];
      const between = (t: number) => [
        x + t * (towards[0] - x),
        y + t * (towards[1] - y),
      ];
      for (let i = 0; i < 12; i++) {
        const t = (on + beside) / 2;
        const [a, b] = between(t);
        if (heightAt(a, b) > -Infinity) on = t;
        else beside = t;
      }
      const [edgeX, edgeY] = between(on);
      height = heightAt(edgeX, edgeY);
      // Around the edge, and out of the surface there
      const out = LIFT / (Math.hypot(x - edgeX, y - edgeY) || 1);
      [x, y] = [edgeX + out * (x - edgeX), edgeY + out * (y - edgeY)];
      lift = -WRAP;
    }
    // Beside the surface: as high as the last point which was on it
    if (height === -Infinity) height = last;
    last = height;
    return new THREE.Vector3()
      .addScaledVector(u, x)
      .addScaledVector(v, y)
      .addScaledVector(w, height + lift);
  };
}
