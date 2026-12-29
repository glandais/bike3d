import * as THREE from "three";
import { HIDDEN } from "./occlusion.ts";

/** Layer of what the key light sees; the camera does not show it */
export const SHADOWS = 1;
/** Layer of the meshes which a merged one replaces in the image */
export const REPLACED = 2;

/** Meshes which move together, as children of a node */
export interface Rigid {
  node: THREE.Object3D;
  meshes: THREE.Mesh[];
}

const scratch = new THREE.Vector3();
const inverse = new THREE.Matrix4();
const plain = new THREE.MeshBasicMaterial();
/** Apart: three searches the program again when both kinds share a material */
const instanced = new THREE.MeshDepthMaterial();

/** Drawn instead of the meshes of a part, which stay for all the other uses */
export abstract class StandIn extends THREE.Mesh<
  THREE.BufferGeometry,
  THREE.Material
> {}

/** Rough shape of a part, only seen by the key light */
export class Caster extends StandIn {
  constructor(geometry: THREE.BufferGeometry) {
    super(geometry, plain);
    this.castShadow = true;
    this.layers.set(SHADOWS);
  }
}

/** The key light sees the meshes themselves */
export function castAlone(mesh: THREE.Mesh): void {
  mesh.layers.enable(SHADOWS);
  if (mesh instanceof THREE.InstancedMesh) mesh.customDepthMaterial = instanced;
}

/** Fewer triangles between the same vertices, for when it is seen from afar */
interface Level {
  /** Size of what is left out, mm */
  size: number;
  index: THREE.BufferAttribute;
}

/** Meshes of the same material, drawn at once */
export class Merged extends StandIn {
  /** What hides the light from the other parts: small details do not count */
  readonly rough = new THREE.BufferGeometry();
  /** From the finest */
  private readonly levels: readonly Level[];

  constructor(
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    coarser: readonly Level[] = [],
  ) {
    super(geometry, material);
    this.levels = [{ size: 0, index: geometry.index! }, ...coarser];
    geometry.computeBoundingBox();
    this.receiveShadow = true;
    this.rough.setAttribute("position", geometry.attributes.position);
    this.rough.setIndex(this.levels[Math.min(1, coarser.length)].index);
    // three only frees what the geometry has then: not its other levels
    geometry.addEventListener("dispose", () => {
      this.levels.forEach(({ index }, i) =>
        geometry.setAttribute(`level${i}`, index),
      );
      this.rough.dispose();
    });
  }

  /** Leaves out what is not seen; eye: in the scene, angle: of a pixel, rad */
  choose(eye: THREE.Vector3, angle: number): void {
    const { geometry, levels, matrixWorld } = this;
    // The markings of a wheel fade out when it turns
    this.visible = this.material.opacity > 0;
    if (levels.length === 1) return;
    const near = scratch
      .copy(eye)
      .applyMatrix4(inverse.copy(matrixWorld).invert());
    const pixel = angle * geometry.boundingBox!.distanceToPoint(near);
    let chosen = levels[0];
    for (const level of levels) if (level.size <= pixel) chosen = level;
    if (geometry.index !== chosen.index) geometry.setIndex(chosen.index);
  }
}

/**
 * Groups the meshes by what moves them: root, or the closest joint above them
 */
export function rigidParts(
  root: THREE.Object3D,
  joints: ReadonlySet<THREE.Object3D>,
): Rigid[] {
  const parts: Rigid[] = [];
  const visit = (object: THREE.Object3D, above: Rigid) => {
    let part = above;
    if (joints.has(object)) parts.push((part = { node: object, meshes: [] }));
    if (object instanceof THREE.Mesh && !(object instanceof StandIn)) {
      part.meshes.push(object);
    }
    for (const child of object.children) visit(child, part);
  };
  const whole: Rigid = { node: root, meshes: [] };
  parts.push(whole);
  visit(root, whole);
  return parts;
}

/** Whether a rough shape can take the place of a mesh */
export const canMerge = (mesh: THREE.Mesh): boolean =>
  !(mesh instanceof THREE.InstancedMesh) &&
  !Array.isArray(mesh.material) &&
  mesh.material.side === THREE.FrontSide;

/**
 * Whether cells of this size, mm, would leave nothing of a closed shape: a
 * cable. The volume over the surface is half of the radius of a rod.
 */
