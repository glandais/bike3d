import * as THREE from "three";
import type { Materials } from "../materials.ts";
import { type Solid, carve, melt, pill, sculpt } from "../sculpt.ts";
import { type Part, curveThrough, ellipse, sweep, v3 } from "../shapes.ts";
import type { Skull, Strap } from "./skull.ts";

/*
 * A road helmet, around the skull of the rider: 190 mm long and 158 mm wide,
 * 97 mm above the middle of the head. x: forwards, y: up
 */

/** Its widest line, over the ears: the shell gets narrower under it */
const WIDEST = 28;

/** Half of an ellipsoid above the widest line, and another one under it */
function dome([a, up, c]: number[], x0: number, down: number): Solid {
  return (x, y, z) => {
    const b = y > WIDEST ? up : down;
    const [u, v, w] = [(x - x0) / a, (y - WIDEST) / b, z / c];
    const k = Math.hypot(u, v, w);
    if (k < 1e-3) return -Math.min(a, b, c);
    return (k * (k - 1)) / Math.hypot(u / a, v / b, w / c);
  };
}

/** Low on the nape, two fingers over the brows, and higher over the ears */
const rim: Solid = (x, y) =>
  0.97 * (y - 13 - 0.2 * x - 9 * Math.exp(-(((x + 20) / 38) ** 2)));

/** Length along the shell for one radian */
const REACH = 112;
/** From the front to the back, and its half width at both ends, mm */
type Slot = [front: number, back: number, r0: number, r1: number];
/** Openings by row, degrees from the middle: the rows meet at the back */
const ROWS: [number, Slot[]][] = [
  [
    0,
    [
      [122, 72, 9, 10],
      [41, -12, 9.5, 9],
      [-41, -90, 8.5, 6],
    ],
  ],
  [
    25,
    [
      [126, 58, 9, 10.5],
      [26, -34, 10, 9.5],
      [-65, -120, 9, 6],
    ],
  ],
  [
    50,
    [
      [112, 48, 8, 10],
      [17, -38, 9.5, 9],
      [-68, -118, 8.5, 6],
    ],
  ],
  [
    73,
    [
      [84, 30, 4.5, 7],
      [4, -46, 7, 6],
      [-70, -108, 5.5, 4],
    ],
  ],
];

/** thin: less wide than the openings of the shell */
function openings(thin: number): Solid {
  const slots = ROWS.flatMap(([turn, all]) =>
    all.map(([front, back, r0, r1]) => ({
      turn: THREE.MathUtils.degToRad(turn),
      solid: pill([front, 0, 0], [back, 0, 0], r0 - thin, r1 - thin),
    })),
  );
  return (x, y, z) => {
    // Along the meridians from the front to the back of the head
    const [up, side] = [y - 18, Math.abs(z)];
    const r = Math.hypot(up, side);
    const s = REACH * Math.atan2(x, r);
    const turn = Math.atan2(side, up);
    let d = Infinity;
    for (const slot of slots)
      d = Math.min(d, slot.solid(s, r * (turn - slot.turn), 0));
    return d;
  };
}

/** A flat band; wide: half of it */
function band({ path, outs }: Strap, wide: number, thick: number) {
  const curve = curveThrough(path);
  const [out, along] = [v3(), v3()];
  return sweep(curve, {
    side: (t) => {
      const at = curve.getUtoTmapping(t, 0) * (outs.length - 1);
      const i = Math.min(Math.floor(at), outs.length - 2);
      out.lerpVectors(outs[i], outs[i + 1], at - i);
      return out.clone().cross(curve.getTangentAt(t, along));
    },
    section: ellipse(wide, thick, 5),
    segments: 90,
    radial: 20,
  });
}

/** Puts a part on the skin: its z axis out of the head, its y axis along */
function lay(mesh: THREE.Object3D, at: THREE.Vector3, out: THREE.Vector3) {
  const right = v3(0, 1, 0).cross(out).normalize();
  const up = out.clone().cross(right);
  mesh.position.copy(at);
  mesh.quaternion.setFromRotationMatrix(
    new THREE.Matrix4().makeBasis(right, up, out),
  );
}

