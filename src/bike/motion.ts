import * as THREE from "three";

/** Straight part of a wheel, which is blurred when the wheel turns */
export interface Rod {
  from: THREE.Vector3;
  to: THREE.Vector3;
  /** Across it, in the plane of the wheel */
  width: number;
  color: THREE.Color;
}

/**
 * Turn between two images from which the parts are blurred: a quarter of the
 * way between two of 32 spokes. Below it, the eye follows each spoke.
 */
const BLURRED = 0.05;
/** They are sharp again below this one: they do not flicker in between */
const SHARP = 0.04;
/** Share of the last image in the usual turn: a late one does not count alone */
const LATEST = 0.2;
/** The markings fade out between these turns */
const READABLE = 0.02;
const UNREADABLE = 0.25;
/** Of the surface which a rod sweeps */
const ALONG = 10;
const ACROSS = 12;

/** How well the markings are seen, 0: not at all */
export const legibility = (turn: number): number =>
  1 - THREE.MathUtils.smoothstep(Math.abs(turn), READABLE, UNREADABLE);

function createMaterial(turn: THREE.IUniform<number>) {
  const material = new THREE.MeshStandardMaterial({
    roughness: 0.5,
    metalness: 0.8,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
  });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.turn = turn;
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
attribute vec3 rodFrom;
attribute vec3 rodTo;
attribute float rodWidth;
uniform float turn;
varying float vCover;
varying float vInside;`,
      )
      .replace(
        "#include <begin_vertex>",
        `vec3 transformed = mix(rodFrom, rodTo, position.y);
vec2 rodSide = normalize((rodTo - rodFrom).yx * vec2(-1.0, 1.0));
// Only what goes sideways widens it: near the hub the spokes slide along
// themselves
float pace = dot(vec2(-transformed.y, transformed.x), rodSide) * turn;
float swept = max(abs(pace), 1e-3);
vCover = rodWidth / (rodWidth + swept);
// Twice as wide, but fading towards its edges, which would be seen
float across = 2.0 * position.x - 1.0;
vInside = (1.0 - abs(across)) * (1.0 + 0.5 * rodWidth / swept);
transformed.xy += rodSide * 0.5 * across * rodWidth * (pace < 0.0 ? -1.0 : 1.0);
float turned = (0.5 + across) * turn;
transformed.xy = mat2(cos(turned), sin(turned), -sin(turned), cos(turned)) * transformed.xy;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        "#include <common>\nvarying float vCover;\nvarying float vInside;",
      )
      .replace(
        "#include <normal_fragment_begin>",
        `#include <normal_fragment_begin>
float facing = dot(normal, normalize(vViewPosition));
if (facing < 0.0) normal = -normal;
// More spokes are behind each other when seen from the front
diffuseColor.a *= 1.0 - pow(1.0 - vCover, 1.0 / max(abs(facing), 0.25));
diffuseColor.a *= clamp(vInside, 0.0, 1.0);`,
      );
  };
  return material;
}

/** What the rods of a wheel sweep between two images */
function createSwept(rods: readonly Rod[]): THREE.InstancedBufferGeometry {
  const geometry = new THREE.InstancedBufferGeometry();
  const patch = new THREE.PlaneGeometry(1, 1, ACROSS, ALONG);
  patch.translate(0.5, 0.5, 0);
  geometry.index = patch.index;
  geometry.setAttribute("position", patch.attributes.position);
  geometry.setAttribute("normal", patch.attributes.normal);
  const set = (name: string, size: number, value: (rod: Rod) => number[]) =>
    geometry.setAttribute(
      name,
      new THREE.InstancedBufferAttribute(
        new Float32Array(rods.flatMap(value)),
        size,
      ),
    );
  set("rodFrom", 3, ({ from }) => from.toArray());
  set("rodTo", 3, ({ to }) => to.toArray());
  set("rodWidth", 1, ({ width }) => [width]);
  set("color", 3, ({ color }) => color.toArray());
  geometry.instanceCount = rods.length;
  return geometry;
}

/** Markings of the wheels, which fade out without the ones of the frame */
const fading = new Map<THREE.Material, THREE.Material>();

function fadingCopy(material: THREE.Material): THREE.Material {
  let copy = fading.get(material);
  if (!copy) {
    copy = material.clone();
    fading.set(material, copy);
  }
  return copy;
}

const turn: THREE.IUniform<number> = { value: 0 };
/** Shared by all the wheels, which turn together; never disposed */
const swept = createMaterial(turn);

/**
 * Blur of a wheel: sharp spokes would seem to stand still or to go backwards.
 * Each one gives way to the surface it sweeps between two images.
 */
export class MotionBlur extends THREE.Mesh<
  THREE.InstancedBufferGeometry,
  THREE.MeshStandardMaterial
> {
  readonly sharp: readonly THREE.Object3D[];
  private readonly marks: THREE.Mesh[];
  /** Usual turn between two of the last images, either way */
  private pace = 0;

  /** sharp: what is drawn when the wheel is still, instead of the rods */
  constructor(
    wheel: THREE.Object3D,
    rods: readonly Rod[],
    sharp: readonly THREE.Object3D[],
  ) {
    super(createSwept(rods), swept);
    this.sharp = sharp;
    this.marks = wheel.children.filter(
      (o): o is THREE.Mesh<THREE.BufferGeometry, THREE.Material> =>
        o instanceof THREE.Mesh && o.material.transparent,
    );
    for (const mark of this.marks) {
      mark.material = fadingCopy(mark.material as THREE.Material);
    }
    this.frustumCulled = false;
    this.visible = false;
    // Above the floor, which is transparent too
    this.renderOrder = 1;
    wheel.add(this);
  }

  /** angle: turned by the wheel since the last image, 0 when it is still */
  show(angle: number): void {
    turn.value = angle;
    this.pace =
      angle === 0
        ? 0
        : THREE.MathUtils.lerp(this.pace, Math.abs(angle), LATEST);
    this.visible = this.pace > (this.visible ? SHARP : BLURRED);
    for (const part of this.sharp) part.visible = !this.visible;
    const opacity = legibility(angle);
    for (const mark of this.marks) {
      (mark.material as THREE.Material).opacity = opacity;
      mark.visible = opacity > 0;
    }
  }

  /** The patch is only placed by its shader */
  override raycast(): void {}
}
