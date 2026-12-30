import * as THREE from "three";
import { decimal, t } from "../../i18n/i18n.ts";
import type { RideValues } from "../../sim/road/ride.ts";

/** Printed glass of the computer, mm, across and along the bike */
const GLASS = { width: 44, length: 70 };
/** What lights up on it; x: its middle, forwards from the one of the glass */
export const DISPLAY = { width: 35, length: 47, x: 1.2 };
/** Pixels per mm */
const SCALE = 16;
const FONT = "sans-serif";

/** Length of the display, in the units of the layout of the values */
const LENGTH = 64;
const UNIT = DISPLAY.length / LENGTH;
const WIDTH = DISPLAY.width / UNIT;

/** The glass of the GPS computer and its values, read from the saddle */
export class GpsScreen {
  readonly material: THREE.MeshStandardMaterial;
  private readonly canvas = document.createElement("canvas");
  private readonly texture: THREE.CanvasTexture;
  private shown = "";

  constructor() {
    this.canvas.width = GLASS.width * SCALE;
    this.canvas.height = GLASS.length * SCALE;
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

  /** Flat on the glass, whose middle is given */
  createMesh(x: number, y: number): THREE.Mesh {
    const geometry = new THREE.PlaneGeometry(GLASS.width, GLASS.length);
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
    ctx.save();
    ctx.scale(SCALE, SCALE);
    ctx.translate(GLASS.width / 2, GLASS.length / 2);
    drawMarks(ctx);
    // From the top left corner of the display
    ctx.translate(-DISPLAY.width / 2, -DISPLAY.x - DISPLAY.length / 2);
    ctx.scale(UNIT, UNIT);
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    /** x: from the left, y: bottom of the letters, from the top */
    const write = (text: string, x: number, y: number, size: number) => {
      ctx.font = `600 ${size}px ${FONT}`;
      ctx.fillText(text, x, y);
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
    for (const y of [25.5, 45.5]) ctx.fillRect(1, y, WIDTH - 2, 0.35);
    ctx.restore();
  }
}

/** Brand, and what each button does, beside it; mm from the middle */
function drawMarks(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = ctx.strokeStyle = "#c9cdcf";
  ctx.lineWidth = 0.35;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `800 3.1px ${FONT}`;
  ctx.fillText("BIKE3D", 0, -29.6);
  const path = (points: [number, number][], filled = false) => {
    ctx.beginPath();
    for (const [x, y] of points) ctx.lineTo(x, y);
    if (filled) ctx.fill();
    else ctx.stroke();
  };
  const triangle = (x: number, y: number, dx: number, dy: number) =>
    path(
      [
        [x + dx, y + dy],
        [x - dx - dy, y - dy + dx],
        [x - dx + dy, y - dy - dx],
      ],
      true,
    );
  // Light
  ctx.beginPath();
  ctx.arc(-19.8, -12, 0.55, 0, 2 * Math.PI);
  ctx.fill();
  for (let i = 0; i < 8; i++) {
    const [c, s] = [Math.cos((i * Math.PI) / 4), Math.sin((i * Math.PI) / 4)];
    path([
      [-19.8 + 0.85 * c, -12 + 0.85 * s],
      [-19.8 + 1.25 * c, -12 + 1.25 * s],
    ]);
  }
  // Up and down
  triangle(-19.8, 5.6, 0, -0.6);
  triangle(-19.8, 17.6, 0, 0.6);
  // Enter: an arrow into a box
  path([
    [19.2, -12.5],
    [19.2, -13.2],
    [21, -13.2],
    [21, -10.8],
    [19.2, -10.8],
    [19.2, -11.5],
  ]);
  path([
    [18.5, -12],
    [19.6, -12],
  ]);
  triangle(19.9, -12, 0.45, 0);
  // Back: a turning arrow
  path([
    [19.2, 8.4],
    [20.4, 8.4],
    [20.9, 9],
    [20.9, 9.7],
    [20.4, 10.3],
    [19.2, 10.3],
  ]);
  triangle(19.1, 8.4, -0.5, 0);
  // Lap: a loop
  path([
    [-13.2, 32.8],
    [-13.8, 32.2],
    [-13.8, 31.6],
    [-13.2, 31],
    [-11.4, 31],
    [-10.8, 31.6],
    [-10.8, 32.2],
    [-11.4, 32.8],
    [-12, 32.8],
  ]);
  triangle(-12.2, 32.8, -0.5, 0);
  // Start and stop
  ctx.fillRect(11.4, 31, 0.5, 1.9);
  triangle(13, 31.95, 0.8, 0);
}
