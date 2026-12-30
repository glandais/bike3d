import * as THREE from "three";
import { decal } from "../decals.ts";
import type { Materials } from "../materials.ts";
import { Part, plate, splined, turned, v3 } from "../shapes.ts";
import { mergeMeshes, rounded } from "../tubes.ts";
import { DISPLAY, type GpsScreen } from "./gps-screen.ts";

/*
 * Garmin Edge 520, traced on photos: 73 x 49 x 21 mm with its buttons and its
 * mount. x: forwards from its middle, y: up from its back, z: to the right.
 */

const HEIGHT = 18.5;
/** Bottom of the white rim around the glass */
const RIM = 15.9;
/** From the edge of the rim to the glass */
const BEZEL = 1.4;
/** Of the round base which turns in the mount, and its height */
const BASE = { radius: 12.8, height: 2.5, x: 1.5 };

/** Half sizes at each height: forwards, backwards and across */
const FRONT = splined(
  [0, 21],
  [2.2, 27.4],
  [6.3, 31.8],
  [13.8, 36.1],
  [18.5, 36.5],
);
const REAR = splined(
  [0, 26.2],
  [2.6, 31.2],
  [6.7, 33.9],
  [15.9, 36],
  [18.5, 36.5],
);
const ACROSS = splined(
  [0, 15],
  [1.5, 18.4],
  [4, 21.2],
  [7.6, 22.8],
  [15.9, 23.7],
  [18.5, 23.9],
);

/** Top of the white back: it goes up to a thin black line at the front */
const seam = (x: number) => 7.6 + 6.2 * THREE.MathUtils.smoothstep(x, 15.5, 27);

/** Around the device seen from above, from -1 to 1: its ends are bowed */
const OUTLINE = (() => {
  const [half, side, bow] = [36.5, 23.9, 2];
  const [cx, cz] = [half - bow - 7, side - 7];
  const points: [x: number, z: number][] = [];
  const add = (x: number, z: number) => {
    const bowed = x + Math.sign(x) * bow * (1 - (z / side) ** 2);
    points.push([bowed / half, z / side]);
  };
  for (const [sx, sz] of [
    [1, 1],
    [-1, 1],
    [-1, -1],
    [1, -1],
  ]) {
    const first = sx * sz > 0;
    for (let i = 0; i <= 8; i++) {
      const a = ((first ? i : 8 - i) * Math.PI) / 16;
      add(sx * (cx + 7 * Math.cos(a)), sz * (cz + 7 * Math.sin(a)));
    }
    // Along the bowed end or the straight side, up to the next corner
    const parts = first ? 28 : 10;
    for (let i = 1; i < parts; i++) {
      const t = 1 - (2 * i) / parts;
      if (first) add(sx * cx * t, sz * side);
      else add(sx * (cx + 7), sz * cz * t);
    }
  }
  return points;
})();

interface Ring {
  /** Height at each place along the device */
  y: (x: number) => number;
  /** How far it is inside of the outline of the device, mm */
  inset?: number;
}

const flat = (y: number, inset = 0): Ring => ({ y: () => y, inset });

