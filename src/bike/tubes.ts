import * as THREE from "three";
import { toCreasedNormals } from "three/addons/utils/BufferGeometryUtils.js";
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

/** Sweeps an elliptical section of variable size along a path */
export function sweep(
  path: THREE.Vector3[],
  radius: Radius,
  { sides = 24, ref = v3(0, 0, 1), roundness = 1 }: SweepOptions = {},
): THREE.BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];
  const last = path.length - 1;
  const tangent = path[1].clone().sub(path[0]).normalize();
  // Any other direction will do when the path starts along the reference
  const parallel = Math.abs(tangent.dot(ref)) > 0.99;
  const across = parallel ? v3(ref.z, ref.x, ref.y) : ref.clone();
  const side = new THREE.Vector3();
  const shape = (v: number) => Math.sign(v) * Math.abs(v) ** roundness;

  for (let i = 0; i <= last; i++) {
    tangent
      .subVectors(path[Math.min(i + 1, last)], path[Math.max(i - 1, 0)])
      .normalize();
    across.addScaledVector(tangent, -across.dot(tangent)).normalize();
    side.crossVectors(tangent, across);
    for (let j = 0; j < sides; j++) {
      const a = (j / sides) * 2 * Math.PI;
      const [ra, rb] =
        typeof radius === "number" ? [radius, radius] : radius(i / last, a);
      const p = path[i]
        .clone()
        .addScaledVector(across, ra * shape(Math.cos(a)))
        .addScaledVector(side, rb * shape(Math.sin(a)));
      positions.push(p.x, p.y, p.z);
      if (i < last) {
        const k = (j + 1) % sides;
        const [p0, p1] = [i * sides + j, i * sides + k];
        indices.push(p0, p1, p0 + sides, p1, p1 + sides, p0 + sides);
      }
    }
  }
  // Caps own their vertices, to keep a sharp edge
  for (const end of [0, last]) {
    const centre = positions.length / 3;
    positions.push(path[end].x, path[end].y, path[end].z);
    positions.push(
      ...positions.slice(end * sides * 3, (end * sides + sides) * 3),
    );
    for (let j = 0; j < sides; j++) {
      const a = centre + 1 + j;
      const b = centre + 1 + ((j + 1) % sides);
      indices.push(centre, ...(end === 0 ? [b, a] : [a, b]));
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

export function polygon(points: [number, number][]): THREE.Shape {
  return new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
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
