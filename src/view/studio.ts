import * as THREE from "three";
import { v3 } from "../bike/shapes.ts";

const BACKGROUND = "#c9cdd1";
/** Size of a floor tile, in mm */
const TILE = 1000;
const FLOOR_RADIUS = 5000;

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
    const mesh = add(new THREE.PlaneGeometry(w, h), "#ffffff", i);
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

function canvasTexture(
  size: number,
  paint: (ctx: CanvasRenderingContext2D) => void,
): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  paint(canvas.getContext("2d")!);
  return new THREE.CanvasTexture(canvas);
}

function createFloor(): THREE.Mesh<
  THREE.CircleGeometry,
  THREE.MeshStandardMaterial
> {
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
  map.repeat.setScalar((2 * FLOOR_RADIUS) / TILE);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 16;
  // The floor melts into the background
  const alphaMap = canvasTexture(256, (ctx) => {
    const gradient = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
    gradient.addColorStop(0, "#fff");
    gradient.addColorStop(0.2, "#fff");
    gradient.addColorStop(0.75, "#000");
    gradient.addColorStop(1, "#000");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 256, 256);
  });
  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(FLOOR_RADIUS, 64),
    new THREE.MeshStandardMaterial({
      map,
      alphaMap,
      transparent: true,
      roughness: 0.75,
    }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  return floor;
}

/** Lights, reflections and floor */
export class Studio {
  private floor = createFloor();

  constructor(scene: THREE.Scene, renderer: THREE.WebGLRenderer) {
    scene.background = new THREE.Color(BACKGROUND);
    scene.environment = createEnvironment(renderer);
    scene.environmentIntensity = 0.62;

    // Less ambient light on the floor gives deeper shadows
    this.floor.material.envMap = scene.environment;
    this.floor.material.envMapIntensity = 0.25;

    const key = new THREE.DirectionalLight("#fff4e6", 3.4);
    key.target.position.set(90, 450, 0);
    key.position.copy(key.target.position).add(v3(500, 1700, 1100));
    key.castShadow = true;
    key.shadow.mapSize.setScalar(
      Math.min(4096, renderer.capabilities.maxTextureSize),
    );
    const camera = key.shadow.camera;
    camera.left = camera.bottom = -1000;
    camera.right = camera.top = 1000;
    camera.near = 500;
    camera.far = 4000;
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.6;
    key.shadow.radius = 3;

    const rim = new THREE.DirectionalLight("#dce9ff", 0.9);
    rim.position.set(-900, 1200, -1500);
    scene.add(key, key.target, rim, this.floor);
  }

  /** Makes the floor go backwards, distance in mm */
  roll(distance: number): void {
    const offset = this.floor.material.map!.offset;
    offset.x = (offset.x + distance / TILE) % 1;
  }
}