export function isThin({ geometry }: THREE.Mesh, size: number): boolean {
  const { index, attributes } = geometry;
  const { position } = attributes;
  const [a, b, c, n] = [0, 1, 2, 3].map(() => new THREE.Vector3());
  const count = (index ?? position).count;
  let volume = 0;
  let surface = 0;
  for (let i = 0; i + 2 < count; i += 3) {
    [a, b, c].forEach((p, k) =>
      p.fromBufferAttribute(position, index ? index.getX(i + k) : i + k),
    );
    b.sub(a);
    c.sub(a);
    n.crossVectors(b, c);
    volume += a.dot(n) / 6;
    surface += n.length() / 2;
  }
  return Math.abs(volume) / surface < size / 4;
}

/** Vertices or triangles read at each stage */
const CHUNK = 15000;

/** Numbers the cells of a grid in which there is something */
class Cells {
  count = 0;
  private readonly size: number;
  /** Place and kind of each cell */
  private readonly keys: Int32Array;
  /** Cells, + 1: the next slot is tried when one is taken */
  private readonly table: Int32Array;

  constructor(most: number, size: number) {
    this.size = size;
    this.keys = new Int32Array(4 * most);
    this.table = new Int32Array(THREE.MathUtils.ceilPowerOfTwo(2 * most + 1));
  }

  /** The cell of a point; those of another kind are in other ones */
  at(px: number, py: number, pz: number, kind = 0): number {
    const { size, keys, table } = this;
    const mask = table.length - 1;
    const x = Math.round(px / size);
    const y = Math.round(py / size);
    const z = Math.round(pz / size);
    let slot =
      Math.imul(x, 73856093) ^
      Math.imul(y, 19349663) ^
      Math.imul(z, 83492791) ^
      Math.imul(kind, 50331653);
    slot = (slot ^ (slot >>> 15)) & mask;
    for (; table[slot]; slot = (slot + 1) & mask) {
      const at = 4 * (table[slot] - 1);
      if (
        keys[at] === x &&
        keys[at + 1] === y &&
        keys[at + 2] === z &&
        keys[at + 3] === kind
      ) {
        return table[slot] - 1;
      }
    }
    const at = 4 * this.count;
    keys[at] = x;
    keys[at + 1] = y;
    keys[at + 2] = z;
    keys[at + 3] = kind;
    table[slot] = ++this.count;
    return this.count - 1;
  }
}

/** In the axes of the node, which may move until the last mesh is read */
function placesOf({ node, meshes }: Rigid) {
  node.updateWorldMatrix(true, true);
  const toNode = node.matrixWorld.clone().invert();
  return meshes.map(({ geometry, matrixWorld }) => ({
    geometry,
    matrix: toNode.clone().multiply(matrixWorld),
  }));
}

/**
 * One shape for all the meshes, in the axes of the node. The vertices in the
 * same cell of a grid become a single one, and the triangles which have no
 * surface any more are left out. size: of the cells, mm
 */
export function* simplify(
  part: Rigid,
  size: number,
): Generator<void, THREE.BufferGeometry> {
  const placed = placesOf(part);
  let most = 0;
  let corners = 0;
  for (const { index, attributes } of placed.map((p) => p.geometry)) {
    most += attributes.position.count;
    corners += (index ?? attributes.position).count;
  }
  const places = new Float32Array(3 * most);
  const indexes = new Uint32Array(corners);
  const cells = new Cells(most, size);
  let used = 0;

  const p = new THREE.Vector3();
  for (const { geometry, matrix } of placed) {
    const { position } = geometry.attributes;
    const vertices = new Uint32Array(position.count);
    for (let i = 0; i < position.count; i++) {
      if (i % CHUNK === CHUNK - 1) yield;
      p.fromBufferAttribute(position, i).applyMatrix4(matrix);
      const { count } = cells;
      vertices[i] = cells.at(p.x, p.y, p.z);
      if (cells.count > count) p.toArray(places, 3 * count);
    }
    const index = geometry.index?.array;
    // Seen in a mirror, a triangle turns the other way
    const [second, third] = matrix.determinant() < 0 ? [2, 1] : [1, 2];
    const end = index?.length ?? position.count;
    for (let c = 0; c + 2 < end; c += 3) {
      const i = vertices[index ? index[c] : c];
      const j = vertices[index ? index[c + second] : c + second];
      const k = vertices[index ? index[c + third] : c + third];
      if (i === j || j === k || k === i) continue;
      indexes[used++] = i;
      indexes[used++] = j;
      indexes[used++] = k;
    }
    yield;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.BufferAttribute(places.slice(0, 3 * cells.count), 3),
  );
  geometry.setIndex(new THREE.BufferAttribute(indexes.slice(0, used), 1));
  return geometry;
}

