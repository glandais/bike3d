import * as THREE from "three";
import type { Materials } from "../materials.ts";
import {
  barrel,
  box,
  carve,
  melt,
  pill,
  polygonField,
  sculpt,
  slab,
} from "../sculpt.ts";
import { addSocketHead, v3 } from "../shapes.ts";
import { addMesh, aligned, curve, lathe, line, sweep } from "../tubes.ts";

/** Radius of the quill and of the extension of the stem */
const STEM = 11.1;
/** Height of the angle of the stem above the head tube */
const STEM_TOP = 62;
const EXTENSION = 108;
/** Top of the expander bolt above the angle, and place of the bolt behind the bar */
const QUILL_TOP = 19;
const BOLT_X = -22;
/** Between the extension and the quill */
const STEM_ANGLE = THREE.MathUtils.degToRad(115);

/** Half of a track drop bar: forward, up and sideways from the stem */
const DROPS: [number, number, number][] = [
  [0, 0, 0],
  [0, 0, 42],
  [3, 0, 80],
  [16, -3, 118],
  [40, -13, 150],
  [66, -34, 174],
  [83, -64, 188],
  [84, -96, 195],
  [67, -126, 199],
  [37, -144, 202],
  [0, -150, 204],
  [-60, -153, 206],
];

let forged: THREE.BufferGeometry | undefined;

/**
 * Stem forged in one piece, x: from the angle to the bar, which is at the
 * origin. The same for all the frames.
 */
function stemShape(): THREE.BufferGeometry {
  const angle = STEM_ANGLE;
  const quill = (s: number): [number, number, number] => [
    s * Math.cos(angle) - EXTENSION,
    s * Math.sin(angle),
    0,
  ];
  const body = melt(
    9,
    melt(
      12,
      barrel(quill(-STEM_TOP + 14), quill(7), STEM, 7),
      pill(quill(0), [-8, 0, 0], STEM, STEM + 0.8),
      // Fillet inside the angle
      pill(quill(-20), [-EXTENSION + 20, 0, 0], 5),
    ),
    // Eye of the bar, and the lip which its bolt pulls
    barrel([0, 0, -19], [0, 0, 19], 18, 7),
    box([-19, -11.5, 0], [13, 7, 9.5], 4),
  );
  const slot: [number, number][] = [
    [-8, -5.2],
    [-8, -3.8],
    [-42, -13],
    [-42, -14.4],
  ];
  const solid = carve(
    1.4,
    body,
    barrel([0, 0, -30], [0, 0, 30], 13, 0.1),
    slab(polygonField(slot), -30, 30, 0.1),
  );
  return sculpt(solid, [-138, -64, -22, 22, 26, 22], 0.9);
}

/** Quill stem, drop bar and its leather tape, above the head tube */
export function addCockpit(
  frame: THREE.Object3D,
  headTop: THREE.Vector3,
  steerUp: THREE.Vector3,
  materials: Materials,
): void {
  const { silver, brushed, black, leather, chrome } = materials;
  const above = (s: number) => headTop.clone().addScaledVector(steerUp, s);
  // Forged at a fixed angle: the extension follows the steering axis
  const slope = STEM_ANGLE - Math.atan2(steerUp.y, steerUp.x);
  const forward = v3(Math.cos(slope), -Math.sin(slope));
  const corner = above(STEM_TOP);
  const bar = corner.clone().addScaledVector(forward, EXTENSION);
  forged ??= stemShape();
  const body = addMesh(frame, forged, silver);
  body.rotation.z = -slope;
  body.position.copy(bar);
  // Bolts of the clamp and of the expander
  const down = v3(-Math.sin(slope), -Math.cos(slope));
  const low = bar
    .clone()
    .addScaledVector(forward, BOLT_X)
    .addScaledVector(down, 21);
  const expander = corner.clone().addScaledVector(steerUp, QUILL_TOP - 2.3);
  for (const [p, axis, r] of [
    [low, down, 5],
    [expander, steerUp, 5.4],
  ] as const) {
    const shank = line(
      p.clone().addScaledVector(axis, -9),
      p.clone().addScaledVector(axis, -0.5),
    );
    addMesh(frame, sweep(shank, r), chrome);
    const seat = p.clone().addScaledVector(axis, -0.5);
    addSocketHead(frame, seat, axis, [r, 2.3], [chrome, black]);
  }
  const across = { ref: v3(1), sides: 18 };
  // Thick sleeve in the middle of the bar, with knurls at the clamp
  addMesh(
    frame,
    sweep(line(bar.clone().setZ(-58), bar.clone().setZ(58)), 13.1, across),
    silver,
  );
  const knurls = 48;
  addMesh(
    frame,
    sweep(
      line(bar.clone().setZ(-25), bar.clone().setZ(25)),
      (_, a) => {
        const r = Math.round((a * knurls) / Math.PI) % 2 ? 13.6 : 13.1;
        return [r, r];
      },
      { ref: v3(1), sides: 2 * knurls },
    ),
    brushed,
  );

  for (const side of [1, -1]) {
    const path = curve(
      DROPS.map(([x, y, z]) => bar.clone().add(v3(x, y, side * z))),
      150,
    );
    addMesh(
      frame,
      sweep(
        path.slice(10, 65).filter((_, i) => i % 2 === 0),
        12.2,
        across,
      ),
      silver,
    );
    const tape = sweep(
      path.slice(48),
      (t, a) => {
        // Overlapping turns of tape, bulging between their edges
        const turn = (((t * 24 + (side * a) / (2 * Math.PI)) % 1) + 1) % 1;
        const r =
          13.9 + 0.75 * Math.sqrt(turn) + 0.35 * Math.sin(Math.PI * turn);
        return [r, r];
      },
      across,
    );
    addMesh(frame, tape, leather);
    const [last, end] = path.slice(-2);
    const plug = lathe(
      [
        [14.9, -1],
        [15, 1],
        [13.6, 3.2],
        [9, 4.4],
        [8, 3.8],
        [0, 3.8],
      ],
      36,
    );
    addMesh(
      frame,
      aligned(plug, end, end.clone().sub(last).normalize()),
      chrome,
    );
  }
}
