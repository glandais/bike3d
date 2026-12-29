import * as THREE from "three";
import { decal } from "../decals.ts";
import type { Materials } from "../materials.ts";
import { barrel, box, carve, melt, sculpt } from "../sculpt.ts";
import { addSocketHead, v3 } from "../shapes.ts";
import { addMesh, aligned, curve, lathe, line, sweep } from "../tubes.ts";

/** Between the rails, and from them to the origin of the saddle */
const RAIL_Z = 22;
const RAIL_Y = -40;
/** Height of the rails above the centre of the clamp */
const CLAMP_Y = 4;

/**
 * Half of the leather seen from above, from the nose to the rear: x, z, x of
 * the crest which this point goes up to, depth of the side.
 */
const LEATHER: [number, number, number, number][] = [
  [150, 0, 126, 25],
  [148, 9, 125, 27],
  [141, 16, 123, 31],
  [126, 20, 114, 36],
  [96, 22, 90, 44],
  [60, 25, 58, 54],
  [26, 32, 24, 62],
  [-8, 46, -14, 60],
  [-42, 62, -44, 48],
  [-76, 73, -62, 37],
  [-102, 75, -70, 33],
  [-119, 67, -73, 31],
  [-127, 46, -75, 29],
  [-130, 22, -76, 28],
  [-131, 0, -76, 28],
];

/** The leather is hung between the nose and the rear: its middle is lower */
const crest = (x: number) =>
  22 + (x < 20 ? 17 * ((20 - x) / 145) ** 2 : 6 * ((x - 20) / 130) ** 2);

const outline = new THREE.CatmullRomCurve3(
  LEATHER.map(([x, z, from]) => v3(x, z, from)),
);
const depths = new THREE.CatmullRomCurve3(
  LEATHER.map(([, , , depth]) => v3(depth)),
);

/** u: from the nose, 0, to the rear, 1; v: from the crest, 0, to the edge, 1 */
function leatherAt(u: number, v: number, side: number): THREE.Vector3 {
  const [end, depth] = [outline.getPoint(u), depths.getPoint(u).x];
  const a = (v * Math.PI) / 2;
  const out = Math.sin(a) ** 0.8;
  return v3(
    THREE.MathUtils.lerp(end.z, end.x, out),
    crest(end.z) - depth * (1 - Math.cos(a) ** 0.72),
    side * end.y * out,
  );
}

const UP = v3(0, 1, 0);

function leatherNormal(u: number, v: number, side: number): THREE.Vector3 {
  if (v < 0.02) return UP.clone();
  const e = 0.004;
  const [u0, u1] = [Math.max(0, u - e), Math.min(1, u + e)];
  const du = leatherAt(u1, v, side).sub(leatherAt(u0, v, side));
  const dv = leatherAt(u, Math.min(1, v + e), side).sub(
    leatherAt(u, v - e, side),
  );
  const normal = du.cross(dv).multiplyScalar(side);
  // At both ends the outline is square to the axis of the saddle
  if (normal.lengthSq() < 1e-12) return UP.clone();
  return normal.normalize();
}

/** Two layers of leather, joined along the edge */
function leatherShell(thickness: number): THREE.BufferGeometry {
  const half = 46;
  const rows = 12;
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  for (const layer of [0, 1]) {
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i < 2 * half; i++) {
        const side = i <= half ? 1 : -1;
        const u = (side > 0 ? i : 2 * half - i) / half;
        const n = leatherNormal(u, j / rows, side);
        const p = leatherAt(u, j / rows, side);
        p.addScaledVector(n, -thickness * layer);
        positions.push(p.x, p.y, p.z);
        n.multiplyScalar(layer ? -1 : 1);
        normals.push(n.x, n.y, n.z);
      }
    }
  }
  const quad = (a: number, b: number, c: number, d: number) =>
    indices.push(a, b, c, a, c, d);
  const layerSize = (rows + 1) * 2 * half;
  for (let i = 0; i < 2 * half; i++) {
    const next = (i + 1) % (2 * half);
    for (let j = 0; j < rows; j++) {
      const [a, b] = [j * 2 * half + i, j * 2 * half + next];
      const [c, d] = [b + 2 * half, a + 2 * half];
      quad(a, b, c, d);
      quad(layerSize + a, layerSize + d, layerSize + c, layerSize + b);
    }
    const [a, b] = [rows * 2 * half + i, rows * 2 * half + next];
    quad(a, b, layerSize + b, layerSize + a);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(positions, 3),
  );
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geometry.setIndex(indices);
  return geometry;
}

