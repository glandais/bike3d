import * as THREE from "three";
import { HIDDEN, type Shaded, unbury } from "../bike/occlusion.ts";

/** Directions from which the parts are seen */
const VIEWS = 128;
/** Of the depth maps, pixels */
const SIZE = 1536;
/** Vertices per line of the textures */
const LINE = 2048;
/** Spent at most per frame, unless a single stage takes longer, ms */
const SLICE = 5;
/** Vertices copied at each stage */
const CHUNK = 20000;
/** Nothing has to be built for this long, ms */
const SETTLED = 250;
/** For the shade to appear, ms */
const FADE = 400;

const PLAIN = "void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }";

const createPass = (
  uniforms: Record<string, THREE.IUniform>,
  fragmentShader: string,
  options: THREE.ShaderMaterialParameters = {},
) =>
  new THREE.ShaderMaterial({
    uniforms,
    vertexShader: PLAIN,
    fragmentShader,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    ...options,
  });

/** Evenly spread over the sphere, in an order which jumps around it */
export function viewDirection(i: number): THREE.Vector3 {
  const k = (i * 55) % VIEWS;
  const y = 1 - (2 * k + 1) / VIEWS;
  const a = k * Math.PI * (3 - Math.sqrt(5));
  const r = Math.sqrt(1 - y * y);
  return new THREE.Vector3(r * Math.cos(a), y, r * Math.sin(a));
}

/** The parts at one moment */
interface Moment {
  scene: THREE.Scene;
  bounds: THREE.Sphere;
  /** Of the vertices, one after the other */
  places: THREE.DataTexture;
  normals: THREE.DataTexture;
}

interface Fade {
  attribute: THREE.BufferAttribute;
  /** Before, and once it has appeared */
  from: Uint8Array;
  full: Uint8Array;
  age: number;
}

const trianglesIn = ({ children }: THREE.Scene) =>
  (children as THREE.Mesh[]).reduce((sum, { geometry }) => {
    const { index, attributes } = geometry;
    return sum + (index ?? attributes.position).count / 3;
  }, 0);

/**
 * Shade between the parts: the share of the surroundings which each vertex does
 * not see. It is computed once by the graphics card, a few views per frame.
 */
export class Occlusion {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly most: number;
  private readonly able: boolean;
  private readonly done = new Map<number, string>();
  private queue: { slot: number; shaded: Shaded }[] = [];
  /** What is being computed; it gives the triangles drawn at each stage */
  private work: Generator<number, void> | null = null;
  private wait = 0;
  private fades: Fade[] = [];
  private depth: THREE.WebGLRenderTarget | null = null;
  private readonly eye = new THREE.OrthographicCamera();
  private readonly camera = new THREE.Camera();
  private readonly solid = new THREE.MeshBasicMaterial({
    side: THREE.DoubleSide,
    colorWrite: false,
  });
  private readonly quad: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly look = createPass(
    {
      places: { value: null },
      normals: { value: null },
      depth: { value: null },
      seen: { value: new THREE.Matrix4() },
      toEye: { value: new THREE.Vector3() },
    },
    `uniform highp sampler2D places;
uniform highp sampler2D normals;
uniform highp sampler2DShadow depth;
uniform mat4 seen;
uniform vec3 toEye;
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy);
  vec3 normal = texelFetch(normals, at, 0).xyz;
  float facing = dot(normal, toEye);
  if (facing <= 0.0) discard;
  // Out of its own surface, whose triangles are flat
  vec3 place = texelFetch(places, at, 0).xyz + 1.2 * normal + 0.8 * toEye;
  vec3 p = (seen * vec4(place, 1.0)).xyz * 0.5 + 0.5;
  gl_FragColor = vec4(facing * texture(depth, p), 0.0, 0.0, facing);
}`,
    {
      transparent: true,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
    },
  );
  private readonly result = createPass(
    { sum: { value: null } },
    `uniform highp sampler2D sum;
void main() {
  vec4 s = texelFetch(sum, ivec2(gl_FragCoord.xy), 0);
  gl_FragColor = vec4(s.a > 0.0 ? 1.0 - s.r / s.a : 0.0, 0.0, 0.0, 1.0);
}`,
  );

