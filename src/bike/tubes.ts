import * as THREE from "three";
import {
  mergeGeometries,
  toCreasedNormals,
} from "three/addons/utils/BufferGeometryUtils.js";
import { v3 } from "./shapes.ts";

/* Helpers of the steel parts: paths are lists of points */

export function line(
  a: THREE.Vector3,
  b: THREE.Vector3,
  n = 2,
): THREE.Vector3[] {
  return Array.from({ length: n }, (_, i) => a.clone().lerp(b, i / (n - 1)));
}

export function curve(points: THREE.Vector3[], n: number): THREE.Vector3[] {
  return new THREE.CatmullRomCurve3(
    points,
    false,
    "centripetal",
  ).getSpacedPoints(n);
}

/** Radius of a section, along the reference direction and across it */
type Radius = number | ((t: number, angle: number) => [number, number]);

interface SweepOptions {
  sides?: number;
  /** Direction of the first radius at the start of the path */
  ref?: THREE.Vector3;
  /** Section shape: 1 is an ellipse, lower values get closer to a rectangle */
  roundness?: number;
}

/** Surface through closed rings, which all have the same number of points */
export function loft(
  rings: THREE.Vector3[][],
  capped = true,
): THREE.BufferGeometry {
  const sides = rings[0].length;
  const last = rings.length - 1;
  const positions = rings.flat().flatMap((p) => [p.x, p.y, p.z]);
  const indices: number[] = [];
  for (let i = 0; i < last; i++) {
    for (let j = 0; j < sides; j++) {
      const k = (j + 1) % sides;
      const [p0, p1] = [i * sides + j, i * sides + k];
      indices.push(p0, p1, p0 + sides, p1, p1 + sides, p0 + sides);
    }
  }
  // Caps own their vertices, to keep a sharp edge
  for (const end of capped ? [0, last] : []) {
    const start = positions.length / 3;
    const centre = rings[end]
      .reduce((sum, p) => sum.add(p), v3())
      .divideScalar(sides);
    for (const p of [centre, ...rings[end]]) positions.push(p.x, p.y, p.z);
    for (let j = 0; j < sides; j++) {
      const a = start + 1 + j;
      const b = start + 1 + ((j + 1) % sides);
      indices.push(start, ...(end === 0 ? [b, a] : [a, b]));
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(positions, 3),
  );
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/** Sweeps an elliptical section of variable size along a path */
export function sweep(
  path: THREE.Vector3[],
  radius: Radius,
  { sides = 24, ref = v3(0, 0, 1), roundness = 1 }: SweepOptions = {},
): THREE.BufferGeometry {
  const last = path.length - 1;
  const tangent = path[1].clone().sub(path[0]).normalize();
  // Any other direction will do when the path starts along the reference
  const parallel = Math.abs(tangent.dot(ref)) > 0.99;
  const across = parallel ? v3(ref.z, ref.x, ref.y) : ref.clone();
  const side = new THREE.Vector3();
  const shape = (v: number) => Math.sign(v) * Math.abs(v) ** roundness;
  const rings = path.map((centre, i) => {
    tangent
      .subVectors(path[Math.min(i + 1, last)], path[Math.max(i - 1, 0)])
      .normalize();
    across.addScaledVector(tangent, -across.dot(tangent)).normalize();
    side.crossVectors(tangent, across);
    return Array.from({ length: sides }, (_, j) => {
      const a = (j / sides) * 2 * Math.PI;
      const [ra, rb] =
        typeof radius === "number" ? [radius, radius] : radius(i / last, a);
      return centre
        .clone()
        .addScaledVector(across, ra * shape(Math.cos(a)))
        .addScaledVector(side, rb * shape(Math.sin(a)));
    });
  });
  return loft(rings);
}

export interface Cylinder {
  point: THREE.Vector3;
  axis: THREE.Vector3;
  radius: number;
}

/** Distance along a line where it leaves a cylinder, or passes near it */
function exitOf(
  { point, axis, radius }: Cylinder,
  origin: THREE.Vector3,
  direction: THREE.Vector3,
): number {
  const flat = (v: THREE.Vector3) => v.addScaledVector(axis, -v.dot(axis));
  const w = flat(origin.clone().sub(point));
  const d = flat(direction.clone());
  const [a, b] = [d.lengthSq(), w.dot(d)];
  const root = Math.max(0, b * b - a * (w.lengthSq() - radius ** 2));
  return (Math.sqrt(root) - b) / a;
}

interface SleeveOptions {
  /** Of the tube inside, along the reference and across it */
  radius: [number, number];
  /** Length of the sleeve; angle 0 is the reference */
  edge: (angle: number) => number;
  thickness?: number;
  /** The tube which the sleeve comes out of, with a fillet between them */
  parent?: Cylinder;
  flare?: number;
  sides?: number;
}

/** Lug around a tube, with a cut edge, and the thin line painted around it */
export function sleeve(
  origin: THREE.Vector3,
  axis: THREE.Vector3,
  ref: THREE.Vector3,
  options: SleeveOptions,
): { body: THREE.BufferGeometry; lining: THREE.BufferGeometry } {
  const { radius, edge, parent } = options;
  const { thickness = 1.4, flare = 5, sides = 36 } = options;
  const across = ref.clone().addScaledVector(axis, -ref.dot(axis)).normalize();
  const side = axis.clone().cross(across);
  const middle = parent ? exitOf(parent, origin, axis) : 0;
  const at = (angle: number, s: number, extra: number) =>
    origin
      .clone()
      .addScaledVector(axis, s)
      .addScaledVector(across, (radius[0] + extra) * Math.cos(angle))
      .addScaledVector(side, (radius[1] + extra) * Math.sin(angle));

  const columns = Array.from({ length: sides }, (_, j) => {
    const a = (j / sides) * 2 * Math.PI;
    const out = at(a, 0, 1)
      .sub(at(a, 0, 0))
      .normalize();
    // No fillet where the surfaces are already tangent
    const f = parent ? flare * out.dot(parent.axis) ** 2 : 0;
    const base = at(a, 0, thickness + f);
    const start = parent ? exitOf(parent, base, axis) : 0;
    const end = Math.max(middle + edge(a), start + f + 2);
    const rows: [number, number][] = parent
      ? [[start - 8, thickness + f]]
      : [
          [0, -0.5],
          [0, thickness - 0.4],
          [0.4, thickness],
        ];
    for (let k = 0; k <= 5 && parent; k++) {
      const d = 1 - k / 5;
      rows.push([
        start + f * (k / 5),
        thickness + f * (1 - Math.sqrt(1 - d ** 2)),
      ]);
    }
    const from = rows[rows.length - 1][0];
    for (const k of [0.35, 0.75]) {
      rows.push([from + (end - from) * k, thickness]);
    }
    rows.push([end - 0.6, thickness], [end, thickness - 0.4], [end, -0.4]);
    return {
      body: rows.map(([s, extra]) => at(a, s, extra)),
      lining: [0, 1.1, 1.2].map((s, i) => at(a, end + s, i < 2 ? 0.25 : -0.2)),
    };
  });
  const rings = (part: "body" | "lining") =>
    columns[0][part].map((_, i) => columns.map((column) => column[part][i]));
  return {
    body: toCreasedNormals(loft(rings("body"), false), 0.7),
    lining: loft(rings("lining"), false),
  };
}

/** Revolves a [radius, z] profile around the z axis, listed by increasing z */
export function lathe(
  profile: [number, number][],
  segments = 32,
): THREE.BufferGeometry {
  const geometry = new THREE.LatheGeometry(
    profile.map(([r, z]) => new THREE.Vector2(r, z)),
    segments,
  );
  geometry.rotateX(Math.PI / 2);
  geometry.deleteAttribute("uv");
  return toCreasedNormals(geometry, 0.55);
}

/** Extrudes a shape from z0 to z1, bevels included */
export function plate(
  shape: THREE.Shape,
  z0: number,
  z1: number,
  bevel = 0.3,
  curveSegments = 48,
): THREE.BufferGeometry {
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: z1 - z0 - 2 * bevel,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelOffset: -bevel,
    bevelSegments: 1,
    curveSegments,
  });
  geometry.translate(0, 0, z0 + bevel);
  return toCreasedNormals(geometry, 0.55);
}

