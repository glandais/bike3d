import * as THREE from "three";
import { type Drawing, artwork } from "../decals.ts";
import type { Materials } from "../materials.ts";
import {
  type Solid,
  barrel,
  box,
  carve,
  melt,
  pill,
  polygonField,
  sculpt,
  slab,
} from "../sculpt.ts";
import { v3 } from "../shapes.ts";
import { addMesh, aligned, mergeMeshes } from "../tubes.ts";
import { mirror } from "./levers.ts";
import { type Points, across, curve, upright, within } from "./shifter-parts.ts";

/*
 * Wireless shifter under a flat bar: a pod at the end of an arm, with a rocking
 * paddle for the thumb, shaped after the SRAM AXS Pod with its Rocker Paddle.
 * The points were measured on three pictures, whose cameras were found from the
 * hole of the clamp and from corners seen on several of them. x: outwards along
 * the bar, y: ahead of it, z: upwards; the axis of the bar goes through the
 * origin, in the middle of the clamp. The arm hangs straight down from it.
 */

/** Half width of its clamp */
export const POD_CLAMP = 3;

/* The arm, with both of its clamps, cut in two halves by a slot */

/** End of the arm: axis of the clamp which holds the pod */
const HUB = { y: -2, z: -48 };
const ARM_SIDE = polygonField([
  ...curve([
    [8.4, -7],
    [7.8, -13],
    [8.4, -20],
    [9.2, -27],
    [9.4, -34],
    [9, -42],
  ]),
  ...curve([
    [-9, -42],
    [-6.6, -35],
    [-4.6, -28],
    [-4, -20],
    [-4.6, -13],
    [-6.6, -7],
  ]),
]);
/** The arm from the rider: x and z, wider around the bolt */
const ARM_FACE = polygonField([
  [-POD_CLAMP, -50],
  [-POD_CLAMP, 0],
  [POD_CLAMP, 0],
  ...curve([
    [POD_CLAMP, -9],
    [1.9, -14],
    [1.2, -17.6],
    [2.8, -21.4],
    [3.9, -25],
    [3, -29],
    [1.7, -33],
    [2.2, -37],
    [POD_CLAMP, -42],
  ]),
  [POD_CLAMP, -50],
]);
const BOLT = { x: 0.2, z: -25.1 };
const arm: Solid = carve(
  0.3,
  melt(
    1.2,
    barrel([-POD_CLAMP, 0, 0], [POD_CLAMP, 0, 0], 12.5, 0.4),
    barrel([-POD_CLAMP, HUB.y, HUB.z], [POD_CLAMP, HUB.y, HUB.z], 11.7, 0.5),
    within(
      0.9,
      across(ARM_SIDE, -6, 6, 0.4),
      upright(ARM_FACE, -20, 20, 0.6),
    ),
  ),
  barrel([-30, 0, 0], [30, 0, 0], 11.15, 0.1),
  barrel([-30, HUB.y, HUB.z], [-1.6, HUB.y, HUB.z], 10.4, 0.1),
  // Slot between both clamps
  box([0, 1.5, -26], [20, 0.5, 16], 0.1),
  barrel([BOLT.x, -20, BOLT.z], [BOLT.x, -3.6, BOLT.z], 3, 0.2),
);

/* The pod, in its own axes: u away from the bar, n towards the thumb */

const TILT = 0.227;
const [TC, TS] = [Math.cos(TILT), Math.sin(TILT)];
const POD = { y: 1.3, z: -46 };
/** A solid of the pod in the axes of the shifter */
const inPod =
  (solid: Solid): Solid =>
  (x, y, z) => {
    const [a, b] = [POD.z - z, POD.y - y];
    return solid(x, a * TC - b * TS, a * TS + b * TC);
  };
const fromPod = (x: number, u: number, n: number) =>
  v3(x, POD.y + u * TS - n * TC, POD.z - u * TC - n * TS);

