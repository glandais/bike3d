import * as THREE from "three";

/** Size of a floor tile, in mm */
const TILE = 1000;
const RADIUS = 5000;
/**
 * Half of the size of the key light over its distance: the penumbra of a part
 * grows by this much for each mm between the part and the floor
 */
export const LIGHT_SPREAD = 0.07;
/** Longest way of the light from a part of the bike to the floor, in mm */
const FARTHEST = 1400;
/**
 * How far from its shadow a part still hides some of the light, in mm: the
 * light is tilted, and a photo moves the lamp by the size of the light
 */
const MARGIN = 1.6 * FARTHEST * LIGHT_SPREAD;
/** Of the radius: the floor is transparent from 0.75 */
const DRAWN = 0.78;

/** How the wheels stand on the floor, in mm */
export interface Stance {
  rear: number;
  front: number;
  wheelRadius: number;
  tireWidth: number;
}

function canvasTexture(
  size: number,
  paint: (ctx: CanvasRenderingContext2D) => void,
): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  paint(canvas.getContext("2d")!);
  return new THREE.CanvasTexture(canvas);
}

function createMaterial(): THREE.MeshStandardMaterial {
  const map = canvasTexture(1024, (ctx) => {
    ctx.fillStyle = "#a9aaab";
    ctx.fillRect(0, 0, 1024, 1024);
    // Concrete grain
    const image = ctx.getImageData(0, 0, 1024, 1024);
    for (let i = 0; i < image.data.length; i += 4) {
      const noise = (Math.random() - 0.5) * 16;
      for (let c = 0; c < 3; c++) image.data[i + c] += noise;
    }
    ctx.putImageData(image, 0, 0);
    ctx.fillStyle = "#858687";
    ctx.fillRect(0, 0, 1024, 5);
    ctx.fillRect(0, 0, 5, 1024);
  });
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.setScalar((2 * RADIUS) / TILE);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 16;
  // The floor melts into the backdrop
  const alphaMap = canvasTexture(256, (ctx) => {
    const gradient = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
    gradient.addColorStop(0, "#fff");
    gradient.addColorStop(0.2, "#fff");
    gradient.addColorStop(0.75, "#000");
    gradient.addColorStop(1, "#000");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 256, 256);
  });
  return new THREE.MeshStandardMaterial({
    map,
    alphaMap,
    transparent: true,
    roughness: 0.75,
    dithering: true,
  });
}

/** Only what is seen of the floor, with the coordinates of all of it */
function createShape(): THREE.CircleGeometry {
  const shape = new THREE.CircleGeometry(DRAWN * RADIUS, 64);
  const { position, uv } = shape.attributes;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(
      i,
      0.5 + position.getX(i) / (2 * RADIUS),
      0.5 + position.getY(i) / (2 * RADIUS),
    );
  }
  return shape;
}

const FUNCTIONS = /* glsl */ `
varying vec2 vFloor;
uniform sampler2D keyNearness;
uniform float keySpread;
uniform float keyTurn;
uniform vec4 stance;
uniform float standing;
/** Around the bike, on the floor and above it */
uniform vec4 around;
uniform float top;
/** Way of the light across the floor for each mm down */
uniform vec2 slope;

#ifdef USE_SHADOWMAP
/** Whether the light goes through the box around the bike before it is here */
bool behindBike() {
  vec2 here = vec2(vFloor.x, -vFloor.y);
  vec2 a = (around.xy - here) / slope;
  vec2 b = (around.zw - here) / slope;
  vec2 low = min(a, b);
  vec2 high = max(a, b);
  return max(max(low.x, low.y), 0.0) <= min(min(high.x, high.y), top);
}

/** The farther a part is from the floor, the softer its shadow is */
float softShadow(sampler2DShadow map, vec2 size, vec4 coord) {
  if (!behindBike()) return 1.0;
  vec3 here = coord.xyz / coord.w;
  if (any(lessThan(here, vec3(0.0))) || any(greaterThan(here, vec3(1.0)))) {
    return 1.0;
  }
  float turn = (interleavedGradientNoise(gl_FragCoord.xy) + keyTurn) * PI2;
  float texel = 1.0 / size.x;
  float total = 0.0;
  float found = 0.0;
  for (int i = 0; i < SEARCHES; i++) {
    // More of them near the middle, where the parts close to the floor count
    float r = float(i) / float(SEARCHES);
    vec2 offset = vogelDiskSample(i, SEARCHES, turn) * r * FARTHEST_GAP * keySpread;
    // Not filtered: the edges would be between a part and nothing
    float nearness = texelFetch(keyNearness, ivec2((here.xy + offset) * size), 0).r;
    if (nearness > 0.998) continue;
    float gap = here.z - 1.0 + nearness;
    // Too low to hide any of the light from here
    if (length(offset) > gap * keySpread + texel) continue;
    total += gap;
    found++;
  }
  if (found == 0.0) return texture(map, here);
  float radius = max(keySpread * total / found, 1.5 * texel);
  float light = 0.0;
  for (int i = 0; i < SAMPLES; i++) {
    vec2 offset = vogelDiskSample(i, SAMPLES, turn) * radius;
    light += texture(map, vec3(here.xy + offset, here.z));
  }
  return light / float(SAMPLES);
}
#endif

/** Part of the light of the room which a tire hides, as a cylinder does */
float hiddenBy(float wheel) {
  float x = vFloor.x - wheel;
  float half_ = 0.5 * stance.w;
  float height = half_ + 0.5 * x * x / stance.z;
  return asin(half_ / length(vec2(vFloor.y, height))) / PI_HALF;
}
`;

