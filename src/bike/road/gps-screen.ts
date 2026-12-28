import * as THREE from "three";
import { decimal, t } from "../../i18n/i18n.ts";
import type { RideValues } from "../../sim/road/ride.ts";

/** mm, across and along the bike */
const WIDTH = 40;
const LENGTH = 64;
/** Pixels per mm */
const SCALE = 12;
const FONT = "sans-serif";

/** The values on the GPS computer, read from the saddle */
export class GpsScreen {
  readonly material: THREE.MeshStandardMaterial;
  private readonly canvas = document.createElement("canvas");
  private readonly texture: THREE.CanvasTexture;
  private shown = "";

  constructor() {
    this.canvas.width = WIDTH * SCALE;
    this.canvas.height = LENGTH * SCALE;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 8;
    this.material = new THREE.MeshStandardMaterial({
      map: this.texture,
      transparent: true,
      roughness: 0.4,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      depthWrite: false,
    });
    this.show({ speed: 0, cadence: 0, power: 0, distance: 0 });
  }

  /** Flat on the screen, whose middle is given */
  createMesh(x: number, y: number): THREE.Mesh {
    const geometry = new THREE.PlaneGeometry(WIDTH, LENGTH);
    // The top of the text is forward
    geometry.rotateX(-Math.PI / 2).rotateY(-Math.PI / 2);
    geometry.translate(x, y, 0);
    const mesh = new THREE.Mesh(geometry, this.material);
    mesh.receiveShadow = true;
    return mesh;
  }

  /** Returns whether something has changed */
  show({ speed, cadence, power, distance }: RideValues): boolean {
    const texts = [
      decimal(speed, 1),
      power.toFixed(0),
      cadence.toFixed(0),
      decimal(distance, distance < 100 ? 2 : 1),
    ];
    const shown = [...texts, t.units.rpm].join("|");
    if (shown === this.shown) return false;
    this.shown = shown;
    this.draw(texts);
    this.texture.needsUpdate = true;
    return true;
  }

  private draw([speed, power, cadence, distance]: string[]): void {
    const ctx = this.canvas.getContext("2d")!;
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    /** x: from the left, y: bottom of the letters, from the top, mm */
    const write = (text: string, x: number, y: number, size: number) => {
      ctx.font = `600 ${size * SCALE}px ${FONT}`;
      ctx.fillText(text, x * SCALE, y * SCALE);
    };
    const [left, middle, right] = [WIDTH * 0.26, WIDTH / 2, WIDTH * 0.74];
    ctx.fillStyle = "#dfe5e6";
    write(speed, middle, 16, 14);
    write(power, left, 37, 8.5);
    write(cadence, right, 37, 8.5);
    write(distance, middle, 56, 8.5);
    write("km/h", middle, 21.8, 4.6);
    write("W", left, 42.3, 4.6);
    write(t.units.rpm, right, 42.3, 4.6);
    write("km", middle, 61.3, 4.6);
    ctx.fillStyle = "#9aa3a6";
    for (const y of [25.5, 45.5])
      ctx.fillRect(SCALE, y * SCALE, (WIDTH - 2) * SCALE, 0.35 * SCALE);
  }
}