const half =
  (nx: number, nu: number, nn: number, [x0, u0, n0]: number[]): Solid =>
  (x, u, n) =>
    nx * (x - x0) + nu * (u - u0) + nn * (n - n0);

const BASE = polygonField(
  curve([
    [6.6, -13],
    [9.4, -18.6],
    [14, -21.2],
    [27, -24],
    [31.6, -22.4],
    [34.4, -16],
    [36.8, -7],
    [37, 0],
    [35.2, 9],
    [31, 14.4],
    [24.6, 17],
    [13, 17],
    [8.4, 14.8],
    [6.6, 11],
    [6.6, -13],
  ]),
);
const COIN = { x: 21.6, u: -1.6, n: -15 };
/** Sides which come closer to each other below */
const drafted: Solid = (x, u, n) =>
  0.97 * (0.24 * Math.max(0, -n - 2.4) - BASE(x, u));
const base: Solid = carve(
  0.3,
  melt(
    2.4,
    melt(
      1.5,
      within(1.8, slab(BASE, -9.8, 0, 0.3), drafted),
      // Around the battery
      within(
        0.8,
        (x, u, n) =>
          0.84 *
          (Math.hypot(x - COIN.x, u - COIN.u) - 12.8 - 0.64 * (n - COIN.n)),
        (_x, _u, n) => COIN.n - n,
        (_x, _u, n) => n + 5,
      ),
    ),
    // Neck in the clamp of the arm
    (x, u, n) => Math.max(Math.hypot(u - 2.4, n - 3.7) - 9.4, 1 - x, x - 9),
  ),
  // Top left for the paddle, on the side of the neck
  box([20, 0, 9.4], [12, 40, 9.2], 0.2),
  // Around the cover of the battery, and its slot
  (x, u, n) =>
    Math.max(
      Math.abs(Math.hypot(x - COIN.x, u - COIN.u) - 10.6) - 0.36,
      n - COIN.n - 0.6,
    ),
  pill(
    [COIN.x - 5.4, COIN.u, COIN.n - 0.2],
    [COIN.x + 5.4, COIN.u, COIN.n - 0.2],
    1.3,
  ),
  // Joint of the lower shell, then around the button on the outer end
  (x, u, n) =>
    Math.max(Math.abs(n + 4) - 0.36, -0.7 - drafted(x, u, n), u + 13),
);
const button: Solid = barrel([32, -4.2, -6.4], [36.3, -4.2, -6.4], 1.65, 0.5);

/* Paddle: two facets which make a valley for the thumb, and a wing which goes
 * down from their ridge, for the first finger */

/** Outer and inner end of the valley */
const VALLEY = [
  [37.3, -14, 6.7],
  [13.5, -13, 17.3],
];
const UPPER = [0.387, -0.243, 0.889] as const;
const LOWER = [0.176, -0.863, 0.475] as const;
const PADDLE = polygonField(
  curve([
    [6.8, -13],
    [8.6, -19],
    [13, -22.4],
    [29, -26.4],
    [33.4, -25.4],
    [36, -21],
    [40, -12],
    [40, 2],
    [36.6, 11],
    [32, 16.6],
    [25, 18.6],
    [12.4, 18.4],
    [8, 15.6],
    [6.8, 11],
    [6.8, -13],
  ]),
);
const block: Solid = carve(
  2,
  within(
    2.6,
    slab(PADDLE, 1.4, 60, 0.6),
    // Lower than the ridge above both facets
    melt(4, half(...UPPER, VALLEY[0]), half(...LOWER, VALLEY[0])),
    half(0, 0.1, 0.995, [25, -3, 25.6]),
    half(0, 0.82, 0.572, [25, 1.2, 24.8]),
    half(-0.96, 0, 0.27, [10.8, 0, 16]),
    half(0.846, -0.44, 0.3, [42.2, -7, 4.2]),
    half(0, -0.985, 0.17, [20, -25.5, 8]),
  ),
  // Scoop below the ridge
  pill([15, 17.4, 11.4], [44, 15, 12.4], 8.6),
);

