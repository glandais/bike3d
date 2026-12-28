import * as THREE from "three";

/** Size of a floor tile, in mm */
const TILE = 1000;
const RADIUS = 5000;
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

const FUNCTIONS = /* glsl */ `
varying vec2 vFloor;
uniform vec4 stance;
uniform float standing;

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
  private readonly uniforms = {
    /** Rear contact, front contact, radius of the wheels, width of the tires */
    stance: { value: new THREE.Vector4(-400, 580, 334, 28) },
    standing: { value: 1 },
  };

  constructor() {
    super(new THREE.CircleGeometry(RADIUS, 64), createMaterial());
    this.rotation.x = -Math.PI / 2;
    this.receiveShadow = true;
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
    let fragment = shader.fragmentShader;
    fragment = insert(
      fragment,
      "shadowmap_pars_fragment",
      `#include <shadowmap_pars_fragment>\n${FUNCTIONS}`,
    );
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

  showWheels(shown: boolean): void {
    this.uniforms.standing.value = shown ? 1 : 0;
  }

  /** Makes the floor go backwards, distance in mm */
  roll(distance: number): void {
    const { offset } = this.material.map!;
    offset.x = (offset.x + distance / TILE) % 1;
  }
}
