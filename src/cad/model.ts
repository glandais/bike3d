import * as THREE from "three";
import { HIDDEN } from "../bike/occlusion.ts";
import { StandIn } from "../bike/stand-ins.ts";

/** A part of the bike: a node of the model, which turns around its origin */
export interface ModelPart {
  name: string;
  object: THREE.Object3D;
}

/** glTF is in metres */
const METRES = 0.001;

/** glTF has no color brighter than white */
function plain(material: THREE.Material, name: string): THREE.Material {
  const copy = material.clone();
  copy.name ||= name;
  if (copy instanceof THREE.MeshStandardMaterial) {
    const { color } = copy;
    color.setRGB(
      Math.min(color.r, 1),
      Math.min(color.g, 1),
      Math.min(color.b, 1),
      THREE.ColorManagement.workingColorSpace,
    );
  }
  // Its direction comes from our shader, which stays here
  if (copy instanceof THREE.MeshPhysicalMaterial) copy.anisotropy = 0;
  return copy;
}

/** Without what only our shaders read */
function bare(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  if (!geometry.hasAttribute(HIDDEN)) return geometry;
  const copy = new THREE.BufferGeometry();
  copy.setIndex(geometry.index);
  for (const [name, attribute] of Object.entries(geometry.attributes)) {
    if (name !== HIDDEN) copy.setAttribute(name, attribute);
  }
  for (const { start, count, materialIndex } of geometry.groups) {
    copy.addGroup(start, count, materialIndex);
  }
  return copy;
}

/**
 * Copy of what is shown, which stays as it is while the bike moves. Each
 * instance gets its own node, as few programs read the instances of glTF; they
 * share their geometry. Metres, y: up, z: forward, as glTF asks.
 */
export function modelOf(
  name: string,
  parts: ModelPart[],
  materialNames: ReadonlyMap<THREE.Material, string>,
): THREE.Group {
  const model = new THREE.Group();
  model.name = name;
  model.scale.setScalar(METRES);
  model.rotation.y = -Math.PI / 2;
  const copies = new Map<THREE.Material, THREE.Material>();
  const copyOf = (material: THREE.Material) => {
    let copy = copies.get(material);
    if (!copy) {
      copy = plain(material, materialNames.get(material) ?? "print");
      copies.set(material, copy);
    }
    return copy;
  };
  for (const part of parts) {
    const node = new THREE.Group();
    node.name = part.name;
    part.object.updateWorldMatrix(true, true);
    part.object.matrixWorld.decompose(
      node.position,
      node.quaternion,
      node.scale,
    );
    const toPart = part.object.matrixWorld.clone().invert();
    part.object.traverseVisible((o) => {
      if (!(o instanceof THREE.Mesh) || o instanceof StandIn) return;
      const material = Array.isArray(o.material)
        ? o.material.map(copyOf)
        : copyOf(o.material);
      const local = toPart.clone().multiply(o.matrixWorld);
      const count = o instanceof THREE.InstancedMesh ? o.count : 1;
      const geometry = bare(o.geometry);
      for (let i = 0; i < count; i++) {
        const mesh = new THREE.Mesh(geometry, material);
        if (o instanceof THREE.InstancedMesh) o.getMatrixAt(i, mesh.matrix);
        mesh.matrix.premultiply(local);
        mesh.matrixAutoUpdate = false;
        node.add(mesh);
      }
    });
    if (node.children.length) model.add(node);
  }
  return model;
}

/** The file of a model; the exporter is only loaded when it is used */
export async function toGlb(model: THREE.Object3D): Promise<ArrayBuffer> {
  const { GLTFExporter } = await import(
    "three/addons/exporters/GLTFExporter.js"
  );
  const file = await new GLTFExporter().parseAsync(model, { binary: true });
  return file as ArrayBuffer;
}