/** The floor of the studio, with the shadows of the bike */
export class Floor extends THREE.Mesh<
  THREE.CircleGeometry,
  THREE.MeshStandardMaterial
> {
  /** Of the whole key light, for keySpread */
  private readonly spread: number;
  private readonly uniforms = {
    /** 1 - depth, seen from the key light, 1 where there is nothing */
    keyNearness: { value: null as THREE.Texture | null },
    /** Growth of the penumbra in the shadow map, for a gap in its depth */
    keySpread: { value: 0 },
    /** Turns the noise of the shadows, from 0 to 1 */
    keyTurn: { value: 0 },
    /** Rear contact, front contact, radius of the wheels, width of the tires */
    stance: { value: new THREE.Vector4(-400, 580, 334, 28) },
    standing: { value: 1 },
    around: { value: new THREE.Vector4(-RADIUS, -RADIUS, RADIUS, RADIUS) },
    top: { value: FARTHEST },
    slope: { value: new THREE.Vector2() },
  };

  constructor(key: THREE.DirectionalLight) {
    super(createShape(), createMaterial());
    this.rotation.x = -Math.PI / 2;
    this.receiveShadow = true;

    const { left, right, near, far } = key.shadow.camera;
    this.spread = (LIGHT_SPREAD * (far - near)) / (right - left);
    this.uniforms.keySpread.value = this.spread;
    const { x, y, z } = key.position.clone().sub(key.target.position);
    this.uniforms.slope.value.set(x / y, z / y);
    this.material.defines = {
      ...this.material.defines,
      SEARCHES: 8,
      SAMPLES: 10,
      FARTHEST_GAP: (FARTHEST / (far - near)).toFixed(4),
    };
    // The shadow map is drawn just before the floor, which is transparent
    this.onBeforeRender = () => {
      this.uniforms.keyNearness.value = key.shadow.map?.texture ?? null;
    };
    this.material.onBeforeCompile = (shader) => this.patch(shader);
  }

  private patch(shader: THREE.WebGLProgramParametersWithUniforms): void {
    Object.assign(shader.uniforms, this.uniforms);
    const insert = (text: string, chunk: string, added: string) =>
      text.replace(`#include <${chunk}>`, () => added);
    shader.vertexShader = insert(
      insert(
        shader.vertexShader,
        "common",
        "#include <common>\nvarying vec2 vFloor;",
      ),
      "begin_vertex",
      "#include <begin_vertex>\nvFloor = position.xy;",
    );
    const lights = THREE.ShaderChunk.lights_fragment_begin.replace(
      /getShadow\( directionalShadowMap\[ i \].*?(vDirectionalShadowCoord\[ i \]) \)/,
      "softShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, $1 )",
    );
    let fragment = shader.fragmentShader;
    fragment = insert(
      fragment,
      "shadowmap_pars_fragment",
      `#include <shadowmap_pars_fragment>\n${FUNCTIONS}`,
    );
    fragment = insert(fragment, "lights_fragment_begin", lights);
    fragment = insert(
      fragment,
      "opaque_fragment",
      `outgoingLight *= 1.0 - 0.92 * standing * max(hiddenBy(stance.x), hiddenBy(stance.y));
// The light is on the bike
outgoingLight *= mix(1.0, 0.6, smoothstep(500.0, 3200.0, length(vFloor)));
#include <opaque_fragment>`,
    );
    shader.fragmentShader = fragment;
  }

  /** Where the wheels touch the floor */
  stand({ rear, front, wheelRadius, tireWidth }: Stance): void {
    this.uniforms.stance.value.set(rear, front, wheelRadius, tireWidth);
  }

  /** box: around the bike, however its parts turn; elsewhere it has no shadow */
  cover({ min, max }: THREE.Box3): void {
    const { around, top } = this.uniforms;
    around.value.set(min.x, min.z, max.x, max.z);
    around.value.add(new THREE.Vector4(-MARGIN, -MARGIN, MARGIN, MARGIN));
    top.value = max.y;
  }

  showWheels(shown: boolean): void {
    this.uniforms.standing.value = shown ? 1 : 0;
  }

  /** part: of the size of the key light, for the softness of the shadows */
  light(part: number, turn: number): void {
    this.uniforms.keySpread.value = part * this.spread;
    this.uniforms.keyTurn.value = turn;
  }

  /** Makes the floor go backwards, distance in mm */
  roll(distance: number): void {
    const { offset } = this.material.map!;
    offset.x = (offset.x + distance / TILE) % 1;
  }
}