function addSaddle(saddle: THREE.Object3D, materials: Materials): void {
  const { leather, chrome, copper, black } = materials;
  addMesh(saddle, leatherShell(4.5), leather);
  const onLeather = (
    geometry: THREE.BufferGeometry,
    u: number,
    v: number,
    side: number,
    material: THREE.Material,
  ) =>
    addMesh(
      saddle,
      aligned(geometry, leatherAt(u, v, side), leatherNormal(u, v, side)),
      material,
    );
  // Copper rivets hammered by hand, on the rear and on the nose
  const rivets = [
    [0.72, 0.74],
    [0.8, 0.66],
    [0.92, 0.62],
    [0.13, 0.72],
  ];
  const rivet = () =>
    lathe(
      [
        [5.6, -0.5],
        [5.4, 0.5],
        [3.6, 1.3],
        [0, 1.6],
      ],
      14,
    );
  for (const side of [1, -1]) {
    for (const [u, v] of rivets) onLeather(rivet(), u, v, side, copper);
  }
  onLeather(rivet(), 0, 0.45, 1, copper);
  /** Point of the outline at a distance x along the saddle */
  const facing = (x: number) => {
    let [from, to] = [0, 1];
    for (let i = 0; i < 20; i++) {
      const u = (from + to) / 2;
      if (leatherAt(u, 0.8, 1).x > x) from = u;
      else to = u;
    }
    return from;
  };
  // On both sides: name stamped in the leather, and holes of its lace
  for (const side of [1, -1]) {
    saddle.add(
      decal(
        "BIKE3D",
        (x, y) => {
          const u = facing(8 + side * x);
          const v = 0.76 - y / 75;
          return leatherAt(u, v, side).addScaledVector(
            leatherNormal(u, v, side),
            0.2,
          );
        },
        { height: 11, color: "#3d1d0d", font: "bold $px serif" },
      ),
    );
    for (let i = 0; i < 13; i++) {
      const hole = new THREE.CircleGeometry(1.1, 12).rotateX(-Math.PI / 2);
      const u = facing(44 - 6 * i);
      const p = leatherAt(u, 0.95, side);
      const n = leatherNormal(u, 0.95, side);
      addMesh(
        saddle,
        aligned(hole, p.addScaledVector(n, 0.15), n),
        materials.pit,
      );
    }
  }
  // Holes for the air
  for (const x of [72, 48, 22]) {
    const eyelet = lathe(
      [
        [0, 0.15],
        [2.6, 0.15],
        [3.4, 0.5],
        [4.2, 0.1],
      ],
      20,
    );
    addMesh(saddle, aligned(eyelet, v3(x, crest(x) - 0.35), UP), black);
  }

  for (const side of [1, -1]) {
    const rail = curve(
      [
        v3(-116, 3, side * 46),
        v3(-112, -16, side * 40),
        v3(-86, -34, side * 27),
        v3(-52, RAIL_Y, side * RAIL_Z),
        v3(28, RAIL_Y, side * RAIL_Z),
        v3(80, -30, side * 14),
        v3(118, -10, side * 9),
        v3(132, -2, side * 8),
      ],
      30,
    );
    addMesh(saddle, sweep(rail, 3.5, { sides: 12 }), black);
  }
  // Steel plates holding the leather, at the rear and in the nose
  const cantle = curve([v3(-86, 3, 62), v3(-116, 3, 50), v3(-122, 4, 0)], 12);
  const mirrored = cantle.slice(0, -1).map((p) => v3(p.x, p.y, -p.z));
  addMesh(
    saddle,
    sweep([...cantle, ...mirrored.reverse()], () => [6, 1.4], {
      ref: UP,
      roundness: 0.5,
    }),
    chrome,
  );
  addMesh(
    saddle,
    sweep(line(v3(112, -6), v3(140, 0)), () => [11, 3], { roundness: 0.6 }),
    chrome,
  );
  // Its nut pulls the nose to tighten the leather
  addMesh(saddle, sweep(line(v3(84, -13), v3(130, -4)), 3), chrome);
  const nut = lathe(
    [
      [0, 0],
      [7, 0],
      [7, 7],
      [0, 7],
    ],
    6,
  );
  addMesh(saddle, aligned(nut, v3(98, -10.5), v3(0.98, 0.19)), chrome);
}

