import * as THREE from "three";
import { type Cockpit, INTEGRATED_SIZES } from "../cockpit.ts";
import type { BikeGeometry } from "../geometry.ts";
import type { Materials } from "./materials.ts";
import { addSpacers, addTopCap, tapered } from "./metal/stem.ts";
import {
  type BarShape,
  type HoodShape,
  createHandlebar,
  fitBar,
} from "./road/cockpit.ts";
import type { GpsScreen } from "./road/gps-screen.ts";
import { type Solid, barrel, box, carve, melt, sculpt } from "./sculpt.ts";
import {
  Part,
  addSocketHead,
  at,
  curveThrough,
  splined,
  v3,
} from "./shapes.ts";
import { decal } from "./decals.ts";

/* Stem and bar in one piece of carbon: the hoses are inside of it */

/** Wide flat tops, a bit forward, then a compact bend */
export const BAR: BarShape = {
  points: [
    [0, 0, 0],
    [0, 0, 45],
    [2, 0, 90],
    [4, 0, 130],
    [6, 0, 160],
    [16, 0, 186],
    [33, -2, 200],
    [50, -7, 205],
    [62, -17, 207],
    [69, -32, 208],
    [71, -49, 209],
    [69, -66, 210],
    [60, -84, 211],
    [44, -99, 212],
    [22, -110, 213],
    [-6, -118, 214],
    [-38, -123, 215],
  ],
  lever: [52, -8, 205],
  angle: 0,
  bare: [
    splined([0, 20], [0.3, 21.5], [0.78, 20.5], [0.95, 13.4], [1, 13]),
    splined([0, 9.6], [0.3, 9.2], [0.78, 9.2], [0.95, 11.5], [1, 11.5]),
  ],
  material: "bareCarbon",
  slim: true,
  taped: 0.335,
  radius: splined([0, 13.6], [0.3, 13.2], [1, 12.6]),
};

/** Half height of its clamp on the steerer, and radius of this one */
const HALF = 20;
const RADIUS = 18.4;
/** From the axis of the steerer to its bolts */
const BACK = 22.5;
/** Half heights and half widths of the stem, at the steerer and at the bar */
const FOOT: [number, number] = [14, 17];
const FACE: [number, number] = [8.6, 23];

/** Where the bar comes out of the stem, on both sides */
const MIDDLE = 64;

/**
 * Middle of the bar in the stem: the same section, whose flat tops stay level
 * when the stem goes up. It ends inside the bar, without a step.
 */
function middle({ points, bare, taped }: BarShape, slope: number): Solid {
  const curve = curveThrough(points.map((p) => v3(...p)));
  const length = curve.getLength();
  const sections = Array.from({ length: MIDDLE + 2 }, (_, z) => {
    const t = z / length / (taped + 0.02);
    const over = 0.4 - 2 * THREE.MathUtils.smoothstep(z, 40, MIDDLE - 4);
    return [bare[0](t) + over, bare[1](t) + over];
  });
  const [sin, cos] = [Math.sin(slope), Math.cos(slope)];
  return (x, y, z) => {
    const far = Math.abs(z);
    const i = Math.min(Math.floor(far), MIDDLE);
    const [a, b] = [0, 1].map((n) =>
      THREE.MathUtils.lerp(sections[i][n], sections[i + 1][n], far - i),
    );
    const [u, v] = [x * cos - y * sin, x * sin + y * cos];
    const k = Math.hypot(u / a, v / b);
    const slant = Math.hypot(u / a ** 2, v / b ** 2);
    const side = k < 0.2 ? -0.8 * b : (k * (k - 1)) / slant;
    return Math.max(side, far - MIDDLE + 1);
  };
}

interface Place {
  /** Top of the head tube, and height above it where the spacers start */
  top: THREE.Vector3;
  base: number;
  /** false: a part of the headset goes there instead */
  spacers?: boolean;
  /** Of the levers, on a road bike */
  hood?: HoodShape;
  gps?: GpsScreen;
}

export function createIntegratedCockpit(
  m: Materials,
  g: BikeGeometry,
  cockpit: Cockpit,
  { top, base, spacers = true, hood, gps }: Place,
): THREE.Group {
  const { stemLength: length, stemAngle, spacers: stack } = cockpit;
  const group = new THREE.Group();
  const up = at(g.steerAxis).negate();
  const lean = THREE.MathUtils.degToRad(-stemAngle);
  const slope = Math.atan2(g.steerNormal.y, g.steerNormal.x) - lean;
  const center = top
    .clone()
    .addScaledVector(up, base + stack + HALF)
    .addScaledVector(v3(Math.cos(slope), Math.sin(slope)), length);

  const shape = fitBar(BAR, INTEGRATED_SIZES, cockpit);
  const [sin, cos] = [Math.sin(lean), Math.cos(lean)];
  const on = (d: number, back = 0): [number, number] => [
    -length - d * sin - back * cos,
    d * cos - back * sin,
  ];
  const backs = [11, -11].map((d) => on(d, BACK));
  const [slotX, slotY] = on(0, BACK + 2);
  const body = carve(
    0.8,
    melt(
      5,
      melt(
        20,
        melt(
          10,
          barrel([...on(-HALF), 0], [...on(HALF), 0], RADIUS, 2),
          tapered(FOOT, FACE, 8)(-length, -12),
        ),
        middle(shape, slope),
      ),
      ...backs.map(([x, y]) => barrel([x, y, -10], [x, y, 10], 5.4, 1.2)),
    ),
    // Slot closed by the bolts
    box([slotX, slotY, 0], [12, 40, 0.8], 0.1),
  );
  const stem = new Part();
  stem.position.copy(center);
  stem.rotation.z = slope;
  stem.solid(
    sculpt(body, [-length - 38, -30, -MIDDLE, 26, 30, MIDDLE], 1.1),
    m.bareCarbon,
  );
  for (const [x, y] of backs) {
    for (const side of [1, -1]) {
      addSocketHead(
        stem,
        v3(x, y, side * 9.8),
        v3(0, 0, side),
        [3.7, 1.4],
        [m.anodized, m.black],
      );
    }
  }
  // A short stem has no room for its name
  for (const side of length < 88 ? [] : [1, -1]) {
    stem.add(
      decal(
        "BIKE3D",
        (x, y) => {
          const u = -0.6 * length + side * x;
          const t = (u + length) / (length - 4);
          return v3(u, y, side * (FOOT[1] + t * (FACE[1] - FOOT[1]) + 0.35));
        },
        {
          height: Math.min(7, 0.066 * length),
          color: "#a9acb0",
          font: "italic 800 $px sans-serif",
        },
      ),
    );
  }
  const bar = createHandlebar(m, gps ?? null, shape, hood);
  bar.position.copy(center);
  group.add(stem, bar);
  if (spacers) addSpacers(group, m, top, up, [base, base + stack]);
  addTopCap(
    group,
    m,
    top.clone().addScaledVector(up, base + stack + 2 * HALF),
    up,
    RADIUS,
  );
  return group;
}
