import * as THREE from "three";
import type { BikeGeometry } from "../../geometry.ts";
import type { Materials } from "../materials.ts";
import { type Tube, toGeometry } from "../road/blend.ts";
import type { Skins } from "../road/skins.ts";
import { addSocketHead, at, v3 } from "../shapes.ts";
import { addAxle } from "../track/frame.ts";
import { addSeatClamp, addShell, addTrackEnds } from "../track-parts.ts";
import { addMesh, aligned, lathe, mergeMeshes } from "../tubes.ts";
import { Printer } from "./printer.ts";
import { type MetalShape, metalTubes } from "./skins.ts";

/** Half width of the fork inside, and thickness of its tips */
const FORK_INSIDE = 50;
const FORK_TIP = 10;

export type MetalTubes = ReturnType<typeof metalTubes>;

export interface FrameParts {
  shape: MetalShape;
  /** Of the seatpost */
  post: number;
  headset: (group: THREE.Group, g: BikeGeometry, m: Materials) => void;
  /** Bolts for the bottle cages, from the bottom bracket */
  bolts: { seat: number[]; down: number[]; material: keyof Materials };
  marks: (frame: Printer, fork: Printer, tubes: MetalTubes) => void;
  /** Anything else */
  more?: (group: THREE.Group, tubes: MetalTubes) => void;
}

/**
 * Frame, fork and headset. The rear axle, at the origin, is at the rear of the
 * track ends; it can go forward by the travel, in mm.
 */
export function createMetalFrame(
  materials: Materials,
  g: BikeGeometry,
  { frame, fork }: Skins,
  travel: number,
  parts: FrameParts,
): THREE.Group {
  const { shape, post, bolts } = parts;
  const group = new THREE.Group();
  const [frameSkin, forkSkin] = [frame, fork].map(toGeometry);
  addMesh(group, frameSkin, materials.paint);
  addMesh(group, forkSkin, materials.paint);
  const tubes = metalTubes(shape, g, travel);
  parts.marks(
    new Printer(group, frameSkin),
    new Printer(group, forkSkin),
    tubes,
  );

  const details = new THREE.Group();
  if (shape.trackEnd.insert) {
    addTrackEnds(details, travel, materials, {
      puller: false,
      plates: "silver",
    });
  }
  addShell(details, g, shape.shell, materials);
  addSeatClamp(details, g, post, materials);
  parts.headset(details, g, materials);
  addAxle(details, at(g.f), FORK_INSIDE, FORK_TIP, materials);
  const add = (tube: Tube, d: number, angle: number) => {
    if (d > tube.length - 90) return;
    const { axis, out } = tube.point(d / tube.length, angle);
    const dir = out.clone().normalize();
    addBolt(details, axis.add(out), dir, [
      materials[bolts.material],
      materials.black,
    ]);
  };
  for (const d of bolts.seat) add(tubes.seat, d, -Math.PI / 2);
  for (const d of bolts.down) add(tubes.down, d, Math.PI / 2);
  parts.more?.(details, tubes);
  group.add(mergeMeshes(details));
  return group;
}

function addBolt(
  group: THREE.Group,
  p: THREE.Vector3,
  dir: THREE.Vector3,
  materials: [THREE.Material, THREE.Material],
): void {
  const washer = lathe(
    [
      [0, -1.5],
      [5, -1.5],
      [5, 0.8],
      [4.6, 1.2],
      [0, 1.2],
    ],
    24,
  );
  addMesh(group, aligned(washer, p, dir), materials[0]);
  addSocketHead(
    group,
    p.clone().addScaledVector(dir, 1.6),
    dir,
    [3.9, 2.6],
    materials,
  );
}

/** Cap above the head tube, for a headset inside of it; [radius, height] */
export function addHeadsetCap(
  group: THREE.Group,
  g: BikeGeometry,
  { black, anodized }: Materials,
  profile: [number, number][],
): void {
  const up = v3(-g.steerAxis.x, -g.steerAxis.y);
  const top = profile[profile.length - 1][1];
  addMesh(
    group,
    aligned(lathe([[0, 0], ...profile, [0, top]], 48), at(g.s), up),
    anodized,
  );
  const joint: [number, number][] = [
    [0, -0.6],
    [22.8, -0.6],
    [22.8, 0.6],
    [0, 0.6],
  ];
  addMesh(group, aligned(lathe(joint, 48), at(g.c), up), black);
}
