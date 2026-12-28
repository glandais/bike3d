import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { type Drawing, artwork } from "../decals.ts";
import type { Materials } from "../materials.ts";
import { v3 } from "../shapes.ts";
import { addMesh, aligned, curve, lathe, sweep } from "../tubes.ts";

/** Half of a bar: forward, up and sideways from the stem */
export type HalfBar = [x: number, y: number, z: number][];

const CLAMP_RADIUS = 15.9;

export interface BarShape {
  half: HalfBar;
  radius: number;
  /** Where it gets thinner, from the stem */
  taper: [from: number, to: number];
  bare: keyof Materials;
}

export interface TapeShape {
  /** Length without tape, from the stem */
  from: number;
  radius: number;
  turns: number;
  /** Height of the edges of the turns, 1: thick tape */
  relief?: number;
  material: keyof Materials;
  plug: keyof Materials;
}

export const barPath = (
  bar: THREE.Vector3,
  half: HalfBar,
  side: number,
): THREE.Vector3[] =>
  curve(
    half.map(([x, y, z]) => bar.clone().add(v3(x, y, side * z))),
    320,
  );

const ACROSS = { ref: v3(1), sides: 40 };

/** Bare bar */
export function addBar(
  group: THREE.Group,
  m: Materials,
  bar: THREE.Vector3,
  { half, radius, taper, bare }: BarShape,
): void {
  for (const side of [1, -1]) {
    const path = barPath(bar, half, side);
    const length = path[0].distanceTo(path[1]) * (path.length - 1);
    addMesh(
      group,
      sweep(
        path,
        (t) => {
          const thin = THREE.MathUtils.smoothstep(t * length, ...taper);
          const r = THREE.MathUtils.lerp(CLAMP_RADIUS, radius, thin);
          return [r, r];
        },
        ACROSS,
      ),
      m[bare],
    );
  }
}

/** Overlapping turns, whose edges catch the light, with a few wrinkles */
export function addTape(
  group: THREE.Group,
  m: Materials,
  bar: THREE.Vector3,
  half: HalfBar,
  { from, radius, turns, relief = 1, material, plug }: TapeShape,
): void {
  for (const side of [1, -1]) {
    const path = barPath(bar, half, side);
    const start = Math.round(from / path[0].distanceTo(path[1]));
    addMesh(
      group,
      sweep(
        path.slice(start),
        (t, a) => {
          const phase = t * turns + (side * a) / (2 * Math.PI);
          const turn = phase - Math.floor(phase);
          const edge = Math.max(0, turn - 0.88) / 0.12;
          const wrinkle =
            Math.sin(5 * a + 61 * t) * Math.sin(3 * a - 173 * t) +
            0.6 * Math.sin(9 * a + 240 * t);
          const r =
            radius -
            0.8 * relief +
            relief * (turn - edge ** 2) +
            0.12 * relief * wrinkle;
          return [r, r];
        },
        ACROSS,
      ),
      m[material],
    );
    const [before, first] = [path[start + 1], path[start]];
    const band = lathe(
      [
        [0, -7],
        [radius + 0.1, -7],
        [radius + 0.5, -6.4],
        [radius + 0.5, 6.4],
        [radius + 0.1, 7],
        [0, 7],
      ],
      36,
    );
    addMesh(
      group,
      aligned(band, first.clone(), first.clone().sub(before).normalize()),
      m[material],
    );
    const [last, end] = path.slice(-2);
    const cap = lathe(
      [
        [radius + 0.6, -1.5],
        [radius + 0.6, 0.8],
        [radius - 1, 2.6],
        [radius - 3, 3.2],
        [0, 3.2],
      ],
      36,
    );
    addMesh(
      group,
      aligned(cap, end, end.clone().sub(last).normalize()),
      m[plug],
    );
  }
}

/** White logos all over a tape, two on each turn, as one mesh */
export function printTape(
  group: THREE.Group,
  bar: THREE.Vector3,
  half: HalfBar,
  drawing: Drawing,
  {
    from,
    radius,
    height,
    pitch,
  }: { from: number; radius: number; height: number; pitch: number },
): void {
  // Never quite on the same side as two prints before
  const turn = Math.PI + 0.3;
  for (const side of [1, -1]) {
    const path = barPath(bar, half, side);
    const step = path[0].distanceTo(path[1]);
    const prints: THREE.Mesh[] = [];
    for (let s = from; s < step * (path.length - 1) - height; s += pitch / 2) {
      const start = prints.length * turn;
      prints.push(
        artwork(
          drawing,
          (x, y) => {
            // Along the edge of the tape, which goes forward on each turn
            const d = (s + y + (x * pitch) / (2 * Math.PI * radius)) / step;
            const i = Math.min(Math.max(Math.floor(d), 0), path.length - 2);
            const axis = path[i].clone().lerp(path[i + 1], d - i);
            const dir = path[i + 1].clone().sub(path[i]).normalize();
            const u = v3(-dir.y, dir.x);
            if (u.lengthSq() < 1e-6) u.set(1, 0, 0);
            const n = u.normalize().clone().cross(dir);
            const a = start - (side * x) / radius;
            return axis
              .addScaledVector(u, radius * Math.cos(a))
              .addScaledVector(n, side * radius * Math.sin(a));
          },
          height,
        ),
      );
    }
    const [{ material }] = prints;
    const geometry = mergeGeometries(prints.map((print) => print.geometry));
    for (const print of prints) print.geometry.dispose();
    addMesh(group, geometry, material as THREE.Material);
  }
}
