import * as THREE from "three";
import { along, type BikeGeometry } from "../../geometry.ts";
import { artwork } from "../decals.ts";
import type { Materials } from "../materials.ts";
import { barrel, box, carve, melt, sculpt, type Solid } from "../sculpt.ts";
import { addSocketHead, at, v3 } from "../shapes.ts";
import { BAR_RADIUS, boltSeat, spotFaces } from "../stem-bolts.ts";
import {
  addMesh,
  aligned,
  curve,
  lathe,
  line,
  mergeMeshes,
  sweep,
} from "../tubes.ts";
import { LABEL, LOOK, TAPE_BAND } from "./artwork.ts";
import { HEADSET } from "./frame.ts";

const LENGTH = 104;
/** Half height of its clamp on the steerer */
const HALF = 23;
/** The extension goes down from the square to the steerer */
const LEAN = THREE.MathUtils.degToRad(7);
/** Half width of the flat sides of the extension */
const SIDE = 15;
/** Bolts of the cover, from the middle of the bar, and radius of their heads */
const BOLTS: [y: number, z: number] = [19.6, 14.6];
const HEAD = 3.5;
const SEAT = boltSeat(BOLTS[0], HEAD);

/** Half of the track bar: forward, up and sideways from the stem */
const BAR: [number, number, number][] = [
  [0, 0, 0],
  [0, 0, 45],
  [2, 0, 92],
  [10, -1, 130],
  [27, -5, 159],
  [48, -16, 177],
  [63, -34, 187],
  [67, -55, 192],
  [61, -79, 196],
  [44, -100, 199],
  [19, -115, 202],
  [-15, -126, 204],
  [-58, -134, 206],
];

/** Stem with four bolts on the bar and two bolts on the steerer, bar at 0 */
function stemSolids(): { body: Solid; cover: Solid } {
  const up = (d: number): [number, number, number] => [
    -LENGTH - d * Math.sin(LEAN),
    d * Math.cos(LEAN),
    0,
  ];
  const bore = barrel([0, 0, -40], [0, 0, 40], BAR_RADIUS, 0.1);
  const corners = [1, -1].flatMap((y) => [1, -1].map((z) => [y, z]));
  const ears = (x: number, depth: number) =>
    corners.map(([y, z]) =>
      box([x, BOLTS[0] * y, BOLTS[1] * z], [depth, 5.6, 6], 2.2),
    );
  const bosses = [1, -1].map((y) =>
    barrel(
      [-LENGTH - 23.5 - 13.4 * y * Math.sin(LEAN), 13.4 * y, -10],
      [-LENGTH - 23.5 - 13.4 * y * Math.sin(LEAN), 13.4 * y, 10],
      5.6,
      1.2,
    ),
  );
  // Flat sides, whose edges are only a little rounded
  const extension = box([-52, 0, 0], [48, 17, SIDE], 5);
  const body = carve(
    0.8,
    melt(
      6,
      melt(9, barrel(up(-HALF), up(HALF), 18.8, 1.8), extension),
      barrel([0, 0, -21], [0, 0, 21], 20.4, 1.6),
      ...bosses,
      ...ears(-6.4, 6),
    ),
    bore,
    box([40, 0, 0], [40.6, 60, 60], 0.1),
    // Slot closed by the bolts, and the notch between them
    box([-LENGTH - 24, 0, 0], [12, 40, 0.8], 0.1),
  );
  const cover = carve(
    0.7,
    melt(
      4,
      barrel([0, 0, -21], [0, 0, 21], 19.8, 1.6),
      ...ears(0.4 + SEAT / 2, SEAT / 2),
    ),
    bore,
    box([-40, 0, 0], [40.8, 60, 60], 0.1),
    ...spotFaces(SEAT, BOLTS, HEAD),
    // Lightened in the middle, above and below
    box([20, 11, 0], [9, 3.4, 8], 2),
    box([20, -11, 0], [9, 3.4, 8], 2),
  );
  return { body, cover };
}

