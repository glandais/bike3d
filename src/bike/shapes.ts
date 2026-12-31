import * as THREE from "three";
import { toCreasedNormals } from "three/addons/utils/BufferGeometryUtils.js";
import type { Point } from "../geometry.ts";

export const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/** Side view point to 3D, z: lateral position (positive: drive side) */
export const at = (p: Point, z = 0) => new THREE.Vector3(p.x, p.y, z);

export const curveThrough = (
  points: THREE.Vector3[],
): THREE.Curve<THREE.Vector3> =>
  points.length === 2
    ? new THREE.LineCurve3(points[0], points[1])
    : new THREE.CatmullRomCurve3(points, false, "centripetal");

/** Smooth interpolation between [t, value] keys */
export function keyed(...keys: [number, number][]): (t: number) => number {
  return (t) => {
    if (t <= keys[0][0]) return keys[0][1];
    for (let i = 1; i < keys.length; i++) {
      const [t1, v1] = keys[i];
      if (t <= t1) {
        const [t0, v0] = keys[i - 1];
        return v0 + (v1 - v0) * THREE.MathUtils.smoothstep(t, t0, t1);
      }
    }
    return keys[keys.length - 1][1];
  };
}

/** Curve through [t, value] keys, without the flat steps of `keyed` */
export function splined(...keys: [number, number][]): (t: number) => number {
  const slope = (i: number, j: number) =>
    (keys[j][1] - keys[i][1]) / (keys[j][0] - keys[i][0]);
  const last = keys.length - 1;
  const slopes = keys.map((_, i) => {
    if (i === 0) return slope(0, 1);
    if (i === last) return slope(last - 1, last);
    const [a, b] = [slope(i - 1, i), slope(i, i + 1)];
    // Harmonic mean: never goes beyond the keys
    return a * b > 0 ? (2 * a * b) / (a + b) : 0;
  });
  return (t) => {
    if (t <= keys[0][0]) return keys[0][1];
    if (t >= keys[last][0]) return keys[last][1];
    const i = keys.findIndex(([k]) => k > t) - 1;
    const [t0, v0] = keys[i];
    const [t1, v1] = keys[i + 1];
    const d = t1 - t0;
    const k = (t - t0) / d;
    const [k2, k3] = [k * k, k * k * k];
    return (
      v0 * (2 * k3 - 3 * k2 + 1) +
      v1 * (3 * k2 - 2 * k3) +
      slopes[i] * d * (k3 - 2 * k2 + k) +
      slopes[i + 1] * d * (k3 - k2)
    );
  };
}

/** Cross section: [side, up] for a position along the curve and an angle */
export type Section = (t: number, theta: number) => [number, number];

type Size = number | ((t: number) => number);
const sizeAt = (s: Size, t: number) => (typeof s === "number" ? s : s(t));

/** Superellipse of half sizes a (side) and b (up); n = 2: ellipse */
export function ellipse(a: Size, b: Size = a, n = 2): Section {
  const pow = (v: number) => Math.sign(v) * Math.abs(v) ** (2 / n);
  return (t, theta) => [
    sizeAt(a, t) * pow(Math.cos(theta)),
    sizeAt(b, t) * pow(Math.sin(theta)),
  ];
}

/** Always the same, or for a position along the curve */
type Side = THREE.Vector3 | ((t: number) => THREE.Vector3);

export interface SweepOptions {
  section: Section;
  /** Direction of the section "side" axis; default: minimal twist frames */
  side?: Side;
  segments?: number;
  radial?: number;
}

function sweepFrames(
  curve: THREE.Curve<THREE.Vector3>,
  segments: number,
  side?: Side,
) {
  const minimalTwist = side ? undefined : curve.computeFrenetFrames(segments);
  return Array.from({ length: segments + 1 }, (_, i) => {
    const t = i / segments;
    const tangent = curve.getTangentAt(t);
    const wanted = typeof side === "function" ? side(t) : side;
    const s = wanted
      ? wanted
          .clone()
          .addScaledVector(tangent, -wanted.dot(tangent))
          .normalize()
      : minimalTwist!.normals[i];
    return { t, center: curve.getPointAt(t), s, up: s.clone().cross(tangent) };
  });
}

