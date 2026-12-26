import * as THREE from "three";

const PIXELS = 128;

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
    }),
  };
}

const labels = new Map<string, Label>();

function getLabel(text: string, color: string, font: string): Label {
  const key = [text, color, font].join("|");
  let label = labels.get(key);
  if (!label) {
    label = createLabel(text, color, font);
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
  const { material, aspect } = getLabel(text, color, font);
  const width = height * aspect;
  const geometry = new THREE.PlaneGeometry(
    width,
    height,
    Math.ceil(aspect * 6),
    8,
  );
  const position = geometry.getAttribute("position");
  for (let i = 0; i < position.count; i++) {
    const p = surface(position.getX(i), position.getY(i));
    position.setXYZ(i, p.x, p.y, p.z);
  }
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;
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
