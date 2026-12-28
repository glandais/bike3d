import * as THREE from "three";
import { along, type BikeGeometry } from "../../geometry.ts";
import { decal } from "../decals.ts";
import type { Materials } from "../materials.ts";
import { at, v3 } from "../shapes.ts";
import { addMesh, aligned, lathe } from "../tubes.ts";

/** Headset with cups outside of the head tube */
export function addCups(
  group: THREE.Group,
  g: BikeGeometry,
  { anodized }: Materials,
  {
    radius,
    height,
    text,
  }: {
    radius: number;
    /** Of the upper cup */
    height: number;
    text?: string;
  },
): void {
  const up = v3(-g.steerAxis.x, -g.steerAxis.y);
  const cup = (h: number): [number, number][] => [
    [0, 0],
    [radius - 2.4, 0],
    [radius - 1.6, 0.8],
    [radius - 1.2, 0.28 * h],
    [radius, 0.36 * h],
    [radius, 0.8 * h],
    [radius - 0.8, 0.88 * h],
    [radius - 1.4, h],
    [0, h],
  ];
  const lower = at(g.h).distanceTo(at(g.c));
  addMesh(group, aligned(lathe(cup(height), 56), at(g.s), up), anodized);
  if (lower > 3) {
    const down = up.clone().negate();
    addMesh(group, aligned(lathe(cup(lower), 56), at(g.h), down), anodized);
  }
  if (!text) return;
  // On both sides of each cup
  const ahead = v3(g.steerNormal.x, g.steerNormal.y);
  for (const d of [0.58 * height, -g.headTubeLength - 0.58 * lower]) {
    const middle = at(along(g.s, g.steerAxis, -d));
    for (const side of [1, -1]) {
      const label = decal(
        text,
        (x, y) => {
          const a = x / (radius + 0.15);
          return middle
            .clone()
            .addScaledVector(up, y)
            .addScaledVector(ahead, side * (radius + 0.15) * Math.sin(a))
            .add(v3(0, 0, side * (radius + 0.15) * Math.cos(a)));
        },
        { height: 0.34 * height, color: "#dcdddf" },
      );
      group.add(label);
    }
  }
}
