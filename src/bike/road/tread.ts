import * as THREE from "three";

/*
 * Tread of a road tire: slick in the middle, with fins on the shoulders made
 * of rough blocks between curved grooves. One repeat holds a fin of each side,
 * shifted by half a pitch.
 */

/** Fins on each side of a 700C tire */
const FINS = 30;
/** One repeat, in mm: along the tire, and across a tire of 28 mm */
const PITCH = 70.4;
const ACROSS = 34;
/** The fins nearly reach the middle: they are drawn as seen from the side */
const STRETCH = 1.29;
/** The blunt end leans away from the tip, by that much for each mm above the edge */
const LEAN = 0.2;
/** Pixels of a repeat */
const [WIDTH, HEIGHT] = [1024, 512];
/** taper: length of the thin end of a groove, on the blunt side of the fin */
const GROOVE = { half: 0.52, depth: 0.55, taper: 3.5 };

type Line = [along: number, above: number][];

/*
 * Grooves of a fin, in mm: from its blunt end to its tip, which touches the
 * ground first, and from the edge of the tread to its middle
 */
const OUTLINE: Line = [
  [5.6, 11.2],
  [14.6, 10.8],
  [24, 8],
  [33, 4.4],
  [39.8, 0.5],
];
const GROOVES: Line[] = [
  // Across the fin, more and more slanted
  [
    [-1.6, 10.8],
    [4, 8],
    [6.9, 4.5],
    [9.3, 0.5],
  ],
  [
    [-0.2, 10.9],
    [8.5, 7.8],
    [13.4, 4.3],
    [17.4, 0.5],
  ],
  [
    [2.4, 11],
    [16.5, 8.2],
    [24.7, 4.5],
    [31.2, 0.5],
  ],
  OUTLINE,
  // Along the tire
  [
    [0, 0.5],
    [39.8, 0.5],
  ],
  [
    [-0.7, 4.2],
    [6.9, 4.5],
    [13.4, 4.3],
    [24.7, 4.5],
    [33, 4.4],
  ],
  [
    [-1.3, 7.7],
    [4, 8],
    [8.5, 7.8],
    [16.5, 8.2],
    [24, 8],
  ],
];

const curve = (line: Line) =>
  new THREE.SplineCurve(line.map(([x, y]) => new THREE.Vector2(x, y)));

/** Smooth noise between 0 and 1, which repeats after some columns */
function grain(columns: number, rows: number) {
  // Always the same tire
  let seed = 7;
  const values = Float32Array.from({ length: columns * (rows + 1) }, () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  });
  return (u: number, v: number): number => {
    const [x, y] = [u * columns, Math.min(v * rows, rows - 1e-3)];
    const [i, j] = [Math.floor(x), Math.floor(y)];
    const kx = THREE.MathUtils.smoothstep(x - i, 0, 1);
    const ky = THREE.MathUtils.smoothstep(y - j, 0, 1);
    const at = (di: number, dj: number) =>
      values[((i + di) % columns) + (j + dj) * columns];
    return THREE.MathUtils.lerp(
      THREE.MathUtils.lerp(at(0, 0), at(1, 0), kx),
      THREE.MathUtils.lerp(at(0, 1), at(1, 1), kx),
      ky,
    );
  };
}

interface Relief {
  /** In mm */
  height: Float32Array;
  /** 0 to 1 */
  groove: Float32Array;
  /** 1 on the rough blocks, else 0 */
  block: Float32Array;
}