/** Plane of the wing: its outer side is at 0, along the third axis */
const OUT = v3(0.846, -0.44, 0.3).normalize();
const ALONG = v3(15.8, 10.8, -27);
ALONG.addScaledVector(OUT, -ALONG.dot(OUT)).normalize();
const SIDE = OUT.clone().cross(ALONG);
const ORIGIN = v3(42.4, -7, 4.3);
const onWing = (x: number, u: number, n: number): Points[number] => {
  const p = v3(x, u, n).sub(ORIGIN);
  return [p.dot(ALONG), p.dot(SIDE)];
};
const WING = polygonField(
  new THREE.SplineCurve(
    [
      [36.4, -4, 25],
      [40, 1.6, 18.6],
      [45, 6, 8],
      [50.4, 9.4, 0],
      [52.4, 8, -4],
      [50.6, 4.4, -6],
      [46, 0, -4.6],
      [42, -7, -1.4],
      [39.4, -15, 1.4],
      [35.4, -22, 3.4],
      [35, -22, 6.4],
      [37, -14, 9],
      [36.6, -8, 18],
      [36.4, -4, 25],
    ].map(([x, u, n]) => new THREE.Vector2(...onWing(x, u, n))),
  )
    .getPoints(60)
    .slice(1)
    .map(({ x, y }): Points[number] => [x, y]),
  0,
);
const plate = slab(WING, -5.4, 0, 1.5);
const wing: Solid = (x, u, n) => {
  const [px, pu, pn] = [x - ORIGIN.x, u - ORIGIN.y, n - ORIGIN.z];
  return plate(
    px * ALONG.x + pu * ALONG.y + pn * ALONG.z,
    px * SIDE.x + pu * SIDE.y + pn * SIDE.z,
    px * OUT.x + pu * OUT.y + pn * OUT.z,
  );
};
const paddle: Solid = melt(2.4, block, wing);

/* Drawings */

