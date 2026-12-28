import * as THREE from "three";

const PIXELS = 128;

/** Something else than a text to print, on a canvas of a height of PIXELS */
export interface Drawing {
  /** Different for each one */
  name: string;
  /** width / height */
  aspect: number;
  draw: (ctx: CanvasRenderingContext2D, width: number, height: number) => void;
}

interface Label {
  material: THREE.Material;
  /** width / height */
  aspect: number;
}

function createLabel(text: string, color: string, font: string): Label {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d")!;
  const style = font.replace("$", String(PIXELS * 0.76));
  ctx.font = style;
  canvas.width = Math.ceil(ctx.measureText(text).width) + 16;
  canvas.height = PIXELS;
  ctx.font = style;
  ctx.textBaseline = "middle";
  ctx.fillStyle = color;
  ctx.fillText(text, 8, PIXELS * 0.54);
  return toLabel(canvas);
}

function drawLabel({ aspect, draw }: Drawing): Label {
  const canvas = document.createElement("canvas");
  canvas.width = Math.min(2048, Math.round(2 * PIXELS * aspect));
  canvas.height = 2 * PIXELS;
  draw(canvas.getContext("2d")!, canvas.width, canvas.height);
  return { ...toLabel(canvas), aspect };
}

function toLabel(canvas: HTMLCanvasElement): Label {
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return {
    aspect: canvas.width / canvas.height,
    material: new THREE.MeshStandardMaterial({
      map,
      transparent: true,
      roughness: 0.4,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      depthWrite: false,
      side: THREE.DoubleSide,
      // Thin: three would draw it twice, and search its program again each time
      forceSinglePass: true,
    }),
  };
}

/** Drawings printed so far */
let printed = 0;

const labels = new Map<string, Label>();

function getLabel(key: string, create: () => Label): Label {
  let label = labels.get(key);
  if (!label) {
    label = create();
    labels.set(key, label);
  }
  return label;
}

interface DecalOptions {
  /** Letter height, in mm */
  height: number;
  color?: string;
  font?: string;
}

/**
 * Prints a text on a surface. The surface gets the distance along the text
 * and above its middle line, both in mm.
 */
export function decal(
  text: string,
  surface: (along: number, above: number) => THREE.Vector3,
  { height, color = "#fff", font = "bold $px sans-serif" }: DecalOptions,
): THREE.Mesh {
  const label = getLabel([text, color, font].join("|"), () =>
    createLabel(text, color, font),
  );
  return print(label, surface, height, height * label.aspect);
}

interface MeshSize {
  columns?: number;
  rows?: number;
}

/**
 * Prints a drawing on a surface, stretched when a width is given; mesh:
 * finer one, for a drawing which goes around a tube
 */
export function artwork(
  drawing: Drawing,
  surface: (along: number, above: number) => THREE.Vector3,
  height: number,
  width = height * drawing.aspect,
  mesh: MeshSize = {},
): THREE.Mesh {
  const label = getLabel(`drawing ${drawing.name}`, () => drawLabel(drawing));
  return print(label, surface, height, width, mesh);
}

function print(
  { material }: Label,
  surface: (along: number, above: number) => THREE.Vector3,
  height: number,
  width: number,
  {
    columns = Math.ceil((width / height) * 6),
    // Tall ones follow the round edges of the tubes
    rows = Math.max(8, Math.ceil(height / 2)),
  }: MeshSize = {},
): THREE.Mesh {
  const geometry = new THREE.PlaneGeometry(width, height, columns, rows);
  const position = geometry.getAttribute("position");
  for (let i = 0; i < position.count; i++) {
    const p = surface(position.getX(i), position.getY(i));
    position.setXYZ(i, p.x, p.y, p.z);
  }
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;
  // The last one printed is above the others, wherever it is seen from
  mesh.renderOrder = ++printed;
  return mesh;
}

/**
 * Prints a text around the z axis, readable from the given side (1: drive side)
 */
export function arcDecal(
  text: string,
  angle: number,
  radius: number,
  side: 1 | -1,
  depth: (radius: number) => number,
  options: DecalOptions,
): THREE.Mesh {
  return decal(
    text,
    (along, above) => {
      const r = radius + above;
      const a = angle - (side * along) / radius;
      return new THREE.Vector3(
        r * Math.cos(a),
        r * Math.sin(a),
        side * (depth(r) + 0.15),
      );
    },
    options,
  );
}