const plaque = (wide: number, high: number, thick: number) =>
  sculpt(
    carve(
      1.5,
      (x, y) =>
        (((x / wide) ** 4 + (y / high) ** 4) ** 0.25 - 1) *
        Math.min(wide, high),
      (_x, _y, z) => z + thick / 2,
      (_x, _y, z) => thick / 2 - z,
    ),
    [-wide - 2, -high - 2, -thick, wide + 2, high + 2, thick],
    0.9,
  );

/** Around the middle of the skull */
export function addHelmet(part: Part, m: Materials, skull: Skull): void {
  const outer = melt(
    24,
    dome([119, 93, 97], 2, 76),
    // A short tail
    pill([-104, 30, 26], [-104, 30, -26], 22),
  );
  const head: Solid = dome([98, 74, 83], 3, 108);
  part.solid(
    sculpt(
      carve(4, outer, (x, y, z) => outer(x, y, z) + 9, rim, openings(0)),
      [-135, -20, -104, 128, 128, 104],
      2.5,
    ),
    m.riderHelmet,
  );
  // Dark foam under the shell and in its openings, down to the hair
  part.solid(
    sculpt(
      carve(
        4,
        (x, y, z) => outer(x, y, z) + 4,
        (x, y, z) => rim(x, y, z) + 4,
        // Thick enough for its mesh: the rest is in the head, where none sees it
        (x, y, z) => head(x, y, z) + 7,
        (x, y, z) => Math.max(openingsOfFoam(x, y, z), 5 - head(x, y, z)),
      ),
      [-130, -26, -100, 124, 122, 100],
      3.8,
    ),
    m.foam,
  );

  // The cradle goes out of the helmet behind the temples, around the nape
  const nape = v3(-93, -34, 0);
  const cradle = skull.wrap(
    [
      ...[v3(-44, 20, 82), v3(-74, -14, 64), nape.clone()],
      ...[v3(-74, -14, -64), v3(-44, 20, -82)],
    ],
    1.8,
    48,
  );
  part.solid(band(cradle, 5, 1.6), m.molded);
  for (const s of [1, -1]) {
    const stay = skull.wrap([v3(-94, 2, 17 * s), v3(-88, -30, 9 * s)], 2.2, 12);
    part.solid(band(stay, 4, 1.5), m.molded);
  }
  const { out, high } = skull.over(nape)!;
  nape.addScaledVector(out, 2.4 - high);
  const base = part.solid(plaque(19, 11, 4), m.molded);
  lay(base, nape, out);
  const dial = part.solid(
    new THREE.CylinderGeometry(9.5, 10.5, 5.5, 40).rotateX(Math.PI / 2),
    m.molded,
  );
  lay(dial, nape.clone().addScaledVector(out, 4), out);

  // Two straps on each side of the ear, which meet under it
  const meets = [1, -1].map((s) => {
    const meet = v3(-6, -80, 68 * s);
    const before = skull.wrap([v3(27, 24, 82 * s), meet], 1.2, 24);
    const behind = skull.wrap(
      [v3(-60, 14, 72 * s), v3(-47, -50, 68 * s), meet],
      1.2,
      28,
    );
    for (const strap of [before, behind])
      part.solid(band(strap, 5.5, 0.7), m.riderStrap);
    const at = before.path.at(-1)!;
    const over = skull.over(at)!;
    const slider = part.solid(plaque(7.5, 10, 3.4), m.molded);
    lay(slider, at.clone().addScaledVector(over.out, 1), over.out);
    return at;
  });
  // Under the chin, with its buckle on a side
  const chin = skull.wrap(
    [
      ...[meets[0], v3(30, -128, 52), v3(46, -148, 0)],
      ...[v3(30, -128, -52), meets[1]],
    ],
    1.6,
    56,
  );
  part.solid(band(chin, 5.5, 0.7), m.riderStrap);
}

const openingsOfFoam = openings(1.5);
