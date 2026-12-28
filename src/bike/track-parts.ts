import * as THREE from "three";
import { along, type BikeGeometry } from "../geometry.ts";
import type { Materials } from "./materials.ts";
import { barrel, box, carve, melt, sculpt } from "./sculpt.ts";
import { addSocketHead, at, disc, v3 } from "./shapes.ts";
import { PLATE, SLOT, SLOT_BEHIND } from "./track-ends.ts";
import {
  addMesh,
  aligned,
  circle,
  lathe,
  line,
  mergeMeshes,
  plate,
  rounded,
  sweep,
} from "./tubes.ts";

/* Metal parts of the frames of the real track bikes */

/** Both faces of the steel plates, where the nuts are */
export const PLATE_Z: [number, number] = [59, 64];

/** Rotation which puts y along a direction of the side view, z stays */
const leaning = ({ x, y }: { x: number; y: number }) => Math.atan2(-x, y);

/** Screwed steel plates around the slots, in the carbon ends of the stays */
export function addTrackEnds(
  group: THREE.Group,
  travel: number,
  materials: Materials,
  /** puller: how far its screw goes beyond the plate, 0: none */
  { puller = 26, plates = "steel" as keyof Materials } = {},
): void {
  const { steel, polished, black } = materials;
  const open = -SLOT_BEHIND;
  const front = travel + SLOT;
  const insert = rounded([
    [open - 0.6, SLOT, 0.6],
    [open - 0.6, PLATE, 0.8],
    [front - 5, PLATE, 0.1],
    [front + 9, PLATE, 13],
    [front + 9, -PLATE, 13],
    [front - 5, -PLATE, 0.1],
    [open - 0.6, -PLATE, 0.8],
    [open - 0.6, -SLOT, 0.6],
    [front, -SLOT, SLOT],
    [front, SLOT, SLOT],
  ]);
  const screws = [open + 9.5, Math.max(open + 20, front - 8)].flatMap((x) => [
    [x, 9.7],
    [x, -9.7],
  ]);
  for (const [x, y] of screws) insert.holes.push(circle(x, y, 2.5));
  for (const side of [1, -1]) {
    const [z0, z1] = PLATE_Z.map((z) => side * z).sort((a, b) => a - b);
    addMesh(group, plate(insert, z0, z1, 0.35, 12), materials[plates]);
    for (const [x, y] of screws) {
      addSocketHead(
        group,
        v3(x, y, side * (PLATE_Z[1] - 0.7)),
        v3(0, 0, side),
        [2.3, 0.6],
        [polished, black],
      );
    }
    if (!puller) continue;
    // Its screw pulls the axle, through the front of the plate
    const z = (side * (PLATE_Z[0] + PLATE_Z[1])) / 2;
    addMesh(
      group,
      sweep(line(v3(3, 0, z), v3(front + puller, 0, z)), 1.9),
      steel,
    );
    addMesh(
      group,
      aligned(
        lathe([
          [0, 0],
          [3.7, 0],
          [4.1, 0.4],
          [4.1, 4.6],
          [3.7, 5],
          [2, 5],
          [2, 3],
          [0, 3],
        ]),
        v3(front + puller - 1, 0, z),
        v3(1),
      ),
      polished,
    );
  }
}

/** Aluminium sleeve in the bottom bracket shell, and its bearings */
export function addShell(
  group: THREE.Group,
  g: BikeGeometry,
  radius: number,
  { silver, black }: Materials,
): void {
  for (const side of [1, -1]) {
    for (const [r, z0, z1, material] of [
      [radius - 2, 30, 34.8, silver],
      [radius - 5, 32, 37.6, black],
    ] as const) {
      const ring = disc(r, z0, z1, { hole: 11, chamfer: 0.6 });
      if (side < 0) ring.rotateY(Math.PI);
      const mesh = addMesh(group, ring, material);
      mesh.position.copy(at(g.bb));
    }
  }
}

/** Collar around the seatpost, tightened by a bolt behind it */
export function addSeatClamp(
  group: THREE.Group,
  g: BikeGeometry,
  postRadius: number,
  { black, polished, anodized }: Materials,
): void {
  const ear = -26.5;
  const collar = carve(
    0.6,
    melt(
      5,
      barrel([0, -5.4, 0], [0, 5.4, 0], 20.4, 1.2),
      barrel([ear, 0, -10.5], [ear, 0, 10.5], 6.4, 1.2),
      box([-19, 0, 0], [6, 5, 9], 2),
    ),
    barrel([0, -20, 0], [0, 20, 0], postRadius + 0.1, 0.1),
    box([-30, 0, 0], [16, 20, 0.8], 0.1),
  );
  const clamp = new THREE.Group();
  addMesh(clamp, sculpt(collar, [-36, -9, -24, 24, 9, 24], 0.9), anodized);
  for (const side of [1, -1]) {
    addSocketHead(
      clamp,
      v3(ear, 0, side * 10),
      v3(0, 0, side),
      [4.2, 1.2],
      [polished, black],
    );
  }
  clamp.position.copy(at(along(g.j, g.seatAxis, -1)));
  clamp.rotation.z = leaning(g.seatAxis);
  group.add(mergeMeshes(clamp));
}