/**
 * Thin plate between z0 and z1, with a chamfer on one side only: the other one
 * is hardly visible, and this saves many triangles.
 */
export function stamped(
  shape: THREE.Shape,
  z0: number,
  z1: number,
  { chamfer = 0.2, side = 1, curveSegments = 8 } = {},
): THREE.BufferGeometry {
  const { shape: contour, holes } = shape.extractPoints(curveSegments);
  const positions: number[] = [];
  const add = (triangle: [THREE.Vector2, number][]) => {
    if (side < 0) triangle.reverse();
    for (const [{ x, y }, z] of triangle) positions.push(x, y, z);
  };
  const [back, front] = side > 0 ? [z0, z1] : [z1, z0];
  // The outline is counterclockwise, the holes are clockwise
  const loops = [contour, ...holes].map((points, i) => {
    const loop = points.filter(
      (p, k) => p.distanceTo(points.at(k - 1)!) > 1e-6,
    );
    return THREE.ShapeUtils.isClockWise(loop) === i > 0 ? loop : loop.reverse();
  });
  const inset = loops.map((loop) =>
    loop.map((p, i) => {
      const before = loop[(i + loop.length - 1) % loop.length];
      const after = loop[(i + 1) % loop.length];
      const across = after.clone().sub(before).normalize();
      return new THREE.Vector2(-across.y, across.x)
        .multiplyScalar(chamfer)
        .add(p);
    }),
  );
  const [outer, ...inner] = loops;
  const faces = THREE.ShapeUtils.triangulateShape(outer, inner);
  const [low, high] = [loops.flat(), inset.flat()];
  for (const [a, b, c] of faces) {
    add([
      [high[a], front],
      [high[b], front],
      [high[c], front],
    ]);
    add([
      [low[a], back],
      [low[c], back],
      [low[b], back],
    ]);
  }
  const edge = front - side * chamfer;
  loops.forEach((loop, k) =>
    loop.forEach((a, i) => {
      const j = (i + 1) % loop.length;
      const b = loop[j];
      const [c, d] = [inset[k][i], inset[k][j]];
      add([
        [a, back],
        [b, back],
        [b, edge],
      ]);
      add([
        [a, back],
        [b, edge],
        [a, edge],
      ]);
      add([
        [a, edge],
        [b, edge],
        [d, front],
      ]);
      add([
        [a, edge],
        [d, front],
        [c, front],
      ]);
    }),
  );
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(positions, 3),
  );
  return toCreasedNormals(geometry, 0.55);
}