/** Tube with an arbitrary, varying cross section, closed at both ends */
export function sweep(
  curve: THREE.Curve<THREE.Vector3>,
  { section, side, segments = 48, radial = 32 }: SweepOptions,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const index: number[] = [];
  const frames = sweepFrames(curve, segments, side);
  for (const { t, center, s, up } of frames) {
    for (let j = 0; j < radial; j++) {
      const [a, b] = section(t, (2 * Math.PI * j) / radial);
      const p = center.clone().addScaledVector(s, a).addScaledVector(up, b);
      positions.push(p.x, p.y, p.z);
    }
  }
  for (let i = 0; i < segments; i++) {
    for (let j = 0; j < radial; j++) {
      const k = (j + 1) % radial;
      const a = i * radial + j;
      const b = a + radial;
      const c = (i + 1) * radial + k;
      const d = i * radial + k;
      index.push(a, b, d, b, c, d);
    }
  }
  // Caps have their own vertices, to keep a crisp edge
  for (const [ring, flip] of [
    [0, false],
    [segments, true],
  ] as const) {
    const start = positions.length / 3;
    const { center } = frames[ring];
    positions.push(center.x, center.y, center.z);
    for (let j = 0; j < radial * 3; j++) {
      positions.push(positions[ring * radial * 3 + j]);
    }
    for (let j = 0; j < radial; j++) {
      const a = start + 1 + j;
      const b = start + 1 + ((j + 1) % radial);
      index.push(start, flip ? b : a, flip ? a : b);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(positions, 3),
  );
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/** Textured patch lying on the side of a sweep, for decals */
export function sweepDecal(
  curve: THREE.Curve<THREE.Vector3>,
  section: Section,
  side: THREE.Vector3,
  [t0, t1]: [number, number],
  halfAngle: number,
  driveSide: boolean,
): THREE.BufferGeometry {
  const nt = 40;
  const na = 12;
  const positions: number[] = [];
  const uvs: number[] = [];
  const index: number[] = [];
  const offset = 0.4;
  for (let i = 0; i <= nt; i++) {
    const u = i / nt;
    const t = t0 + (t1 - t0) * u;
    const tangent = curve.getTangentAt(t);
    const s = side
      .clone()
      .addScaledVector(tangent, -side.dot(tangent))
      .normalize();
    const up = s.clone().cross(tangent);
    const center = curve.getPointAt(t);
    for (let j = 0; j <= na; j++) {
      const v = j / na;
      const theta = (driveSide ? 0 : Math.PI) + halfAngle * (2 * v - 1);
      const [a, b] = section(t, theta);
      const k = 1 + offset / Math.hypot(a, b);
      const p = center
        .clone()
        .addScaledVector(s, a * k)
        .addScaledVector(up, b * k);
      positions.push(p.x, p.y, p.z);
      uvs.push(driveSide ? u : 1 - u, driveSide ? v : 1 - v);
    }
  }
  for (let i = 0; i < nt; i++) {
    for (let j = 0; j < na; j++) {
      const a = i * (na + 1) + j;
      const b = a + na + 1;
      index.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(positions, 3),
  );
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * Solid of revolution around the z axis, from a closed [radius, z] profile.
 * Profile corners sharper than the crease angle (radians) stay crisp.
 */
export function turned(
  profile: [number, number][],
  { segments = 64, crease = 0.6 } = {},
): THREE.BufferGeometry {
  const n = profile.length;
  let area = 0;
  profile.forEach(([r0, z0], i) => {
    const [r1, z1] = profile[(i + 1) % n];
    area += r0 * z1 - r1 * z0;
  });
  // Counterclockwise profile: the outside is at the right of each edge
  const points = area < 0 ? [...profile].reverse() : profile;
  const edgeNormals = points.map(([r0, z0], i) => {
    const [r1, z1] = points[(i + 1) % n];
    return new THREE.Vector2(z1 - z0, r0 - r1).normalize();
  });
  const cornerNormal = (edge: number, neighbor: number) => {
    const a = edgeNormals[edge];
    const b = edgeNormals[neighbor];
    return a.dot(b) > Math.cos(crease) ? a.clone().add(b).normalize() : a;
  };

  const positions: number[] = [];
  const normals: number[] = [];
  const index: number[] = [];
  for (let i = 0; i < n; i++) {
    const next = (i + 1) % n;
    // Edges on the axis have no surface
    if (points[i][0] === 0 && points[next][0] === 0) continue;
    const base = positions.length / 3;
    const ends = [
      { point: points[i], normal: cornerNormal(i, (i + n - 1) % n) },
      { point: points[next], normal: cornerNormal(i, next) },
    ];
    for (let k = 0; k < segments; k++) {
      const angle = (2 * Math.PI * k) / segments;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      for (const { point, normal } of ends) {
        positions.push(point[0] * cos, point[0] * sin, point[1]);
        normals.push(normal.x * cos, normal.x * sin, normal.y);
      }
      const a = base + 2 * k;
      const b = base + 2 * ((k + 1) % segments);
      index.push(a, b, b + 1, a, b + 1, a + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(positions, 3),
  );
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geometry.setIndex(index);
  return geometry;
}

/** Cylinder along z with chamfered edges */
export function disc(
  radius: number,
  z0: number,
  z1: number,
  { hole = 0, chamfer = Math.min(1, (z1 - z0) / 4), segments = 48 } = {},
): THREE.BufferGeometry {
  return turned(
    [
      [hole, z0],
      [radius - chamfer, z0],
      [radius, z0 + chamfer],
      [radius, z1 - chamfer],
      [radius - chamfer, z1],
      [hole, z1],
    ],
    { segments },
  );
}

/** Extrude an xy shape between z0 and z1 */
export function plate(
  shape: THREE.Shape,
  z0: number,
  z1: number,
  bevel = 0,
  curveSegments = 24,
): THREE.BufferGeometry {
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: z1 - z0 - 2 * bevel,
    bevelEnabled: bevel > 0,
    bevelSize: bevel,
    bevelOffset: -bevel,
    bevelThickness: bevel,
    bevelSegments: 3,
    curveSegments,
  });
  geometry.translate(0, 0, z0 + bevel);
  return geometry;
}

/** Signed distance to the outline of a flat shape, positive inside; or height */
export type Field = (x: number, y: number) => number;

/** Same shape on both sides of the x axis */
export const symmetric = (points: [number, number][]): [number, number][] => [
  ...points.map(([x, y]): [number, number] => [x, -y]),
  ...[...points].reverse(),
];

/** Union of two shapes with a fillet; k: size of the fillet */
export function blend(a: number, b: number, k: number): number {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.max(a, b) + (h * h * k) / 4;
}

/** Distance to the outline of a bar getting wider or thinner */
export function bar(
  [ax, ay]: [number, number],
  [bx, by]: [number, number],
  wa: number,
  wb = wa,
): Field {
  const [dx, dy] = [bx - ax, by - ay];
  const square = dx * dx + dy * dy;
  return (x, y) => {
    const t = THREE.MathUtils.clamp(
      ((x - ax) * dx + (y - ay) * dy) / square,
      0,
      1,
    );
    return (
      THREE.MathUtils.lerp(wa, wb, t) -
      Math.hypot(x - ax - t * dx, y - ay - t * dy)
    );
  };
}

/** How much a surface falls at a distance d of an edge rounded to a radius r */
export const roundOff = (d: number, r: number): number =>
  d >= r ? 0 : r - Math.sqrt(r * r - (r - Math.max(d, 0)) ** 2);

/**
 * Solid between two heights, inside an outline: for forged or molded parts.
 * The mesh follows the lines at the given distances of the outline, to have
 * clean rounded edges.
 */
export function relief(
  inside: Field,
  [x0, y0, x1, y1]: [number, number, number, number],
  {
    top,
    bottom,
    step = 3,
    edges = [],
    ridged = false,
  }: {
    top: Field;
    bottom: Field;
    step?: number;
    edges?: number[];
    /** Cuts the cells of the mesh along the ridges of the top, not across */
    ridged?: boolean;
  },
): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const index: number[] = [];
  const slope = (f: Field, x: number, y: number) => [
    (f(x + 0.1, y) - f(x - 0.1, y)) * 5,
    (f(x, y + 0.1) - f(x, y - 0.1)) * 5,
  ];
  const add = (p: number[], n: number[]) => {
    const length = Math.hypot(...n) || 1;
    normals.push(...n.map((v) => v / length));
    return positions.push(...p) / 3 - 1;
  };
  /** Corner of the mesh, d: distance to the outline */
  interface Corner {
    key: number;
    x: number;
    y: number;
    d: number;
  }
  // On the top and the bottom, then on the side for the corners of the outline
  const seen = new Map<number, number>();
  const vertex = ({ key, x, y, d }: Corner) => {
    const known = seen.get(key);
    if (known !== undefined) return known;
    const outline = d === 0;
    const [ex, ey] = outline ? slope(inside, x, y) : [0, 0];
    // The rounded edges are vertical on the outline: look just inside
    const [sx, sy] = [x + ex * 0.3, y + ey * 0.3];
    const [high, low] = [top(x, y), bottom(x, y)];
    const [tx, ty] = slope(top, sx, sy);
    const [bx, by] = slope(bottom, sx, sy);
    const first = add([x, y, high], [-tx, -ty, 1]);
    add([x, y, low], [bx, by, -1]);
    if (outline) {
      add([x, y, high], [-ex, -ey, 0]);
      add([x, y, low], [-ex, -ey, 0]);
    }
    seen.set(key, first);
    return first;
  };

  // A shape which goes over the bounds would be open there
  const crosses = (ax: number, ay: number, bx: number, by: number) => {
    const n = Math.ceil(Math.hypot(bx - ax, by - ay) / step);
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      if (
        inside(
          THREE.MathUtils.lerp(ax, bx, t),
          THREE.MathUtils.lerp(ay, by, t),
        ) > -1e-3
      )
        return true;
    }
    return false;
  };
  for (let i = 0; i < 20; i++) {
    const [left, right] = [crosses(x0, y0, x0, y1), crosses(x1, y0, x1, y1)];
    const [low, high] = [crosses(x0, y0, x1, y0), crosses(x0, y1, x1, y1)];
    if (!left && !right && !low && !high) break;
    if (left) x0 -= step;
    if (right) x1 += step;
    if (low) y0 -= step;
    if (high) y1 += step;
  }
  const nx = Math.ceil((x1 - x0) / step);
  const ny = Math.ceil((y1 - y0) / step);
  const levels = [0, ...edges];
  const stride = 2 * levels.length + 1;
  const grid: Corner[] = [];
  for (let j = 0; j <= ny; j++) {
    for (let i = 0; i <= nx; i++) {
      const [x, y] = [x0 + i * step, y0 + j * step];
      const key = grid.length * stride;
      grid.push({ key, x, y, d: inside(x, y) + 1e-6 });
    }
  }
  /** Keeps what is above a level, or below it */
  const clip = (polygon: Corner[], level: number, above: boolean) => {
    const value = levels[level];
    const kept = (c: Corner) => (above ? c.d >= value : c.d <= value);
    return polygon.flatMap((a, i) => {
      const b = polygon[(i + 1) % polygon.length];
      const result = kept(a) ? [a] : [];
      if (kept(a) === kept(b) || a.d === value || b.d === value) return result;
      const t = (value - a.d) / (b.d - a.d);
      // Same key from both sides of the edge: horizontal or vertical
      const [from, to] = [a, b].map((c) => Math.floor(c.key / stride));
      const direction = Math.abs(a.y - b.y) < 1e-9 ? 1 : 2;
      const [x, y] = [a.x + t * (b.x - a.x), a.y + t * (b.y - a.y)];
      const key = Math.min(from, to) * stride + 2 * level + direction;
      return [...result, { key, x, y, d: value }];
    });
  };
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const c = j * (nx + 1) + i;
      const cell = [c, c + 1, c + nx + 2, c + nx + 1].map((k) => grid[k]);
      levels.forEach((_, level) => {
        let polygon = clip(cell, level, true);
        if (level + 1 < levels.length) {
          polygon = clip(polygon, level + 1, false);
        }
        const v = polygon.map(vertex);
        if (ridged && v.length === 4) {
          const alike = (a: number, b: number) =>
            [0, 1, 2].reduce(
              (sum, c) => sum + normals[3 * a + c] * normals[3 * b + c],
              0,
            );
          if (alike(v[1], v[3]) > alike(v[0], v[2])) {
            v.push(v.shift()!);
            polygon.push(polygon.shift()!);
          }
        }
        for (let k = 2; k < v.length; k++) {
          index.push(v[0], v[k - 1], v[k], v[0] + 1, v[k] + 1, v[k - 1] + 1);
        }
        if (level > 0) return;
        polygon.forEach((a, k) => {
          const next = (k + 1) % polygon.length;
          if (a.d !== 0 || polygon[next].d !== 0) return;
          const [p, q] = [v[k], v[next]];
          index.push(p + 3, q + 3, q + 2, p + 3, q + 2, p + 2);
        });
      });
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(positions, 3),
  );
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geometry.setIndex(index);
  return geometry;
}

/** Capsule outline around the segment a-b, with different end radii */
export function capsule(a: Point, b: Point, ra: number, rb = ra): THREE.Shape {
  const angle = Math.atan2(b.y - a.y, b.x - a.x);
  const shape = new THREE.Shape();
  shape.absarc(a.x, a.y, ra, angle + Math.PI / 2, angle + 1.5 * Math.PI, false);
  shape.absarc(b.x, b.y, rb, angle - Math.PI / 2, angle + Math.PI / 2, false);
  shape.closePath();
  return shape;
}

export function circlePath(x: number, y: number, r: number): THREE.Path {
  const path = new THREE.Path();
  path.absarc(x, y, r, 0, 2 * Math.PI, true);
  return path;
}

/** Transform of a unit cylinder (radius 1, height 1, along y) from a to b */
export function rodMatrix(
  a: THREE.Vector3,
  b: THREE.Vector3,
  rx: number,
  rz = rx,
): THREE.Matrix4 {
  const d = b.clone().sub(a);
  const length = d.length();
  return new THREE.Matrix4().compose(
    a.clone().add(b).multiplyScalar(0.5),
    new THREE.Quaternion().setFromUnitVectors(v3(0, 1, 0), d.normalize()),
    v3(rx, length, rz),
  );
}

export function rod(
  a: THREE.Vector3,
  b: THREE.Vector3,
  radius: number,
): THREE.BufferGeometry {
  return new THREE.CylinderGeometry(1, 1, 1, 24).applyMatrix4(
    rodMatrix(a, b, radius),
  );
}

export function instanced(
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  matrices: THREE.Matrix4[],
): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geometry, material, matrices.length);
  matrices.forEach((m, i) => mesh.setMatrixAt(i, m));
  return withShadows(mesh);
}

