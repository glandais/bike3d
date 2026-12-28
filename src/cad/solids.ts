import * as THREE from "three";
import { StandIn } from "../bike/stand-ins.ts";
import type { Solid } from "./outlines.ts";

/** The parts which are shown; not the printed texts, which have no thickness */
export function solidsOf(layer: string, object: THREE.Object3D): Solid[] {
  const solids: Solid[] = [];
  object.updateWorldMatrix(true, true);
  object.traverseVisible((o) => {
    if (!(o instanceof THREE.Mesh) || o instanceof StandIn) return;
    if ((o.material as THREE.Material).transparent) return;
    const geometry = o.geometry as THREE.BufferGeometry;
    const count = o instanceof THREE.InstancedMesh ? o.count : 1;
    if (!count) return;
    const matrices = new Float32Array(16 * count);
    const matrix = new THREE.Matrix4();
    for (let i = 0; i < count; i++) {
      if (o instanceof THREE.InstancedMesh) o.getMatrixAt(i, matrix);
      matrix.premultiply(o.matrixWorld).toArray(matrices, 16 * i);
      matrix.identity();
    }
    // A copy: an interleaved attribute has other values in between
    const position = geometry.getAttribute("position");
    const positions = new Float32Array(3 * position.count);
    for (let i = 0; i < position.count; i++) {
      positions[3 * i] = position.getX(i);
      positions[3 * i + 1] = position.getY(i);
      positions[3 * i + 2] = position.getZ(i);
    }
    const index = geometry.getIndex()?.array ?? null;
    solids.push({ layer, positions, index, matrices });
  });
  return solids;
}
