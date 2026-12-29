import * as THREE from "three";
import { decal } from "../decals.ts";
import type { Materials } from "../materials.ts";
import {
  type Field,
  Part,
  bar,
  blend,
  curveThrough,
  ellipse,
  relief,
  roundOff,
  splined,
  sweep,
  turned,
  v3,
} from "../shapes.ts";

export const BOTTLE_RADIUS = 36.5;
export const BOTTLE_HEIGHT = 196;
/** From the axis of the bottle to the back of its cage, on the tube */
export const CAGE_BACK = BOTTLE_RADIUS + 4.4;

/** Bends a flat part around the bottle: x along the circle, z outwards */
function wrap(geometry: THREE.BufferGeometry, radius: number) {
  const { position, normal } = geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    const a = position.getX(i) / radius;
    const r = radius + position.getZ(i);
    const [sin, cos] = [Math.sin(a), Math.cos(a)];
    position.setXYZ(i, -r * sin, r * cos, position.getY(i));
    const [x, y, z] = [normal.getX(i), normal.getY(i), normal.getZ(i)];
    normal.setXYZ(i, -x * cos - z * sin, z * cos - x * sin, y);
  }
  return geometry;
}

/** Bottle in its cage. z: axis of the bottle, y: towards the tube */
export function createBottle(m: Materials): Part {
  const group = new Part();
  const radius = BOTTLE_RADIUS;
  group.solid(
    turned(
      [
        [0, 0],
        [radius - 5, 0],
        [radius - 1, 1.5],
        [radius, 5],
        [radius, 112],
        [radius - 1.2, 115],
        [radius - 3.5, 118],
        [radius - 3.5, 126],
        [radius - 1.2, 129],
        [radius, 132],
        [radius, 148],
        [radius - 2, 156],
        [radius - 6, 163],
        [0, 163],
      ],
      { crease: 0.9, segments: 44 },
    ),
    m.bottle,
  );
  // Screwed cap with its grip, and valve
  group.solid(
    turned(
      [
        [0, 161],
        [31.5, 161],
        [32, 163],
        [32, 173],
        [30, 176],
        [21, 180],
        [14, 181],
        [12, 184],
        [0, 184],
      ],
      { crease: 0.5 },
    ),
    m.black,
  );
  group.solid(
    turned(
      [
        [0, 184],
        [8, 184],
        [8, 188],
        [10.5, 189],
        [10.5, 193],
        [7, 196],
        [0, 196],
      ],
      { segments: 32 },
    ),
    m.rubber,
  );

  // Printed along the bottle, on both sides of its front
  for (const side of [1, -1]) {
    group.add(
      decal(
        "BIKE3D",
        (x, y) => {
          const a = -Math.PI / 2 + side * 0.88 - y / radius;
          const r = radius + 0.12;
          return v3(r * Math.cos(a), r * Math.sin(a), 34 + x);
        },
        { height: 12, color: "#b3202a", font: "italic 800 $px sans-serif" },
      ),
      // Name of the cage, across its band
      decal(
        "BIKE3D",
        (x, y) => {
          const a = Math.PI / 2 + (side * 46 + x) / radius;
          const r = radius + 2.95;
          return v3(r * Math.cos(a), r * Math.sin(a), 93 + y);
        },
        { height: 5, color: "#9a9da2", font: "italic 800 $px sans-serif" },
      ),
    );
  }

  addCage(group, m);
  return group;
}

/** Band along a smooth line through [x, y, half width] */
function ribbon(points: [number, number, number][]): Field {
  const line = curveThrough(points.map((p) => v3(...p))).getPoints(24);
  const parts = line
    .slice(1)
    .map((b, i) => bar([line[i].x, line[i].y], [b.x, b.y], line[i].z, b.z));
  return (x, y) => Math.max(...parts.map((part) => part(x, y)));
}

/**
 * Molded cage in the manner of the Elite Custom Race: a spine on the tube and
 * two wings with a window, which fold back in front of the bottle.
 */
function addCage(group: Part, m: Materials): void {
  // Outline unrolled around the bottle, on one side then on the other
  const spine = ribbon([
    [0, 0, 14],
    [0, 40, 12],
    [0, 85, 9],
    [0, 121, 11],
  ]);
  // Strut going up along the side, then folding down to the grip
  const strut = ribbon([
    [4, 12, 9],
    [28, 40, 7],
    [54, 76, 7],
    [72, 88, 10],
    [87, 74, 10],
    [98, 44, 6],
  ]);
  const band = ribbon([
    [2, 90, 8],
    [36, 95, 7],
    [68, 91, 9],
  ]);
  const half: Field = (x, y) =>
    blend(spine(x, y), blend(strut(x, y), band(x, y), 8), 14);
  const shape: Field = (x, y) => half(Math.abs(x), y);
  const back = bar([0, -4], [0, 118], 11, 8);
  const inner = BOTTLE_RADIUS + 0.5;
  group.solid(
    wrap(
      relief(shape, [-108, -16, 108, 136], {
        top: (x, y) => {
          const d = shape(x, y);
          // Thicker on the tube
          const boss = 1.6 * THREE.MathUtils.smoothstep(back(x, y), 0, 5);
          return 2.3 + boss - roundOff(d, 1.1);
        },
        bottom: () => 0,
        step: 2.2,
        edges: [1.1],
      }),
      inner,
    ),
    m.carbon,
  );
  // Colored grips at the end of the wings
  for (const side of [1, -1]) {
    const grip = bar([side * 82, 79], [side * 97, 46], 8.4, 4.8);
    group.solid(
      wrap(
        relief(
          grip,
          [
            Math.min(side * 70, side * 104),
            40,
            Math.max(side * 70, side * 104),
            92,
          ],
          {
            top: (x, y) => 3.7 - roundOff(grip(x, y), 1),
            bottom: () => 1,
            step: 2,
            edges: [1],
          },
        ),
        inner,
      ),
      m.paint,
    );
  }
  // Tooth in the groove of the bottle, at the top of the spine
  group.solid(
    wrap(
      relief(bar([-7, 122], [7, 122], 2.8), [-12, 117, 12, 127], {
        top: () => 1,
        bottom: (x, y) =>
          -2.6 + roundOff(bar([-7, 122], [7, 122], 2.8)(x, y), 1.4),
        step: 1.5,
        edges: [1.4],
      }),
      inner,
    ),
    m.carbon,
  );
  // Foot below the bottle, going up in front of it
  const out = BOTTLE_RADIUS + 2.2;
  const foot = curveThrough([
    v3(0, BOTTLE_RADIUS + 0.6, 20),
    v3(0, BOTTLE_RADIUS + 0.6, 7),
    v3(0, out - 7, -1.4),
    v3(0, 14, -2.4),
    v3(0, -14, -2.4),
    v3(0, 7 - out, -1.4),
    v3(0, -out, 6),
    v3(0, -out - 1, 17),
  ]);
  group.solid(
    sweep(foot, {
      side: v3(1),
      section: ellipse(
        splined([0, 13], [0.5, 11], [0.85, 13], [0.97, 11], [1, 7]),
        2,
        4,
      ),
      segments: 60,
      radial: 20,
    }),
    m.carbon,
  );
}
