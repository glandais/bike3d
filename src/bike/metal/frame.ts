import * as THREE from "three";
import { along, type BikeGeometry } from "../../geometry.ts";
import type { Materials } from "../materials.ts";
import { type Tube, toGeometry } from "../road/blend.ts";
import type { Skins } from "../road/skins.ts";
import { addSocketHead, at, v3 } from "../shapes.ts";
import { addAxle } from "../track/frame.ts";
import { addSeatClamp, addShell, addTrackEnds } from "../track-parts.ts";
import { addMesh, aligned, lathe, mergeMeshes } from "../tubes.ts";
import { type BeadShape, addBead, addRing } from "./beads.ts";
import { Printer } from "./printer.ts";
import { INSIDE, type MetalShape, metalTubes, wholeStays } from "./skins.ts";

/** Half width of the fork inside, and usual thickness of its tips */
const FORK_INSIDE = 50;
const FORK_TIP = 9.3;

export type MetalTubes = ReturnType<typeof metalTubes>;

export interface FrameParts {
  shape: MetalShape;
  /** Of the seatpost */
  post: number;
  headset: (group: THREE.Group, g: BikeGeometry, m: Materials) => void;
  /** Bolts for the bottle cages, from the bottom bracket */
  bolts: { seat: number[]; down: number[]; material: keyof Materials };
  /** Visible weld beads, and the ones around the stays at the track ends */
  beads?: { shape: BeadShape; ends?: [chain: number, seat: number] };
  /** Hole for a brake in the crown: how far it is below, and ahead */
  brakeHole?: [below: number, ahead: number];
  /** Length of the screws which pull the axle, ahead of the steel plates */
  puller?: number;
  /** Thickness of the tips of the fork, when it is not the usual one */
  forkTip?: number;
  /** Instead of the front one with its track nuts */
  axles?: (group: THREE.Group) => void;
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
  if (shape.trackEnd?.insert) {
    addTrackEnds(details, travel, materials, {
      puller: parts.puller ?? 0,
      plates: "brushed",
    });
  }
  addShell(details, g, shape.shell, materials);
  addSeatClamp(details, g, post, materials);
  parts.headset(details, g, materials);
  if (parts.axles) parts.axles(details);
  else {
    const { forkTip = FORK_TIP } = parts;
    addAxle(details, at(g.f), FORK_INSIDE, forkTip, materials);
  }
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
  if (parts.beads) addBeads(details, g, travel, materials, parts, tubes);
  if (parts.brakeHole) {
    const [below, ahead] = parts.brakeHole;
    addSocketHead(
      details,
      at(along(along(g.c, g.steerAxis, below), g.steerNormal, ahead)),
      v3(g.steerNormal.x, g.steerNormal.y),
      [4.6, 0.6],
      [materials.black, materials.pit],
    );
  }
  parts.more?.(details, tubes);
  group.add(mergeMeshes(details));
  return group;
}

function addBeads(
  group: THREE.Group,
  g: BikeGeometry,
  travel: number,
  { paint }: Materials,
  { shape, beads }: FrameParts,
  { head, seat, top, down, shell, chainStays, seatStays }: MetalTubes,
): void {
  const { shape: bead, ends } = beads!;
  for (const [tube, other, end] of [
    [top, head, 1],
    [top, seat, 0],
    [down, head, 1],
    [down, shell, 0],
    [seat, shell, 0],
    ...chainStays.map((stay) => [stay, shell, 1] as const),
    ...seatStays.map((stay) => [stay, seat, 1] as const),
  ] as const) {
    addBead(group, paint, tube, other, end, bead);
  }
  if (!ends) return;
  const whole = wholeStays(shape, g, travel);
  for (const [stays, d] of [
    [whole.chainStays, ends[0]],
    [whole.seatStays, ends[1]],
  ] as const) {
    for (const stay of stays) addRing(group, paint, stay, INSIDE + d, bead);
  }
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
  /** Radius of the joint above the fork */
  joint = 22.6,
): void {
  const up = v3(-g.steerAxis.x, -g.steerAxis.y);
  const top = profile[profile.length - 1][1];
  addMesh(
    group,
    aligned(lathe([[0, 0], ...profile, [0, top]], 48), at(g.s), up),
    anodized,
  );
  const ring: [number, number][] = [
    [0, -0.6],
    [joint, -0.6],
    [joint, 0.6],
    [0, 0.6],
  ];
  addMesh(group, aligned(lathe(ring, 48), at(g.c), up), black);
}