/** Stem, bar and its tape, above the headset */
export function createLookCockpit(
  materials: Materials,
  g: BikeGeometry,
): THREE.Group {
  const { crank, black, polished, corkTape, bareCarbon, anodized, steel } =
    materials;
  const group = new THREE.Group();
  const steerUp = v3(-g.steerAxis.x, -g.steerAxis.y);
  const slope = Math.atan2(g.steerNormal.y, g.steerNormal.x) - LEAN;
  const dir = v3(Math.cos(slope), Math.sin(slope));
  const above = (s: number) => at(along(g.s, g.steerAxis, -s));
  const bar = above(HEADSET + 0.4 + HALF).addScaledVector(dir, LENGTH);

  const stem = new THREE.Group();
  stem.position.copy(bar);
  stem.rotation.z = slope;
  const { body, cover } = stemSolids();
  addMesh(stem, sculpt(body, [-142, -31, -24, 8, 31, 24], 1), crank);
  addMesh(stem, sculpt(cover, [-2, -29, -24, 24, 29, 24], 0.9), crank);
  for (const y of [1, -1]) {
    for (const z of [1, -1]) {
      addSocketHead(
        stem,
        v3(SEAT, BOLTS[0] * y, BOLTS[1] * z),
        v3(1),
        [HEAD, 2.4],
        [anodized, black],
      );
    }
    // The bolts of the steerer come from both sides
    addSocketHead(
      stem,
      v3(-LENGTH - 23.5 - 13.4 * y * Math.sin(LEAN), 13.4 * y, 9.8),
      v3(0, 0, 1),
      [3.7, 1.4],
      [anodized, black],
    );
  }
  for (const side of [1, -1]) {
    stem.add(
      artwork(
        LABEL,
        (x, y) => v3(-54 + side * x, y + 1, side * (SIDE + 0.12)),
        12.5,
        54,
      ),
    );
  }
  group.add(mergeMeshes(stem));

  // Top cap, with the bolt of the headset
  const top = above(HEADSET + 0.4 + 2 * HALF);
  const cap: [number, number][] = [
    [0, -0.4],
    [17.4, -0.4],
    [17.4, 1.6],
    [16, 3.4],
    [5.6, 3.8],
    [5.2, 2.4],
    [0, 2.4],
  ];
  addMesh(group, aligned(lathe(cap, 48), top, steerUp), anodized);
  addSocketHead(
    group,
    top.clone().addScaledVector(steerUp, 2.2),
    steerUp,
    [4.6, 1.8],
    [polished, black],
  );
  const forward = v3(g.steerNormal.x, g.steerNormal.y);
  for (const side of [1, -1]) {
    // Around the bolt
    group.add(
      artwork(
        LOOK,
        (x, y) => {
          const r = 10.8 + y;
          const a = x / 10.8;
          return top
            .clone()
            .addScaledVector(steerUp, 3.85)
            .addScaledVector(forward, side * r * Math.cos(a))
            .add(v3(0, 0, side * r * Math.sin(a)));
        },
        4.4,
        24,
      ),
    );
  }

  const across = { ref: v3(1), sides: 40 };
  for (const side of [1, -1]) {
    const path = curve(
      BAR.map(([x, y, z]) => bar.clone().add(v3(x, y, side * z))),
      320,
    );
    const step = path[0].distanceTo(path[1]);
    const taped = Math.round(84 / step);
    addMesh(
      group,
      sweep(
        path.slice(0, taped + 4),
        (t) => {
          const taper = THREE.MathUtils.smoothstep(t * 84, 34, 78);
          const r = THREE.MathUtils.lerp(BAR_RADIUS, 12.4, taper);
          return [r, r];
        },
        across,
      ),
      bareCarbon,
    );
    // Overlapping turns, whose edges catch the light, with a few wrinkles
    const turns = 22;
    addMesh(
      group,
      sweep(
        path.slice(taped),
        (t, a) => {
          const phase = t * turns + (side * a) / (2 * Math.PI);
          const turn = phase - Math.floor(phase);
          const edge = Math.max(0, turn - 0.88) / 0.12;
          const wrinkle =
            Math.sin(5 * a + 61 * t) * Math.sin(3 * a - 173 * t) +
            0.6 * Math.sin(9 * a + 240 * t);
          const r = 14.9 + 1.2 * turn - 1.2 * edge ** 2 + 0.14 * wrinkle;
          return [r, r];
        },
        across,
      ),
      corkTape,
    );
    // Printed band which holds the start of the tape
    const start = path[taped];
    const along0 = path[taped + 1].clone().sub(path[taped]).normalize();
    addMesh(
      group,
      sweep(
        line(
          start.clone().addScaledVector(along0, -9),
          start.clone().addScaledVector(along0, 9),
        ),
        16.1,
        across,
      ),
      black,
    );
    group.add(
      artwork(
        TAPE_BAND,
        (x, y) => {
          const r = 16.25;
          const a = -Math.PI / 2 - x / r;
          return start
            .clone()
            .addScaledVector(along0, -side * y)
            .add(v3(r * Math.cos(a), r * Math.sin(a)));
        },
        18,
        2 * Math.PI * 16.25,
      ),
    );
    const [last, end] = path.slice(-2);
    const plug = lathe(
      [
        [16.7, -1.5],
        [16.7, 0.8],
        [14.8, 2.6],
        [12.6, 3.2],
        [12, 2.4],
        [0, 2.4],
      ],
      36,
    );
    addMesh(
      group,
      aligned(plug, end, end.clone().sub(last).normalize()),
      steel,
    );
  }
  return mergeMeshes(group);
}