/** What the material reads; the coordinates only when it has a texture */
function attributesOf({ geometry, material }: THREE.Mesh): string[] {
  const textured = Object.values(material).some(
    (value) => value instanceof THREE.Texture,
  );
  return Object.keys(geometry.attributes)
    .filter((name) => name !== HIDDEN && (textured || !name.startsWith("uv")))
    .sort();
}

/** The grooves of a turned metal are around the axis z of its mesh */
function keepsAxis(matrix: THREE.Matrix4): boolean {
  const { elements: m } = matrix;
  return [m[8], m[9], m[12], m[13]].every((v) => Math.abs(v) < 1e-4);
}

/** A single mesh is also worth it with more vertices, for its coarser levels */
const MANY = 1000;

/**
 * The drawings of a part which can be printed at once. One of them goes back to
 * the first of its material: not over another drawing printed in between.
 */
function printable({ node, meshes }: Rigid): Rigid[] {
  const drawings = placesOf({ node, meshes })
    .map(({ geometry, matrix }, i) => {
      if (!geometry.boundingBox) geometry.computeBoundingBox();
      const box = geometry.boundingBox!.clone().applyMatrix4(matrix);
      return { mesh: meshes[i], box };
    })
    .filter(
      ({ mesh }) =>
        mesh.renderOrder > 0 &&
        mesh.visible &&
        mesh.receiveShadow &&
        !(mesh instanceof THREE.InstancedMesh) &&
        !Array.isArray(mesh.material) &&
        mesh.material.transparent &&
        mesh.material instanceof THREE.MeshStandardMaterial &&
        !mesh.material.vertexColors,
    )
    .sort((a, b) => a.mesh.renderOrder - b.mesh.renderOrder);
  const groups: { first: number; meshes: THREE.Mesh[] }[] = [];
  drawings.forEach(({ mesh, box }, i) => {
    const group = groups.findLast(
      (g) => g.meshes[0].material === mesh.material,
    );
    const free =
      group &&
      drawings
        .slice(group.first, i)
        .every(
          (other) =>
            other.mesh.material === mesh.material ||
            !other.box.intersectsBox(box),
        );
    if (free) group.meshes.push(mesh);
    else groups.push({ first: i, meshes: [mesh] });
  });
  return groups
    .filter((group) => group.meshes.length > 1)
    .map((group) => ({ node, meshes: group.meshes }));
}

/** The meshes of a part which can be drawn at once, by groups */
export function mergeable({ node, meshes }: Rigid): Rigid[] {
  const groups = new Map<string, THREE.Mesh[]>();
  const places = placesOf({ node, meshes });
  meshes.forEach((mesh, i) => {
    const { material, geometry } = mesh;
    if (mesh instanceof THREE.InstancedMesh || Array.isArray(material)) return;
    if (material.transparent || mesh.renderOrder || !mesh.visible) return;
    if (!mesh.receiveShadow) return;
    if (geometry.attributes.tangent || geometry.morphAttributes.position)
      return;
    if (
      material instanceof THREE.MeshPhysicalMaterial &&
      material.anisotropy &&
      !keepsAxis(places[i].matrix)
    ) {
      return;
    }
    const names = attributesOf(mesh);
    const key = [material.uuid, ...names].join();
    groups.set(key, [...(groups.get(key) ?? []), mesh]);
  });
  const solid = [...groups.values()]
    .filter(
      (group) =>
        group.length > 1 || group[0].geometry.attributes.position.count > MANY,
    )
    .map((group) => ({ node, meshes: group }));
  return [...solid, ...printable({ node, meshes })];
}

/** Of what the levels leave out, mm */
const SIZES = [0.6, 1.2, 2.4];

/**
 * The vertices of a cell which face about the same way become the first of
 * them, and the triangles which have no surface any more are left out.
 */