/** The saddle, on the clamp of the seat post */
export function createLeatherSaddle(
  /** Centre of the clamp */
  head: THREE.Vector3,
  materials: Materials,
): THREE.Group {
  const saddle = new THREE.Group();
  saddle.position.set(head.x + 4, head.y + CLAMP_Y - RAIL_Y, 0);
  addSaddle(saddle, materials);
  return saddle;
}

/** Seat post and its clamp */
export function addSeatpost(
  frame: THREE.Object3D,
  /** Top of the seat tube */
  base: THREE.Vector3,
  /** Centre of the clamp */
  head: THREE.Vector3,
  materials: Materials,
): void {
  const { silver, chrome } = materials;
  const axis = head.clone().sub(base).normalize();
  const along = (p: THREE.Vector3, s: number) =>
    p.clone().addScaledVector(axis, s);
  // The top gets narrower below the clamp
  addMesh(
    frame,
    sweep(
      [
        ...line(along(base, -20), along(head, -34), 2),
        ...line(along(head, -30), along(head, -6), 8),
      ],
      (t) => {
        const r = 13.6 - 2.2 * THREE.MathUtils.smoothstep(t, 0.25, 1);
        return [r, r];
      },
      { sides: 32 },
    ),
    silver,
  );

  // Forged cradle under the rails, cap above them, and a bolt on each side
  const rail = CLAMP_Y;
  const rails = [1, -1].map((side) =>
    barrel([-90, rail, side * RAIL_Z], [90, rail, side * RAIL_Z], 3.5, 0.1),
  );
  const ears = (y: number) =>
    [1, -1].map((side) =>
      barrel([-17, y, side * RAIL_Z], [17, y, side * RAIL_Z], 5.6, 1.4),
    );
  const [low, neck] = [along(v3(), -26), along(v3(), -5)];
  const cradle = carve(
    0.7,
    melt(
      5,
      ...ears(rail - 1),
      box([0, -2.4, 0], [16, 3.6, RAIL_Z], 2),
      box([0, -5.3, 0], [26, 5.3, 6.5], 2.5),
      barrel([low.x, low.y, 0], [neck.x, neck.y, 0], 11.9, 0.6),
    ),
    ...rails,
    box([0, rail + 20.3, 0], [90, 20, 60], 0.1),
  );
  const cap = carve(
    0.7,
    melt(
      4,
      ...ears(rail + 1),
      box([0, 7.4, 0], [15, 2.4, RAIL_Z], 1.6),
      box([0, 7, 0], [26, 3, 6.5], 2),
    ),
    ...rails,
    box([0, rail - 20.3, 0], [90, 20, 60], 0.1),
  );
  for (const [solid, from, to] of [
    [cradle, -30, 7],
    [cap, 1, 13],
  ] as const) {
    addMesh(
      frame,
      sculpt(solid, [-29, from, -31, 29, to, 31], 0.9),
      silver,
    ).position.copy(head);
  }
  for (const x of [-20, 20]) {
    const bolt = lathe(
      [
        // Head and washer tight below the cradle, nut tight on the cap
        [0, -12],
        [6.2, -12],
        [6.2, -10.6],
        [2.6, -10.6],
        [2.6, 10],
        [6.2, 10],
        [6.2, 11.4],
        [5, 11.4],
        [5, 15],
        [4.4, 15.6],
        [0, 15.6],
      ],
      20,
    );
    addMesh(frame, aligned(bolt, v3(head.x + x, head.y), UP), chrome);
    addSocketHead(
      frame,
      v3(head.x + x, head.y - 12),
      v3(0, -1),
      [5, 5.4],
      [chrome, materials.black],
    );
  }
}