function createRelief(): Relief {
  const size = WIDTH * HEIGHT;
  const height = new Float32Array(size);
  const block = new Float32Array(size);
  const distance = new Float32Array(size).fill(Infinity);
  const [sx, sy] = [WIDTH / PITCH, HEIGHT / ACROSS];

  for (const side of [0, 1]) {
    // From the middle of the fin, so that no fin is cut by the repeat
    const start = (side ? 0.75 : 0.25) * PITCH + 20;
    // Rolling forward, the first columns touch the ground first
    const column = (along: number) => (start - along) * sx;
    const row = (above: number) =>
      side ? HEIGHT - above * STRETCH * sy : above * STRETCH * sy;
    const wrap = (x: number) => (x + WIDTH) % WIDTH;

    for (const line of GROOVES) {
      const path = curve(line);
      const length = path.getLength();
      const count = Math.ceil(length * sx * 2);
      path.getSpacedPoints(count).forEach((p, step) => {
        const thin = Math.max(0, 1 - (step / count) * (length / GROOVE.taper));
        const [cx, cy] = [column(p.x), row(p.y)];
        const reach = Math.ceil(GROOVE.half * Math.max(sx, sy)) + 1;
        for (let y = Math.floor(cy) - reach; y <= cy + reach; y++) {
          if (y < 0 || y >= HEIGHT) continue;
          for (let x = Math.floor(cx) - reach; x <= cx + reach; x++) {
            const i = y * WIDTH + wrap(x);
            const d = Math.hypot((x - cx) / sx, (y - cy) / sy);
            distance[i] = Math.min(distance[i], d + thin * GROOVE.half * 0.75);
          }
        }
      });
    }

    // End of the blocks at each height
    const outline = curve(OUTLINE).getSpacedPoints(200).reverse();
    for (let above = 0.5; above < 11; above += 0.5 / sy) {
      const end = outline.find(({ y }) => y >= above)?.x ?? 0;
      const y = Math.min(HEIGHT - 1, Math.floor(row(above)));
      for (let x = Math.ceil(column(end)); x < column(-LEAN * above); x++) {
        block[y * WIDTH + wrap(x)] = 1;
      }
    }
  }

  const fine = grain(240, 116);
  const coarse = grain(150, 72);
  const groove = distance.map((d) =>
    THREE.MathUtils.smoothstep(GROOVE.half - d, 0, GROOVE.half * 0.8),
  );
  for (let y = 0; y < HEIGHT; y++) {
    // Thin line left by the mold in the middle
    const middle = Math.abs(y + 0.5 - HEIGHT / 2) / sy;
    const line = 0.6 * (1 - THREE.MathUtils.smoothstep(middle, 0.05, 0.25));
    for (let x = 0; x < WIDTH; x++) {
      const i = y * WIDTH + x;
      const [u, v] = [x / WIDTH, y / HEIGHT];
      groove[i] = Math.max(groove[i], line);
      const rough = fine(u, v) * (block[i] ? 0.13 : 0.035);
      const skin = block[i] ? -0.04 : coarse(u, v) * 0.03;
      height[i] = (rough + skin) * (1 - groove[i]) - GROOVE.depth * groove[i];
    }
  }
  return { height, groove, block };
}

function paint(
  color: (x: number, y: number) => [r: number, g: number, b: number],
): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext("2d")!;
  const image = ctx.createImageData(WIDTH, HEIGHT);
  for (let y = 0; y < HEIGHT; y++) {
    for (let x = 0; x < WIDTH; x++) {
      const [r, g, b] = color(x, y);
      const i = (y * WIDTH + x) * 4;
      image.data[i] = r;
      image.data[i + 1] = g;
      image.data[i + 2] = b;
      image.data[i + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.repeat.x = FINS;
  texture.anisotropy = 16;
  return texture;
}

/** For a band whose u goes around the wheel, and v across the tread */
export function createTreadMaterial(): THREE.Material {
  const { height, groove, block } = createRelief();
  const at = (x: number, y: number) =>
    height[
      THREE.MathUtils.clamp(y, 0, HEIGHT - 1) * WIDTH + ((x + WIDTH) % WIDTH)
    ];
  const normalMap = paint((x, y) => {
    const dx = ((at(x + 1, y) - at(x - 1, y)) * WIDTH) / PITCH / 2;
    // The rows go down, and v goes up
    const dy = ((at(x, y - 1) - at(x, y + 1)) * HEIGHT) / ACROSS / 2;
    const n = 127.5 / Math.hypot(dx, dy, 1);
    return [127.5 - dx * n, 127.5 - dy * n, 127.5 + n];
  });
  const map = paint((x, y) => {
    const i = y * WIDTH + x;
    const shade = 255 * (block[i] ? 0.91 : 1) * (1 - 0.55 * groove[i]);
    return [shade, shade, shade];
  });
  map.colorSpace = THREE.SRGBColorSpace;
  const roughnessMap = paint((x, y) => {
    const i = y * WIDTH + x;
    return [0, 255 * (block[i] && groove[i] < 0.5 ? 0.95 : 0.68), 0];
  });
  return new THREE.MeshStandardMaterial({
    color: "#232326",
    roughness: 1,
    map,
    normalMap,
    roughnessMap,
  });
}