export function withShadows<T extends THREE.Object3D>(object: T): T {
  object.castShadow = true;
  object.receiveShadow = true;
  return object;
}

/** Group with a helper to add shadowed meshes */
export class Part extends THREE.Group {
  solid(geometry: THREE.BufferGeometry, material: THREE.Material): THREE.Mesh {
    const mesh = withShadows(new THREE.Mesh(geometry, material));
    this.add(mesh);
    return mesh;
  }

  /** Free the geometries (materials are shared, they are kept) */
  dispose(): void {
    this.traverse((o) => {
      if (o instanceof THREE.InstancedMesh) o.dispose();
      if (o instanceof THREE.Mesh) o.geometry.dispose();
    });
  }
}

/** Head of a bolt above z = 0 with the socket of an Allen key, and its floor */
export function socketHead(
  radius: number,
  height: number,
): [head: THREE.BufferGeometry, floor: THREE.BufferGeometry] {
  const shape = new THREE.Shape();
  shape.absarc(0, 0, radius, 0, 2 * Math.PI, false);
  shape.holes.push(
    new THREE.Path(
      Array.from({ length: 6 }, (_, i) =>
        new THREE.Vector2(0.62 * radius, 0).rotateAround(
          new THREE.Vector2(),
          (-i * Math.PI) / 3,
        ),
      ),
    ),
  );
  const head = plate(shape, -0.6, height, radius * 0.08, 12);
  const floor = rod(
    v3(0, 0, -0.6),
    v3(0, 0, Math.max(0.2, height - 2)),
    0.8 * radius,
  );
  for (const geometry of [head, floor]) geometry.deleteAttribute("uv");
  return [toCreasedNormals(head, 0.6), floor];
}

/** Head of a bolt on a surface, with the socket of an Allen key */
export function addSocketHead(
  parent: THREE.Object3D,
  position: THREE.Vector3,
  dir: THREE.Vector3,
  [radius, height]: [number, number],
  materials: [head: THREE.Material, socket: THREE.Material],
): void {
  const turn = new THREE.Quaternion().setFromUnitVectors(
    v3(0, 0, 1),
    dir.clone().normalize(),
  );
  socketHead(radius, height).forEach((geometry, i) => {
    geometry.applyQuaternion(turn);
    geometry.translate(position.x, position.y, position.z);
    parent.add(withShadows(new THREE.Mesh(geometry, materials[i])));
  });
}

/** Parts which are the same on all the frames, only placed elsewhere */
const kept = new Map<string, Part>();

export function keep(name: string, create: () => Part): Part {
  const part = kept.get(name) ?? create();
  kept.set(name, part);
  return part;
}
