import * as THREE from "three";
import { v3 } from "../bike/shapes.ts";
import { SHADOWS } from "../bike/stand-ins.ts";
import { Backdrop } from "./backdrop.ts";
import { PHONE } from "./device.ts";
import { Floor, LIGHT_SPREAD, type Stance } from "./floor.ts";
import type { Sample } from "./samples.ts";

/** From the middle of the bike to the key light */
const KEY = v3(500, 1700, 1100);
/** Of the key light: what each image of a long exposure sees of it */
const KEY_PART = 0.3;
/** Half of the width which the shadow map covers, mm */
const COVERED = 1000;
/** Of the shadow map, pixels */
const SHADOW_MAP = PHONE ? 2048 : 4096;

/** Photo studio with soft boxes, only seen in the reflections */
function createEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const scene = new THREE.Scene();
  const add = (g: THREE.BufferGeometry, color: string, intensity: number) => {
    const material = new THREE.MeshBasicMaterial({
      color,
      side: THREE.DoubleSide,
    });
    material.color.multiplyScalar(intensity);
    const mesh = new THREE.Mesh(g, material);
    scene.add(mesh);
    return mesh;
  };
  const softBox = (
    position: THREE.Vector3,
    w: number,
    h: number,
    i: number,
  ) => {
    // Brighter in the middle, as the cloth in front of a lamp; same light overall
    const cloth = new THREE.PlaneGeometry(w, h, 16, 16);
    const { uv } = cloth.attributes;
    const shine = Array.from({ length: uv.count }, (_, k) => {
      const [x, y] = [2 * uv.getX(k) - 1, 2 * uv.getY(k) - 1];
      return 0.3 + 1.575 * (1 - x * x) * (1 - y * y);
    }).flatMap((v) => [v, v, v]);
    cloth.setAttribute("color", new THREE.Float32BufferAttribute(shine, 3));
    const mesh = add(cloth, "#ffffff", i);
    mesh.material.vertexColors = true;
    mesh.position.copy(position);
    mesh.lookAt(0, 0, 0);
  };
  add(new THREE.SphereGeometry(20, 32, 16), "#a9adb3", 1.2);
  const ground = new THREE.CircleGeometry(19, 48).rotateX(-Math.PI / 2);
  add(ground, "#a8a49e", 0.85).position.y = -3;
  softBox(v3(0, 9, 1), 14, 4, 9);
  softBox(v3(-9, 4, 8), 3, 7, 6);
  softBox(v3(10, 5, 6), 2, 8, 5);
  softBox(v3(0, 4, -11), 12, 2.5, 5);
  softBox(v3(3, 6, 12), 9, 3, 3);
  // Long strips just above the ground and on the sides: they draw the edges of
  // the black parts, and tell the flat ones from what is behind them
  softBox(v3(0, -1.5, 13), 20, 0.9, 2.6);
  softBox(v3(-13, 2, 3), 0.5, 9, 6);
  softBox(v3(13, 2, 1), 0.8, 9, 18);
  softBox(v3(-5, 3, -12), 0.8, 10, 14);
  // Dark panels all around give their contrast to the metal parts, which would
  // look like grey plastic in a white room
  for (const [degrees, width, height, y] of [
    [8, 3.4, 9, 1],
    [52, 2.2, 10, 1],
    [104, 4, 8, 0],
    [150, 2.6, 10, 1],
    [196, 3.6, 9, 1],
    [238, 2.2, 10, 1],
    [285, 4, 8, 0],
    [330, 2.6, 10, 1],
  ]) {
    const a = THREE.MathUtils.degToRad(degrees);
    const panel = add(new THREE.PlaneGeometry(width, height), "#1d1f22", 1);
    panel.position.set(15 * Math.sin(a), y, 15 * Math.cos(a));
    panel.lookAt(0, y, 0);
  }
  // Edge between the ground and the walls
  const skirt = new THREE.CylinderGeometry(17, 17, 1.6, 48, 1, true);
  add(skirt, "#33363a", 1).position.y = -2.4;

  const pmrem = new THREE.PMREMGenerator(renderer);
  const texture = pmrem.fromScene(scene, 0.015, 0.1, 100).texture;
  pmrem.dispose();
  scene.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.geometry.dispose();
      o.material.dispose();
    }
  });
  return texture;
}

/** Lights, reflections and floor */
export class Studio {
  private readonly scene: THREE.Scene;
  private readonly floor: Floor;
  private readonly key = new THREE.DirectionalLight("#fff4e6", 3.4);
  /** Size of a pixel of the shadow map, mm */
  readonly shadowPixel: number;

  constructor(scene: THREE.Scene, renderer: THREE.WebGLRenderer) {
    this.scene = scene;
    scene.environmentIntensity = 0.62;

    const { key } = this;
    key.target.position.set(90, 450, 0);
    key.position.copy(key.target.position).add(KEY);
    key.castShadow = true;
    const size = Math.min(SHADOW_MAP, renderer.capabilities.maxTextureSize);
    key.shadow.mapSize.setScalar(size);
    this.shadowPixel = (2 * COVERED) / size;
    const camera = key.shadow.camera;
    camera.layers.set(SHADOWS);
    camera.left = camera.bottom = -COVERED;
    camera.right = camera.top = COVERED;
    camera.near = 500;
    camera.far = 4000;
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 1.2 * this.shadowPixel;
    // As soft whatever the size of the map
    key.shadow.radius = 1.5 / this.shadowPixel;

    const rim = new THREE.DirectionalLight("#dce9ff", 0.9);
    rim.position.set(-900, 1200, -1500);

    this.floor = new Floor(key);
    // Less ambient light on the floor gives deeper shadows
    this.floor.material.envMapIntensity = 0.25;
    this.reflect(renderer);
    scene.add(key, key.target, rim, new Backdrop(), this.floor);
  }

  /** The reflections, drawn by the graphics card: again when it lost them */
  reflect(renderer: THREE.WebGLRenderer): void {
    const texture = createEnvironment(renderer);
    this.scene.environment = texture;
    this.floor.material.envMap = texture;
  }

  /** Lights the bike from a point of the key light, or from all of it */
  light(sample: Sample | null): void {
    const { key, floor } = this;
    key.position.copy(key.target.position).add(KEY);
    floor.light(sample ? KEY_PART : 1, sample?.turn ?? 0);
    if (!sample) return;
    const right = v3(0, 1, 0).cross(KEY).normalize();
    const up = KEY.clone().cross(right).normalize();
    const radius = LIGHT_SPREAD * KEY.length();
    const [x, y] = sample.lamp;
    key.position.addScaledVector(right, x * radius);
    key.position.addScaledVector(up, y * radius);
  }

  /** Whether the next image draws the shadows again, or keeps the last ones */
  castShadows(again: boolean): void {
    this.key.shadow.autoUpdate = again;
  }

  /** Where the wheels touch the floor; box: around the bike */
  stand(stance: Stance, box: THREE.Box3): void {
    this.floor.stand(stance);
    this.floor.cover(box);
  }

  showWheels(shown: boolean): void {
    this.floor.showWheels(shown);
  }

  /** Makes the floor go backwards, distance in mm */
  roll(distance: number): void {
    this.floor.roll(distance);
  }
}