export function polygon(points: [number, number][]): THREE.Shape {
  return new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
}

/** Closed outline with rounded corners: [x, y, size of the corner] */
export function rounded(points: [number, number, number][]): THREE.Shape {
  const shape = new THREE.Shape();
  const at = (i: number) => {
    const [x, y, r] = points[(i + points.length) % points.length];
    return { p: new THREE.Vector2(x, y), r };
  };
  points.forEach((_, i) => {
    const { p, r } = at(i);
    const ends = [at(i - 1).p, at(i + 1).p].map((other) => {
      const d = other.clone().sub(p);
      return d.setLength(Math.min(r, d.length() / 2)).add(p);
    });
    if (i === 0) shape.moveTo(ends[0].x, ends[0].y);
    else shape.lineTo(ends[0].x, ends[0].y);
    shape.quadraticCurveTo(p.x, p.y, ends[1].x, ends[1].y);
  });
  shape.closePath();
  return shape;
}

/** Curved slot around the origin, between two radii and two angles */
export function arcSlot(
  r0: number,
  r1: number,
  a0: number,
  a1: number,
  corner: number,
): THREE.Path {
  const path = new THREE.Path();
  const inner = Math.asin(corner / (r0 + corner));
  const outer = Math.asin(corner / (r1 - corner));
  const right = Math.PI / 2;
  const turn = (r: number, a: number, from: number) =>
    path.absarc(
      r * Math.cos(a),
      r * Math.sin(a),
      corner,
      from,
      from + right,
      false,
    );
  path.absarc(0, 0, r1, a0 + outer, a1 - outer, false);
  turn(r1 - corner, a1 - outer, a1);
  turn(r0 + corner, a1 - inner, a1 + right);
  path.absarc(0, 0, r0, a1 - inner, a0 + inner, true);
  turn(r0 + corner, a0 + inner, a0 + 2 * right);
  turn(r1 - corner, a0 + outer, a0 - right);
  path.closePath();
  return path;
}

/** Round hole, as smooth as wanted whatever the other curves are */
export function roundPath(r: number, sides: number, x = 0): THREE.Path {
  return new THREE.Path(
    Array.from({ length: sides }, (_, i) => {
      const a = (i / sides) * 2 * Math.PI;
      return new THREE.Vector2(x + r * Math.cos(a), r * Math.sin(a));
    }),
  );
}

export function circle(x: number, y: number, r: number): THREE.Path {
  return new THREE.Path().absarc(x, y, r, 0, 2 * Math.PI, true);
}

/** Moves a geometry built around the z axis to an origin and an axis */
export function aligned(
  geometry: THREE.BufferGeometry,
  origin: THREE.Vector3,
  axis: THREE.Vector3,
): THREE.BufferGeometry {
  geometry.applyQuaternion(
    new THREE.Quaternion().setFromUnitVectors(v3(0, 0, 1), axis),
  );
  return geometry.translate(origin.x, origin.y, origin.z);
}

export function addMesh(
  parent: THREE.Object3D,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

/** One mesh for each material: fewer draw calls. The decals are left alone. */
export function mergeMeshes<T extends THREE.Object3D>(group: T): T {
  const parts = new Map<THREE.Material, THREE.BufferGeometry[]>();
  for (const mesh of [...group.children]) {
    if (!(mesh instanceof THREE.Mesh) || !mesh.castShadow) continue;
    mesh.updateMatrix();
    // Moved before its triangles are apart: they share most of their vertices
    let geometry: THREE.BufferGeometry = mesh.geometry;
    if (geometry.index) geometry = geometry.clone();
    geometry.deleteAttribute("uv");
    geometry.applyMatrix4(mesh.matrix);
    if (geometry.index) geometry = geometry.toNonIndexed();
    parts.set(mesh.material, [...(parts.get(mesh.material) ?? []), geometry]);
    group.remove(mesh);
  }
  for (const [material, geometries] of parts) {
    addMesh(group, mergeGeometries(geometries), material);
  }
  return group;
}