/** Skin through rings, upwards on its outside; closed: at one of its ends */
function skin(rings: Ring[], closed?: "bottom" | "top"): THREE.BufferGeometry {
  const positions: number[] = [];
  const index: number[] = [];
  const n = OUTLINE.length;
  for (const { y: height, inset = 0 } of rings) {
    for (const [u, v] of OUTLINE) {
      const y = height(u * 36.5);
      const along = (u > 0 ? FRONT : REAR)(y) - inset;
      positions.push(u * along, y, v * (ACROSS(y) - inset));
    }
  }
  for (let r = 1; r < rings.length; r++) {
    for (let i = 0; i < n; i++) {
      const [a, b] = [(r - 1) * n + i, (r - 1) * n + ((i + 1) % n)];
      index.push(a, a + n, b, b, a + n, b + n);
    }
  }
  if (closed) {
    const from = closed === "top" ? (rings.length - 1) * n : 0;
    positions.push(0, rings[closed === "top" ? rings.length - 1 : 0].y(0), 0);
    for (let i = 0; i < n; i++) {
      const edge = [from + i, from + ((i + 1) % n)];
      if (closed === "top") edge.reverse();
      index.push(rings.length * n, ...edge);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(positions, 3),
  );
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/** Keys of a side, seen from the right: from, to, at the top then the bottom */
type Key = [topRear: number, topFront: number, rear: number, front: number];
const RIGHT_KEYS: Key[] = [
  [5.5, 16.5, 3.5, 18.5],
  [-15, -4, -17, -2],
];
const LEFT_KEYS: Key[] = [
  [6.2, 18.6, 3.6, 15.4],
  [-11, -0.4, -11, -2.2],
  [-22.4, -13, -20.6, -13],
];

function addKeys(part: Part, m: Materials): void {
  for (const [side, keys] of [
    [1, RIGHT_KEYS],
    [-1, LEFT_KEYS],
  ] as const) {
    for (const [topRear, topFront, rear, front] of keys) {
      const shape = rounded([
        [rear, 8.8, 0.9],
        [front, 8.8, 0.9],
        [topFront, 13.9, 0.9],
        [topRear, 13.9, 0.9],
      ]);
      const [z0, z1] = [side * 21.5, side * 24.5];
      part.solid(
        plate(shape, Math.min(z0, z1), Math.max(z0, z1), 0.5, 4),
        m.rubber,
      );
    }
  }
  // Lap and start, ribbed, at the end towards the rider
  for (const side of [1, -1]) {
    const key = new Part();
    const shape = rounded([
      [-4.9, 8.8, 0.8],
      [4.9, 8.8, 0.8],
      [6, 13.7, 0.8],
      [-6, 13.7, 0.8],
    ]);
    key.solid(plate(shape, -3, 0.4, 0.3, 4), m.alloy);
    for (let i = -6; i <= 6; i++) {
      const rib = new THREE.BoxGeometry(0.4, 3.8, 0.5);
      rib.translate(i * 0.74, 11.25, 0.45);
      key.solid(rib, m.alloy);
    }
    key.position.set(-31.9, 0, side * 12.6);
    // Along the bowed end, which leans
    key.rotation.set(0.24, -Math.PI / 2 + side * 0.09, 0, "YXZ");
    key.updateMatrix();
    for (const mesh of [...key.children]) {
      mesh.applyMatrix4(key.matrix);
      part.add(mesh);
    }
  }
  // Window of the light sensor between them
  const sensor = rounded([
    [-4.6, 7.2, 0.4],
    [4.6, 7.2, 0.4],
    [2.8, 9.6, 0.4],
    [-2.8, 9.6, 0.4],
  ]);
  const geometry = plate(sensor, 32, 35, 0.2, 4);
  part.solid(geometry.rotateY(-Math.PI / 2), m.whiteTape);
}

function addBack(part: Part, m: Materials): void {
  const ring = turned([
    [0, -0.4],
    [17.4, -0.4],
    [17.8, 0],
    [17.8, 1],
  ]);
  const base = turned([
    [0, -BASE.height],
    [BASE.radius - 0.4, -BASE.height],
    [BASE.radius, -BASE.height + 0.4],
    [BASE.radius, 0],
  ]);
  for (const geometry of [ring, base]) {
    geometry.rotateX(-Math.PI / 2).translate(BASE.x, 0, 0);
    part.solid(geometry, m.computer);
  }
  // Cap of the USB port
  const cap = rounded([
    [-28, -13, 2.4],
    [-20.5, -13, 2.4],
    [-20.5, 13, 2.4],
    [-28, 13, 2.4],
  ]);
  part.solid(
    plate(cap, -0.5, 1.5, 0.3, 6)
      .rotateX(Math.PI / 2)
      .translate(0, 1, 0),
    m.rubber,
  );
}

/** Its base is at the origin, on the mount */
export function createEdge(m: Materials, gps: GpsScreen): THREE.Group {
  const part = new Part();
  const back = [0, 0.05, 0.14, 0.28, 0.46, 0.68, 0.9, 1].map(
    (t): Ring => ({ y: (x) => t * seam(x) }),
  );
  part.solid(
    skin(
      [
        flat(0, 1.6),
        ...back,
        { y: (x) => seam(x) + 0.12, inset: 0.25 },
        { y: (x) => seam(x) + 0.12, inset: 1 },
      ],
      "bottom",
    ),
    m.computer,
  );
  part.solid(
    skin(
      [0, 0.25, 0.5, 0.75, 1].map((t) => ({
        y: (x) => THREE.MathUtils.lerp(seam(x) - 0.1, RIM + 0.1, t),
        inset: 0.4,
      })),
    ),
    m.molded,
  );
  part.solid(
    skin([
      flat(RIM, 1),
      flat(RIM, 0.25),
      flat(RIM + 0.25),
      flat(HEIGHT - 0.7),
      flat(HEIGHT - 0.25, 0.2),
      flat(HEIGHT, 0.7),
      flat(HEIGHT, BEZEL - 0.1),
      flat(HEIGHT - 0.3, BEZEL),
    ]),
    m.computer,
  );
  part.solid(
    skin([flat(HEIGHT - 0.3, BEZEL), flat(HEIGHT - 0.05, BEZEL + 0.15)], "top"),
    m.glass,
  );
  const [x, z] = [DISPLAY.length / 2, DISPLAY.width / 2];
  const display = plate(
    rounded([
      [DISPLAY.x - x, -z, 0.8],
      [DISPLAY.x + x, -z, 0.8],
      [DISPLAY.x + x, z, 0.8],
      [DISPLAY.x - x, z, 0.8],
    ]),
    0,
    0.3,
    0,
    4,
  );
  part.solid(
    display.rotateX(-Math.PI / 2).translate(0, HEIGHT - 0.2, 0),
    m.screen,
  );
  addKeys(part, m);
  addBack(part, m);
  // Where the brand is, on the slope at the front
  part.add(
    decal(
      "BIKE3D",
      (along, above) => {
        const y = 7.4 + above * 0.75;
        const v = along / ACROSS(y);
        const bowed = (34.5 + 2 * (1 - v ** 2)) / 36.5;
        return v3(FRONT(y) * bowed + 0.15, y - 0.1, -along);
      },
      { height: 5.6, color: "#1b1c1e", font: "800 $px sans-serif" },
    ),
  );
  const edge = new THREE.Group().add(mergeMeshes(part));
  edge.name = "computer";
  edge.add(gps.createMesh(0, HEIGHT + 0.16));
  for (const child of edge.children)
    child.position.add(v3(-BASE.x, BASE.height, 0));
  return edge;
}