/** Lines which go up and down along the valley, cut to the shape of a facet */
const grip = (name: string, outline: Points, zigzag: Points): Drawing => ({
  name: `pod grip ${name}`,
  aspect: 1.5,
  draw: (ctx, w, h) => {
    const path = new Path2D();
    const at = (i: number) => {
      const [x, y] = outline[i % outline.length];
      return [x * w, y * h] as const;
    };
    const [ax, ay] = at(0);
    const [bx, by] = at(1);
    path.moveTo((ax + bx) / 2, (ay + by) / 2);
    for (let i = 1; i <= outline.length; i++)
      path.arcTo(...at(i), ...at(i + 1), 0.14 * h);
    path.closePath();
    ctx.clip(path);
    ctx.fillStyle = "#08080a";
    ctx.fillRect(0, 0, w, h);
    ctx.lineJoin = "miter";
    const lines = (offset: number, ink: string, width: number) => {
      ctx.strokeStyle = ink;
      ctx.lineWidth = width * h;
      for (let i = -6; i < 16; i++) {
        ctx.beginPath();
        for (const [x, y] of zigzag)
          ctx.lineTo(x * w, (y + 0.088 * i + offset) * h);
        ctx.stroke();
      }
    };
    lines(0, "#2b2c2f", 0.046);
    lines(-0.016, "#4b4d51", 0.01);
    // Where the lines are cut
    ctx.strokeStyle = "#08080a";
    ctx.lineWidth = 0.03 * h;
    for (const [x, y] of zigzag.slice(1, -1).filter((_, i) => i % 2 > 0)) {
      ctx.beginPath();
      ctx.moveTo((x + 0.1) * w, (y - 0.5) * h);
      ctx.lineTo((x + 0.02) * w, (y + 0.62) * h);
      ctx.stroke();
    }
  },
});
const GRIP_UPPER = grip(
  "upper",
  [
    [0.02, 1.3],
    [0.04, 0.42],
    [0.16, 0.06],
    [0.76, 0.06],
    [0.94, 0.4],
    [0.98, 1.3],
  ],
  [
    [-0.1, 0.42],
    [0.08, 0.3],
    [0.3, 0.02],
    [0.48, 0.4],
    [0.7, 0.28],
    [0.8, -0.05],
    [1.1, -0.2],
  ],
);
const GRIP_LOWER = grip(
  "lower",
  [
    [0.02, -0.3],
    [0.98, -0.3],
    [0.98, 0.4],
    [0.74, 0.94],
    [0.2, 0.94],
    [0.02, 0.56],
  ],
  [
    [-0.1, 0.2],
    [0.12, 0.28],
    [0.24, 0.08],
    [0.66, -0.1],
    [0.76, 0.12],
    [1.1, -0.04],
  ],
);
const text = (name: string, words: string, ink: string): Drawing => ({
  name: `pod ${name}`,
  aspect: 4.4,
  draw: (ctx, w, h) => {
    ctx.fillStyle = ink;
    ctx.textBaseline = "alphabetic";
    ctx.textAlign = "left";
    ctx.font = `italic 900 ${h}px Arial, Helvetica, sans-serif`;
    const wide = (0.92 * w) / ctx.measureText(words).width;
    ctx.setTransform(wide, 0, 0, 1, 0.03 * w, 0.87 * h);
    ctx.fillText(words, 0, 0);
  },
});
const NAME = text("name", "BIKE3D", "#8c8e92");
const LOGO = text("logo", "WIRELESS", "#77797d");
/** Marks around a clamp, to set its angle */
const SCALE: Drawing = {
  name: "pod scale",
  aspect: 1,
  draw: (ctx, w) => {
    ctx.strokeStyle = "#c9cbce";
    ctx.lineWidth = 0.014 * w;
    for (let i = 0; i < 24; i++) {
      // Not where the arm starts
      if (i > 9 && i < 15) continue;
      const a = (i * Math.PI) / 12;
      const [c, s] = [Math.sin(a), -Math.cos(a)];
      ctx.beginPath();
      ctx.moveTo((0.5 + 0.455 * c) * w, (0.5 + 0.455 * s) * w);
      ctx.lineTo((0.5 + 0.492 * c) * w, (0.5 + 0.492 * s) * w);
      ctx.stroke();
    }
  },
};

/** Wireless shifter of the right or of the left hand, 1 or -1 */
export function createPod(m: Materials, side: number): THREE.Group {
  const parts = new THREE.Group();
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material) =>
    addMesh(parts, geometry, material);
  add(sculpt(arm, [-5, -15, -63, 6, 13, 14], 0.42), m.pod);
  add(sculpt(inPod(base), [-3, -18, -72, 44, 22, -16], 0.48), m.pod);
  add(sculpt(inPod(button), [31, 2, -47, 37, 14, -34], 0.4), m.black);
  add(sculpt(inPod(paddle), [5, -32, -68, 55, 10, -18], 0.55), m.pod);
  // What is seen between the paddle and the pod
  add(
    sculpt(
      inPod((x, u, n) => slab(BASE, -4, 5.4, 0.2)(x, u, n) + 1.8),
      [7, -5, -66, 38, 9, -22],
      0.8,
    ),
    m.pit,
  );
  // Plate which locks the pod in its clamp, with its button and three screws
  add(
    aligned(
      sculpt(
        carve(
          0.3,
          barrel([0, 0, -2], [0, 0, 1.2], 10.1, 0.4),
          (x, y, z) => 30 - Math.hypot(x, y, z - 30),
        ),
        [-11, -11, -3, 11, 11, 2],
        0.5,
      ),
      v3(-1.4, HUB.y, HUB.z),
      v3(-1),
    ),
    m.black,
  );
  add(
    aligned(
      sculpt(barrel([0, 0, -2], [0, 0, 1.8], 2, 0.4), [-3, -3, -3, 3, 3, 3], 0.4),
      v3(-1.4, HUB.y, HUB.z),
      v3(-1),
    ),
    m.black,
  );
  /** Head with a star inside */
  const star = (radius: number, at: THREE.Vector3, axis: THREE.Vector3) =>
    add(
      aligned(
        sculpt(
          carve(0.15, barrel([0, 0, -3], [0, 0, 0], radius, 0.5), (x, y, z) => {
            const a = Math.atan2(y, x);
            const r = radius * (0.5 + 0.09 * Math.cos(6 * a));
            return Math.max(0.8 * (Math.hypot(x, y) - r), -1.6 - z);
          }),
          [-4, -4, -4, 4, 4, 1],
          0.25,
        ),
        at,
        axis,
      ),
      m.black,
    );
  star(2.7, v3(BOLT.x, -5.2, BOLT.z), v3(0, -1));
  for (const angle of [0.5, 2.6, 4.7])
    star(
      1,
      v3(
        -2.7,
        HUB.y + 8.1 * Math.cos(angle),
        HUB.z + 8.1 * Math.sin(angle),
      ),
      v3(-1),
    );

  mergeMeshes(parts);
  if (side < 0)
    for (const { geometry } of parts.children as THREE.Mesh[]) mirror(geometry);
  addMarks(parts, side);
  return parts;
}

