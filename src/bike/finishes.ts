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

const GRAIN = `varying vec3 vPlace;
uniform mat3 normalMatrix;
float grainHash(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}
float grainAt(vec3 p) {
  vec3 i = floor(p);
  vec3 f = p - i;
  f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  vec2 e = vec2(0.0, 1.0);
  return mix(
    mix(mix(grainHash(i), grainHash(i + e.yxx), f.x),
        mix(grainHash(i + e.xyx), grainHash(i + e.yyx), f.x), f.y),
    mix(mix(grainHash(i + e.xxy), grainHash(i + e.yxy), f.x),
        mix(grainHash(i + e.xyy), grainHash(i + e.yyy), f.x), f.y),
    f.z);
}
/** Turns the normal as a relief of this height would, both in mm */
vec3 grainTilt(vec3 normal, vec3 size, float height) {
  // Smaller than the pixels, it would only sparkle
  float seen = 1.0 - smoothstep(0.25, 0.7, length(fwidth(vPlace / size)));
  if (seen <= 0.0) return normal;
  vec3 p = vPlace / size + 300.0;
  float here = grainAt(p);
  vec3 slope = vec3(
    grainAt(p + vec3(0.1, 0.0, 0.0)), grainAt(p + vec3(0.0, 0.1, 0.0)),
    grainAt(p + vec3(0.0, 0.0, 0.1))) - here;
  slope = normalMatrix * (slope * 10.0 * height * seen / size);
  slope -= normal * dot(slope, normal);
  return normalize(normal - slope);
}
vec3 grainTilt(vec3 normal, float size, float height) {
  return grainTilt(normal, vec3(size), height);
}`;

/**
 * Creases of the clothes, where a rider who leans presses them, from the place
 * on the body at rest (z: forwards): across the belly and the groin, and under the arms.
 */
const CREASES = `{
  float front = smoothstep(-50.0, 50.0, vPlace.z);
  float belly = front * smoothstep(925.0, 985.0, vPlace.y)
    * (1.0 - smoothstep(1120.0, 1230.0, vPlace.y));
  float groin = front * smoothstep(840.0, 900.0, vPlace.y)
    * (1.0 - smoothstep(930.0, 985.0, vPlace.y));
  float side = abs(vPlace.x);
  float arms = smoothstep(95.0, 135.0, side)
    * smoothstep(1190.0, 1260.0, vPlace.y)
    * (1.0 - smoothstep(1350.0, 1410.0, vPlace.y));
  // Long across the body, and narrow
  vec3 bent = vec3(90.0, 13.0, 70.0);
  normal = grainTilt(normal, bent, 5.0 * belly + 2.5 * groin + 3.0 * arms);
}`;

/**
 * Changes a material from the place on the part: its color, then its normal. A
 * body which moves keeps its place at rest in an attribute.
 */
function grained<T extends THREE.MeshStandardMaterial>(
  material: T,
  name: string,
  color: string,
  normal: string,
): T {
  material.onBeforeCompile = (shader: Shader) => {
    shader.vertexShader = after(
      after(
        shader.vertexShader,
        "common",
        "attribute vec3 place;\nvarying vec3 vPlace;",
      ),
      "begin_vertex",
      "vPlace = place;",
    );
    shader.fragmentShader = after(
      after(
        after(shader.fragmentShader, "common", GRAIN),
        "color_fragment",
        color,
      ),
      "normal_fragment_maps",
      normal,
    );
  };
  material.customProgramCacheKey = () => name;
  return material;
}

/** Stretched knit of the clothes of a cyclist: fine meshes, and small creases */
export const knit = (
  color: THREE.ColorRepresentation,
  roughness: number,
  sheen: number,
): THREE.MeshPhysicalMaterial =>
  grained(
    new THREE.MeshPhysicalMaterial({
      color,
      roughness,
      sheen,
      sheenRoughness: 0.5,
      sheenColor: new THREE.Color("#ffffff"),
    }),
    "knit",
    `float mesh = grainAt(vPlace / 1.1 + 300.0) - 0.5;
diffuseColor.rgb *= 1.0 + 0.16 * mesh
  * (1.0 - smoothstep(0.2, 0.6, length(fwidth(vPlace)) / 1.1));`,
    `normal = grainTilt(normal, 1.1, 0.16);
normal = grainTilt(normal, 24.0, 1.1);
${CREASES}`,
  );

