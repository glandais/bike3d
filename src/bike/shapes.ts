import * as THREE from "three";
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

export interface SweepOptions {
  section: Section;
  /** Direction of the section "side" axis; default: minimal twist frames */
  side?: THREE.Vector3;
  segments?: number;
  radial?: number;
}

function sweepFrames(
  curve: THREE.Curve<THREE.Vector3>,
  segments: number,
  side?: THREE.Vector3,
) {
  const minimalTwist = side ? undefined : curve.computeFrenetFrames(segments);
  return Array.from({ length: segments + 1 }, (_, i) => {
    const t = i / segments;
    const tangent = curve.getTangentAt(t);
    const s = side
      ? side.clone().addScaledVector(tangent, -side.dot(tangent)).normalize()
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