/** Drawings which are not mirrored; side 1: right shifter */
function addMarks(group: THREE.Group, side: number): void {
  const hand = (p: THREE.Vector3) => p.setX(side * p.x);
  /** On the paddle, down along a direction from a point above it */
  const drop = (p: THREE.Vector3, down: THREE.Vector3) => {
    // The corners of the drawings are empty, and may miss the paddle
    let left = 7;
    for (let i = 0; i < 24 && left > 0; i++) {
      const step = Math.min(left, 0.8 * paddle(p.x, p.y, p.z));
      p.addScaledVector(down, step);
      left -= Math.max(0, step);
    }
    p.addScaledVector(down, -0.09);
    return hand(fromPod(p.x, p.y, p.z));
  };
  const [outer, inner] = VALLEY.map(([x, y, z]) => v3(x, y, z));
  const along = inner.clone().sub(outer).normalize();
  const middle = outer.clone().add(inner).multiplyScalar(0.5);
  /** Right and left are swapped with the hand, not up and down */
  const facet = (
    drawing: Drawing,
    normal: readonly [number, number, number],
    height: number,
    way: number,
    width: number,
  ) => {
    const up = v3(...normal);
    const away = along.clone().cross(up).normalize();
    if (away.y * way < 0) away.negate();
    group.add(
      artwork(
        drawing,
        (a, h) =>
          drop(
            middle
              .clone()
              .addScaledVector(along, side * a)
              .addScaledVector(away, height / 2 - way * h - 0.1)
              .addScaledVector(up, 4),
            up.clone().negate(),
          ),
        height,
        width,
        { columns: 40, rows: 24 },
      ),
    );
  };
  facet(GRIP_UPPER, UPPER, 11, -1, 23.4);
  facet(GRIP_LOWER, LOWER, 15.2, 1, 23.4);

  // Along the wing, from its upper edge to the ridge
  const start = v3(42.6, -7, 4.4);
  const run = v3(41.6, -2, 14.7).sub(start).normalize();
  const rise = OUT.clone().cross(run);
  const write = (drawing: Drawing, at: number, off: number, height: number) =>
    group.add(
      artwork(
        drawing,
        (a, h) =>
          drop(
            start
              .clone()
              .addScaledVector(run, at - side * a)
              .addScaledVector(rise, off + h)
              .addScaledVector(OUT, 3),
            OUT.clone().negate(),
          ),
        height,
      ),
    );
  write(NAME, 5.4, 0, 2.6);
  write(LOGO, 5, -3.6, 1.5);

  for (const [y, z, size] of [
    [0, 0, 25],
    [HUB.y, HUB.z, 23.8],
  ])
    group.add(
      artwork(
        SCALE,
        (a, h) =>
          hand(v3(-POD_CLAMP - 0.05, y - side * a, z + (z < 0 ? -h : h))),
        size,
      ),
    );
}
