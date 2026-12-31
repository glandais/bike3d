import * as THREE from "three";

/** Vertices which are lit by less of the studio, and what hides it from them */
export interface Shaded {
  /** Changes with the shapes, and with where they are */
  key: string;
  receivers: THREE.Mesh[];
  occluders: { geometry: THREE.BufferGeometry; matrixWorld: THREE.Matrix4 }[];
  /**
   * The only receiver changes its shape as it moves: some of its shapes, whose
   * shades are mixed. They are thrown away once it is done.
   */
  poses?: () => THREE.BufferGeometry[];
}

/** Part of the surroundings which a vertex does not see, 0 when it is missing */
export const HIDDEN = "hidden";

const ready = new WeakSet<THREE.Material>();

const OCCLUSION = THREE.ShaderChunk.aomap_fragment
  .replace("#ifdef USE_AOMAP", "#if 1")
  .replace(
    /float ambientOcclusion = [^;]*;/,
    () => "float ambientOcclusion = 1.0 - clamp(vHidden, 0.0, 1.0);",
  );

/** Makes the reflections and the ambient light depend on the hidden part */
export function receiveOcclusion(material: THREE.Material): void {
  if (!(material instanceof THREE.MeshStandardMaterial)) return;
  if (ready.has(material)) return;
  ready.add(material);
  const key = material.customProgramCacheKey();
  const compile = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    compile.call(material, shader, renderer);
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `attribute float ${HIDDEN};
varying float vHidden;
#include <common>`,
      )
      .replace(
        "#include <begin_vertex>",
        `vHidden = ${HIDDEN};
#include <begin_vertex>`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "varying float vHidden;\n#include <common>")
      .replace("#include <aomap_fragment>", () => OCCLUSION);
  };
  // The code of the other finishes differs
  material.customProgramCacheKey = () => `occlusion ${key}`;
}

/** Another material with the same look; it receives the same shade */
export function copyMaterial(material: THREE.Material): THREE.Material {
  const copy = material.clone();
  copy.onBeforeCompile = material.onBeforeCompile;
  copy.customProgramCacheKey = material.customProgramCacheKey;
  // The same object: the paint may change
  if ("color" in material) Object.assign(copy, { color: material.color });
  // Its code was already changed: twice would not compile
  if (ready.has(material)) ready.add(copy);
  return copy;
}

/** Hidden more than this: inside another part */
const BURIED = 250;
/** Of triangles, from the surface to the inside of a part */
const SPREAD = 4;

/**
 * Vertices inside another part are black, and would darken the visible end of
 * their triangles: they take the value of their neighbours. hidden: 0 to 255
 */
export function unbury(
  hidden: Uint8Array,
  index: ArrayLike<number> | null,
): void {
  const { length } = hidden;
  const buried = new Uint8Array(length);
  let left = 0;
  let sum = 0;
  for (let i = 0; i < length; i++) {
    if (hidden[i] > BURIED) {
      buried[i] = 1;
      left++;
    } else sum += hidden[i];
  }
  if (!left) return;
  const usual = left < length ? sum / (length - left) : 0;
  const corners = index?.length ?? length;
  const total = new Float32Array(length);
  const count = new Uint16Array(length);
  for (let pass = 0; pass < SPREAD && left; pass++) {
    total.fill(0);
    count.fill(0);
    for (let c = 0; c + 2 < corners; c += 3) {
      const [i, j, k] = index
        ? [index[c], index[c + 1], index[c + 2]]
        : [c, c + 1, c + 2];
      const n = 3 - buried[i] - buried[j] - buried[k];
      if (n === 0 || n === 3) continue;
      const mean =
        ((buried[i] ? 0 : hidden[i]) +
          (buried[j] ? 0 : hidden[j]) +
          (buried[k] ? 0 : hidden[k])) /
        n;
      for (const v of [i, j, k]) {
        if (!buried[v]) continue;
        total[v] += mean;
        count[v]++;
      }
    }
    for (let i = 0; i < length; i++) {
      if (!count[i]) continue;
      hidden[i] = total[i] / count[i];
      buried[i] = 0;
      left--;
    }
  }
  for (let i = 0; i < length; i++) if (buried[i]) hidden[i] = usual;
}