function* coarsen(
  { attributes, index }: THREE.BufferGeometry,
  size: number,
): Generator<void, Level> {
  const places = attributes.position.array;
  const normals = attributes.normal.array;
  const { count } = attributes.position;
  const { array } = index!;
  const cells = new Cells(count, size);
  /** Of the cells */
  const firsts = new Uint32Array(count);
  /** Of the vertices, + 1 */
  const chosen = new Uint32Array(count);
  const first = (v: number): number => {
    if (chosen[v]) return chosen[v] - 1;
    const at = 3 * v;
    // 3 directions along each axis: both sides of an edge stay apart
    const kind =
      Math.round(normals[at] * 1.4) * 9 +
      Math.round(normals[at + 1] * 1.4) * 3 +
      Math.round(normals[at + 2] * 1.4);
    const before = cells.count;
    const cell = cells.at(places[at], places[at + 1], places[at + 2], kind);
    if (cells.count > before) firsts[cell] = v;
    chosen[v] = firsts[cell] + 1;
    return firsts[cell];
  };
  const left = new Uint32Array(array.length);
  let used = 0;
  for (let c = 0; c < array.length; c += 3) {
    if (c % (3 * CHUNK) === 0) yield;
    const i = first(array[c]);
    const j = first(array[c + 1]);
    const k = first(array[c + 2]);
    if (i === j || j === k || k === i) continue;
    left[used++] = i;
    left[used++] = j;
    left[used++] = k;
  }
  return { size, index: new THREE.BufferAttribute(left.slice(0, used), 1) };
}

/** A single mesh, in the axes of the node, for meshes of the same material */
export function* merge(part: Rigid): Generator<void, Merged> {
  const placed = placesOf(part);
  const names = attributesOf(part.meshes[0]);
  let vertices = 0;
  let corners = 0;
  for (const { index, attributes } of placed.map((p) => p.geometry)) {
    vertices += attributes.position.count;
    corners += (index ?? attributes.position).count;
  }
  const merged = new THREE.BufferGeometry();
  const first = placed[0].geometry.attributes;
  const values = names.map((name) => {
    const { itemSize } = first[name];
    const array = new Float32Array(itemSize * vertices);
    merged.setAttribute(name, new THREE.BufferAttribute(array, itemSize));
    return array;
  });
  const indexes = new Uint32Array(corners);
  merged.setIndex(new THREE.BufferAttribute(indexes, 1));

  let start = 0;
  let used = 0;
  const p = new THREE.Vector3();
  for (const { geometry, matrix } of placed) {
    const { attributes } = geometry;
    const { count } = attributes.position;
    const normals = new THREE.Matrix3().getNormalMatrix(matrix);
    for (const [n, name] of names.entries()) {
      const attribute = attributes[name];
      const { itemSize } = attribute;
      for (let i = 0; i < count; i++) {
        if (i % CHUNK === CHUNK - 1) yield;
        const at = itemSize * (start + i);
        if (name === "position" || name === "normal") {
          p.fromBufferAttribute(attribute, i);
          if (name === "position") p.applyMatrix4(matrix);
          else p.applyNormalMatrix(normals);
          p.toArray(values[n], at);
        } else {
          for (let k = 0; k < itemSize; k++) {
            values[n][at + k] = attribute.getComponent(i, k);
          }
        }
      }
    }
    const index = geometry.index?.array;
    const end = index?.length ?? count;
    // Seen in a mirror, a triangle turns the other way
    const turned = matrix.determinant() < 0;
    for (let c = 0; c < end; c++) {
      const from = turned ? c + [0, 1, -1][c % 3] : c;
      indexes[used++] = start + (index ? index[from] : from);
    }
    start += count;
    yield;
  }
  const levels: Level[] = [];
  // The drawings on a surface would be torn
  if (names.join() === "normal,position") {
    for (const size of SIZES) {
      const level = yield* coarsen(merged, size);
      // The next one starts from what is left
      merged.setIndex(level.index);
      levels.push(level);
    }
    merged.setIndex(new THREE.BufferAttribute(indexes, 1));
  }
  const material = part.meshes[0].material as THREE.Material;
  const mesh = new Merged(merged, material, levels);
  mesh.renderOrder = part.meshes[0].renderOrder;
  return mesh;
}