  /** most: triangles drawn per frame, unless a single view has more */
  constructor(renderer: THREE.WebGLRenderer, most: number) {
    this.renderer = renderer;
    this.most = most;
    this.able = renderer.extensions.has("EXT_color_buffer_float");
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.look);
    this.quad.frustumCulled = false;
  }

  /** Something is still to be computed or to appear */
  get busy(): boolean {
    return this.queue.length > 0 || this.fades.length > 0;
  }

  /** What is being computed is out of date */
  cancel(): void {
    this.work?.return();
    this.work = null;
    this.queue = [];
  }

  /** To call when parts were built: only the ones which changed are computed */
  update(groups: readonly Shaded[]): void {
    if (!this.able) return;
    this.cancel();
    this.wait = 0;
    this.queue = groups.flatMap((shaded, slot) =>
      shaded.receivers.length && this.done.get(slot) !== shaded.key
        ? [{ slot, shaded }]
        : [],
    );
  }

  /** dt: ms since the last call; returns whether the image changes */
  step(dt: number): boolean {
    if (this.queue.length && !this.work) {
      this.wait += dt;
      if (this.wait > SETTLED) this.work = this.compute(this.queue[0].shaded);
    }
    const start = performance.now();
    let drawn = 0;
    while (
      this.work &&
      drawn < this.most &&
      performance.now() - start < SLICE
    ) {
      const { value, done } = this.work.next();
      if (done) this.next();
      else drawn += value;
    }
    return this.fade(dt);
  }

  private next(): void {
    const { slot, shaded } = this.queue.shift()!;
    this.done.set(slot, shaded.key);
    this.work = this.queue.length ? this.compute(this.queue[0].shaded) : null;
    if (this.work) return;
    this.depth?.depthTexture?.dispose();
    this.depth?.dispose();
    this.depth = null;
  }

  private *compute(shaded: Shaded): Generator<number, void> {
    const { receivers, occluders, poses } = shaded;
    const count = receivers.reduce(
      (sum, r) => sum + r.geometry.attributes.position.count,
      0,
    );
    const lines = Math.ceil(count / LINE);
    const target = (type: THREE.TextureDataType) =>
      new THREE.WebGLRenderTarget(LINE, lines, {
        type,
        minFilter: THREE.NearestFilter,
        magFilter: THREE.NearestFilter,
        depthBuffer: false,
      });
    // What bends would have moved between two views
    const copies = poses?.() ?? [];
    const moments: Moment[] = [];
    const sum = target(THREE.HalfFloatType);
    const bytes = target(THREE.UnsignedByteType);
    try {
      if (!poses) moments.push(yield* this.moment(receivers, occluders, lines));
      for (const geometry of copies) {
        const { matrixWorld } = receivers[0];
        const shape = [{ geometry, matrixWorld }];
        moments.push(yield* this.moment(shape, shape, lines));
      }
      if (!moments.length) return;
      for (let i = 0; i < VIEWS; i++) {
        this.view(moments[i % moments.length], sum, i);
        yield trianglesIn(moments[i % moments.length].scene);
      }
      this.result.uniforms.sum.value = sum.texture;
      this.pass(this.result, bytes, false);
      const pixels = new Uint8Array(4 * LINE * lines);
      let arrived = false;
      this.renderer
        .readRenderTargetPixelsAsync(bytes, 0, 0, LINE, lines, pixels)
        .then(() => (arrived = true))
        // Without the shade, the parts are as they were
        .catch(() => (pixels.fill(0), (arrived = true)));
      while (!arrived) yield Infinity;
      yield* this.shade(receivers, pixels);
    } finally {
      for (const { places, normals } of moments) {
        places.dispose();
        normals.dispose();
      }
      for (const o of [sum, bytes, ...copies]) o.dispose();
    }
  }

  /** Copies where the vertices are */
  private *moment(
    receivers: Shaded["occluders"],
    occluders: Shaded["occluders"],
    lines: number,
  ): Generator<number, Moment> {
    const scene = new THREE.Scene();
    scene.matrixWorldAutoUpdate = false;
    scene.overrideMaterial = this.solid;
    const box = new THREE.Box3();
    for (const { geometry, matrixWorld } of occluders) {
      const copy = new THREE.Mesh(geometry, this.solid);
      copy.matrixAutoUpdate = copy.matrixWorldAutoUpdate = false;
      copy.matrixWorld.copy(matrixWorld);
      copy.frustumCulled = false;
      scene.add(copy);
    }
    // They may move until the last vertex is copied
    const placed = receivers.map(({ geometry, matrixWorld }) => ({
      geometry,
      matrix: matrixWorld.clone(),
    }));
    for (const { geometry, matrixWorld } of scene.children as THREE.Mesh[]) {
      if (!geometry.boundingBox) geometry.computeBoundingBox();
      box.union(geometry.boundingBox!.clone().applyMatrix4(matrixWorld));
      yield 0;
    }

    const places = new Float32Array(LINE * lines * 4);
    const normals = new Int8Array(LINE * lines * 4);
    let at = 0;
    for (const { geometry, matrix } of placed) {
      const { position, normal } = geometry.attributes;
      const m = matrix.elements;
      const n = new THREE.Matrix3().getNormalMatrix(matrix).elements;
      for (let i = 0; i < position.count; i++, at += 4) {
        if (i % CHUNK === CHUNK - 1) yield 0;
        let [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
        places[at] = m[0] * x + m[4] * y + m[8] * z + m[12];
        places[at + 1] = m[1] * x + m[5] * y + m[9] * z + m[13];
        places[at + 2] = m[2] * x + m[6] * y + m[10] * z + m[14];
        [x, y, z] = [normal.getX(i), normal.getY(i), normal.getZ(i)];
        const nx = n[0] * x + n[3] * y + n[6] * z;
        const ny = n[1] * x + n[4] * y + n[7] * z;
        const nz = n[2] * x + n[5] * y + n[8] * z;
        const scale = 127 / (Math.hypot(nx, ny, nz) || 1);
        normals[at] = Math.round(nx * scale);
        normals[at + 1] = Math.round(ny * scale);
        normals[at + 2] = Math.round(nz * scale);
      }
    }
    const texture = (
      data: Float32Array<ArrayBuffer> | Int8Array<ArrayBuffer>,
      type: THREE.TextureDataType,
    ) => {
      const map = new THREE.DataTexture(
        data,
        LINE,
        lines,
        THREE.RGBAFormat,
        type,
      );
      // three does not find it by itself
      if (type === THREE.ByteType) map.internalFormat = "RGBA8_SNORM";
      map.needsUpdate = true;
      return map;
    };
    return {
      scene,
      bounds: box.getBoundingSphere(new THREE.Sphere()),
      places: texture(places, THREE.FloatType),
      normals: texture(normals, THREE.ByteType),
    };
  }

  private *shade(
    receivers: readonly THREE.Mesh[],
    pixels: Uint8Array,
  ): Generator<number, void> {
    const fades: Fade[] = [];
    let at = 0;
    for (const { geometry } of receivers) {
      const { count } = geometry.attributes.position;
      const full = new Uint8Array(count);
      for (let i = 0; i < count; i++, at += 4) full[i] = pixels[at];
      unbury(full, geometry.index?.array ?? null);
      // Another one would leave the previous one on the graphics card
      const attribute =
        (geometry.getAttribute(HIDDEN) as THREE.BufferAttribute | undefined) ??
        new THREE.BufferAttribute(new Uint8Array(count), 1, true);
      geometry.setAttribute(HIDDEN, attribute);
      const from = (attribute.array as Uint8Array).slice();
      fades.push({ attribute, from, full, age: 0 });
      yield 0;
    }
    this.fades.push(...fades);
  }

  /** What a direction sees of the parts */
  private view(job: Moment, sum: THREE.WebGLRenderTarget, index: number): void {
    const { renderer, eye, look } = this;
    if (!this.depth) {
      const depthTexture = new THREE.DepthTexture(
        SIZE,
        SIZE,
        THREE.UnsignedIntType,
      );
      depthTexture.compareFunction = THREE.LessEqualCompare;
      depthTexture.minFilter = depthTexture.magFilter = THREE.LinearFilter;
      this.depth = new THREE.WebGLRenderTarget(SIZE, SIZE, { depthTexture });
    }
    const { center, radius } = job.bounds;
    const direction = viewDirection(index);
    const half = radius + 5;
    eye.left = eye.bottom = -half;
    eye.right = eye.top = half;
    eye.near = 0;
    eye.far = 2 * half;
    eye.updateProjectionMatrix();
    eye.position.copy(center).addScaledVector(direction, half);
    eye.lookAt(center);
    eye.updateMatrixWorld();
    renderer.setRenderTarget(this.depth);
    renderer.render(job.scene, eye);
    const { uniforms } = look;
    uniforms.places.value = job.places;
    uniforms.normals.value = job.normals;
    uniforms.depth.value = this.depth.depthTexture;
    uniforms.toEye.value.copy(direction);
    uniforms.seen.value.multiplyMatrices(
      eye.projectionMatrix,
      eye.matrixWorldInverse,
    );
    this.pass(look, sum, index === 0);
  }

  private pass(
    material: THREE.ShaderMaterial,
    target: THREE.WebGLRenderTarget,
    clear: boolean,
  ): void {
    const { renderer, quad } = this;
    const { autoClear } = renderer;
    const alpha = renderer.getClearAlpha();
    renderer.autoClear = false;
    quad.material = material;
    renderer.setRenderTarget(target);
    if (clear) {
      renderer.setClearAlpha(0);
      renderer.clear();
      renderer.setClearAlpha(alpha);
    }
    renderer.render(quad, this.camera);
    renderer.setRenderTarget(null);
    renderer.autoClear = autoClear;
  }

  /** The shade appears little by little, or takes the place of another one */
  private fade(dt: number): boolean {
    const changed = this.fades.length > 0;
    for (const fade of this.fades) {
      fade.age = Math.min(fade.age + dt, FADE);
      const share = THREE.MathUtils.smoothstep(fade.age, 0, FADE);
      const { array } = fade.attribute;
      for (let i = 0; i < array.length; i++)
        array[i] = fade.from[i] + (fade.full[i] - fade.from[i]) * share;
      fade.attribute.needsUpdate = true;
    }
    this.fades = this.fades.filter(({ age }) => age < FADE);
    return changed;
  }
}
