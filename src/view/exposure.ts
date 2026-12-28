import * as THREE from "three";
import { SAMPLES, type Sample, sampleAt } from "./samples.ts";

const VERTEX = "void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }";

/** Works on the pixels of the images as they are shown */
function createPass(
  uniforms: Record<string, THREE.IUniform>,
  body: string,
  options: THREE.ShaderMaterialParameters = {},
): THREE.ShaderMaterial {
  const names = Object.keys(uniforms).map((name) =>
    name === "share" ? "uniform float share;" : `uniform sampler2D ${name};`,
  );
  return new THREE.ShaderMaterial({
    uniforms,
    vertexShader: VERTEX,
    fragmentShader: `${names.join("\n")}
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy);
  gl_FragColor = ${body};
}`,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    ...options,
  });
}

/**
 * Long exposure of a scene where nothing moves: the mean of many images, each
 * from another point of the lens, under another point of the lamp. It gives
 * smooth edges, soft shadows and a depth of field, one image per frame.
 */
export class Exposure {
  private readonly renderer: THREE.WebGLRenderer;
  /** Can add images of floats, most phones cannot */
  private readonly precise: boolean;
  /** Of the images already added */
  private count = 0;
  /** What is on the canvas, and the image without any shift */
  private last: THREE.FramebufferTexture | null = null;
  private plain: THREE.FramebufferTexture | null = null;
  private sum: THREE.WebGLRenderTarget | null = null;
  private readonly camera = new THREE.Camera();
  private readonly quad: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly add = createPass(
    { image: { value: null } },
    "texelFetch(image, at, 0)",
    {
      transparent: true,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
    },
  );
  /** From the plain image to the mean, for the change not to be seen */
  private readonly show = createPass(
    { plain: { value: null }, sum: { value: null }, share: { value: 0 } },
    `vec4(mix(
    texelFetch(plain, at, 0).rgb,
    texelFetch(sum, at, 0).rgb / texelFetch(sum, at, 0).a,
    share
  ), 1.0)`,
  );

  constructor(renderer: THREE.WebGLRenderer) {
    this.renderer = renderer;
    this.precise =
      renderer.extensions.has("EXT_color_buffer_float") &&
      renderer.extensions.has("EXT_float_blend");
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.show);
    this.quad.frustumCulled = false;
  }

  get done(): boolean {
    return this.count === SAMPLES;
  }

  /** Part of the images which are already added */
  get share(): number {
    return this.count / SAMPLES;
  }

  /** Something changed: to call after the plain image is drawn */
  restart(): void {
    this.count = 0;
    this.free();
  }

  /** Adds an image, and shows the result; draw: null for the plain image */
  step(draw: (sample: Sample | null) => void): void {
    if (this.done) return;
    if (!this.sum || !this.last || !this.plain) {
      const size = this.renderer.getDrawingBufferSize(new THREE.Vector2());
      this.last = new THREE.FramebufferTexture(size.x, size.y);
      this.plain = new THREE.FramebufferTexture(size.x, size.y);
      this.sum = new THREE.WebGLRenderTarget(size.x, size.y, {
        // Half floats would round the sum: steps in the backdrop
        type: this.precise ? THREE.FloatType : THREE.HalfFloatType,
        minFilter: THREE.NearestFilter,
        magFilter: THREE.NearestFilter,
        depthBuffer: false,
      });
      // The canvas does not keep what was drawn in the previous frame
      draw(null);
      this.renderer.copyFramebufferToTexture(this.plain);
      return;
    }
    draw(sampleAt(this.count));
    this.renderer.copyFramebufferToTexture(this.last);
    this.count++;
    this.add.uniforms.image.value = this.last;
    this.pass(this.add, this.sum, this.count === 1);
    const { uniforms } = this.show;
    uniforms.plain.value = this.plain;
    uniforms.sum.value = this.sum.texture;
    uniforms.share.value = THREE.MathUtils.smoothstep(this.count, 0, SAMPLES);
    this.pass(this.show, null, false);
    if (this.done) this.free();
  }

  private pass(
    material: THREE.ShaderMaterial,
    target: THREE.WebGLRenderTarget | null,
    clear: boolean,
  ): void {
    const { renderer, quad } = this;
    const { autoClear } = renderer;
    renderer.autoClear = false;
    quad.material = material;
    renderer.setRenderTarget(target);
    if (clear) {
      const alpha = renderer.getClearAlpha();
      renderer.setClearAlpha(0);
      renderer.clear();
      renderer.setClearAlpha(alpha);
    }
    renderer.render(quad, this.camera);
    renderer.setRenderTarget(null);
    renderer.autoClear = autoClear;
  }

  /** These images are as large as the screen */
  private free(): void {
    this.last?.dispose();
    this.plain?.dispose();
    this.sum?.dispose();
    this.last = this.plain = this.sum = null;
  }
}
