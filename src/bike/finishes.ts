import * as THREE from "three";

/* Finishes computed in the shaders: the merged parts have no coordinates */

type Shader = THREE.WebGLProgramParametersWithUniforms;

/** Adds code after a chunk of three, or instead of it */
const after = (text: string, chunk: string, added: string) =>
  text.replace(`#include <${chunk}>`, () => `#include <${chunk}>\n${added}`);

/** three finds the direction of the grooves from the texture coordinates */
const NORMALS = THREE.ShaderChunk.normal_fragment_begin.replace(
  /mat3 tbn = getTangentFrame\([^;]*;/,
  `vec3 axle = normalize(vAxle);
  // The groove is lost where the surface faces it, as the flanks of the teeth
  vec3 groove = cross(axle, vSpoke) + 1e-3 * axle;
  groove = normalize(groove - normal * dot(groove, normal));
  mat3 tbn = mat3(cross(groove, normal), groove, normal);`,
);

/**
 * Metal ground or turned around the axis z of its mesh: thin grooves, which
 * stretch the reflections from the axis to the edge
 */
export function turnedMetal(
  color: THREE.ColorRepresentation,
  roughness: number,
  anisotropy = 0.6,
): THREE.MeshPhysicalMaterial {
  const material = new THREE.MeshPhysicalMaterial({
    color,
    roughness,
    metalness: 1,
    anisotropy,
  });
  material.onBeforeCompile = (shader: Shader) => {
    const varyings = "varying vec3 vSpoke;\nvarying vec3 vAxle;";
    shader.vertexShader = after(
      after(shader.vertexShader, "common", varyings),
      "begin_vertex",
      `vec4 around = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
  around = instanceMatrix * around;
#endif
vSpoke = normalMatrix * vec3(around.xy, 0.0);
vAxle = normalMatrix * vec3(0.0, 0.0, 1.0);`,
    );
    let fragment = after(
      shader.fragmentShader,
      "common",
      `${varyings}
float grooveAt(float r) {
  float i = floor(r);
  vec2 h = fract(sin(vec2(i, i + 1.0) * 12.9898) * 43758.5453);
  return mix(h.x, h.y, smoothstep(0.0, 1.0, r - i)) - 0.5;
}`,
    );
    fragment = after(
      fragment,
      "roughnessmap_fragment",
      `float radius = length(vSpoke);
// Seen from afar the grooves are smaller than the pixels
float footprint = fwidth(radius);
float grooves = grooveAt(radius * 2.5) * (1.0 - smoothstep(0.15, 0.4, footprint))
  + 0.8 * grooveAt(radius * 0.45 + 40.0) * (1.0 - smoothstep(0.8, 2.0, footprint));
roughnessFactor *= 1.0 + 0.4 * grooves;`,
    );
    shader.fragmentShader = fragment.replace(
      "#include <normal_fragment_begin>",
      () => NORMALS,
    );
  };
  return material;
}

/**
 * Makes a surface shine a little more here than there, as a part which was
 * moulded, handled and wiped. size: of the marks, mm
 */
export function uneven<T extends THREE.MeshStandardMaterial>(
  material: T,
  amount: number,
  size: number,
): T {
  const [strength, scale] = [amount, 1 / size].map((v) => v.toFixed(4));
  material.onBeforeCompile = (shader: Shader) => {
    shader.vertexShader = after(
      after(shader.vertexShader, "common", "varying vec3 vPlace;"),
      "begin_vertex",
      "vPlace = position;",
    );
    shader.fragmentShader = after(
      after(
        shader.fragmentShader,
        "common",
        `varying vec3 vPlace;
float markHash(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}
float markAt(vec3 p) {
  vec3 i = floor(p);
  vec3 f = smoothstep(0.0, 1.0, p - i);
  vec2 e = vec2(0.0, 1.0);
  return mix(
    mix(mix(markHash(i), markHash(i + e.yxx), f.x),
        mix(markHash(i + e.xyx), markHash(i + e.yyx), f.x), f.y),
    mix(mix(markHash(i + e.xxy), markHash(i + e.yxy), f.x),
        mix(markHash(i + e.xyy), markHash(i + e.yyy), f.x), f.y),
    f.z) - 0.5;
}`,
      ),
      "roughnessmap_fragment",
      `vec3 place = vPlace * ${scale} + 200.0;
roughnessFactor *= 1.0 + ${strength} * (markAt(place) + 0.5 * markAt(place * 3.1));`,
    );
  };
  // The code depends on the numbers
  material.customProgramCacheKey = () => `uneven ${strength} ${scale}`;
  return material;
}
