import * as THREE from "three";

/** Paper backdrop, lit behind the bike and darker in the corners */
export class Backdrop extends THREE.Mesh<
  THREE.PlaneGeometry,
  THREE.ShaderMaterial
> {
  constructor() {
    const middle = new THREE.Vector2();
    const height = { value: 1 };
    super(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        uniforms: {
          middle: { value: middle },
          height,
          lit: { value: new THREE.Color(0.8, 0.81, 0.82) },
          dark: { value: new THREE.Color(0.25, 0.262, 0.28) },
        },
        vertexShader:
          "void main() { gl_Position = vec4(position.xy, 1.0, 1.0); }",
        fragmentShader: /* glsl */ `
#include <common>
#include <dithering_pars_fragment>
uniform vec2 middle;
uniform float height;
uniform vec3 lit;
uniform vec3 dark;
void main() {
  vec2 p = (gl_FragCoord.xy - middle) / height;
  float away = length(p * vec2(0.75, 1.0));
  gl_FragColor = vec4(mix(lit, dark, smoothstep(0.0, 1.05, away)), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <dithering_fragment>
}`,
        dithering: true,
        depthTest: false,
        depthWrite: false,
      }),
    );
    this.frustumCulled = false;
    this.renderOrder = -1;
    const size = new THREE.Vector2();
    // The panels move the bike away from the middle of the image
    this.onBeforeRender = (renderer, _, camera) => {
      renderer.getDrawingBufferSize(size);
      middle.copy(size).multiplyScalar(0.5);
      height.value = size.y;
      const view = (camera as THREE.PerspectiveCamera).view;
      if (!view?.enabled) return;
      // A photo is only a part of the page
      const scale = size.y / view.height;
      height.value = view.fullHeight * scale;
      middle.x = (view.fullWidth / 2 - view.offsetX) * scale;
      middle.y = size.y - (view.fullHeight / 2 - view.offsetY) * scale;
    };
  }
}