/** Pores, veins which are barely seen, and a color which is not even */
export const skin = (): THREE.MeshPhysicalMaterial =>
  grained(
    new THREE.MeshPhysicalMaterial({
      vertexColors: true,
      roughness: 0.52,
      specularIntensity: 0.7,
      sheen: 0.15,
      sheenRoughness: 0.45,
      sheenColor: new THREE.Color("#c4553a"),
    }),
    "skin",
    `float flush = grainAt(vPlace / 34.0 + 300.0) - 0.5;
float spots = grainAt(vPlace / 5.0 + 300.0) - 0.5;
diffuseColor.rgb *= vec3(1.0) + flush * vec3(0.10, 0.22, 0.24)
  + spots * vec3(0.05, 0.09, 0.10);
// The hair is dark: strands, which let the skin be seen where it is short
float hair = 1.0 - smoothstep(0.06, 0.3, dot(vColor.rgb, vec3(0.4, 0.4, 0.2)));
vec3 strand = vec3(0.7, 8.0, 1.4);
float lock = grainAt(vPlace / strand + 300.0) - 0.5;
lock *= 1.0 - smoothstep(0.3, 0.8, length(fwidth(vPlace / strand)));
diffuseColor.rgb *= 1.0 + 1.5 * hair * lock;`,
    `normal = grainTilt(normal, 0.9, 0.07);
normal = grainTilt(normal, 13.0, 0.28 * (1.0 - hair));
normal = grainTilt(normal, strand, 0.5 * hair);`,
  );

/**
 * Holes of the shoes, from the place on the shoe, mm (x: from the ankle to the
 * toes): short cuts along hexagons, or round ones which get smaller away from
 * the middle of their band. They are on both sides of the foot.
 */
const HOLES = {
  road: `vec2 spot = vPlace.xy;
float along = (spot.x - 113.0) / 64.0;
float band = 1.0 - abs(spot.y + 43.0 - 20.0 * along * along) / 14.0;
band = min(band, 1.6 * (1.0 - abs(along)));
vec2 cell = spot / 7.6;
vec2 grid = vec2(1.0, 1.732);
vec2 a = mod(cell, grid) - 0.5 * grid;
vec2 b = mod(cell - 0.5 * grid, grid) - 0.5 * grid;
vec2 g = dot(a, a) < dot(b, b) ? a : b;
float turn = mod(atan(g.y, g.x) + 0.5236, 1.0472) - 0.5236;
float r = length(g);
float cut = max(0.42 - r * cos(turn), abs(r * sin(turn)) - 0.19);
float soft = max(0.02, fwidth(cell.x) + fwidth(cell.y));
float hole = (1.0 - smoothstep(-soft, soft, cut)) * smoothstep(0.0, 0.15, band);
hole *= 1.0 - smoothstep(0.25, 0.6, soft);`,
  gravel: `vec2 spot = vPlace.xy;
float along = (spot.x - 118.0) / 72.0;
float band = 1.0 - abs(spot.y + 36.0 - 17.0 * along * along) / 16.0;
band = min(band, 1.6 * (1.0 - abs(along)));
vec2 cell = spot / 3.8;
vec2 a = fract(cell) - 0.5;
vec2 b = fract(cell - 0.5) - 0.5;
float r = min(length(a), length(b));
float soft = max(0.03, 0.7 * (fwidth(cell.x) + fwidth(cell.y)));
float size = 0.27 * smoothstep(-0.1, 0.7, band);
float hole = (1.0 - smoothstep(size - soft, size + soft, r)) * step(0.0, band);
hole *= 1.0 - smoothstep(0.25, 0.6, soft);`,
  coat: "float hole = 0.0;",
  plain: "float hole = 0.0;",
};

/** Matt black microfibre of a shoe, with its holes, or its rough coat */
export function shoeSkin(kind: keyof typeof HOLES): THREE.MeshStandardMaterial {
  const coat = kind === "coat";
  const material = new THREE.MeshStandardMaterial({
    color: coat ? "#111214" : "#1f2022",
    roughness: coat ? 0.42 : 0.56,
    metalness: 0,
  });
  material.onBeforeCompile = (shader: Shader) => {
    shader.vertexShader = after(
      after(
        shader.vertexShader,
        "common",
        "varying vec3 vPlace;\nvarying float vUp;",
      ),
      "begin_vertex",
      "vPlace = position;\nvUp = normal.y;",
    );
    shader.fragmentShader = after(
      after(
        after(shader.fragmentShader, "common", `${GRAIN}\nvarying float vUp;`),
        "color_fragment",
        `${HOLES[kind]}
// They are drawn from the side
hole *= 1.0 - smoothstep(0.6, 0.8, abs(vUp));
diffuseColor.rgb *= 1.0 - 0.9 * hole;`,
      ),
      "normal_fragment_maps",
      coat
        ? "normal = grainTilt(normal, 1.5, 0.5);"
        : "normal = grainTilt(normal, 1.3, 0.07);",
    );
  };
  material.customProgramCacheKey = () => `shoe ${kind}`;
  return material;
}
