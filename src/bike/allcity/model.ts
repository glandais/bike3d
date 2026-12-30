import * as THREE from "three";
import { type Cockpit } from "../../cockpit.ts";
import type { BikeGeometry } from "../../geometry.ts";
import { addZipTie } from "../housings.ts";
import { addRimBrakes, rearPads } from "../metal/brakes.ts";
import { addCrown } from "../metal/crown.ts";
import { bladePoint } from "../metal/forks.ts";
import { createMetalFrame } from "../metal/frame.ts";
import { addCups } from "../metal/headset.ts";
import { addTrackHousings } from "../metal/housings.ts";
import type { TrackModel } from "../metal/model.ts";
import { metalTubes } from "../metal/skins.ts";
import type { CockpitParts } from "../cockpit-parts.ts";
import { createTrackCockpit, trackLevers } from "../track-cockpit.ts";
import { TRACK_BRAKE_RIM } from "../track/wheel.ts";
import { mergeMeshes } from "../tubes.ts";
import { BADGE, TUBES, panels } from "./artwork.ts";
import { BIG_BLOCK, FORK } from "./shape.ts";
import { POST, STEM } from "./parts.ts";

type Pair = [number, number];

/** Middle of the track ends */
const middle = (travel: number) => ({ x: travel / 2, y: 0 });

function addBrakes(
  group: THREE.Group,
  m: Parameters<TrackModel["frame"]>[0],
  g: BikeGeometry,
  travel: number,
  cockpit: Cockpit,
  parts: CockpitParts,
): void {
  const tubes = metalTubes(BIG_BLOCK, g, travel);
  const brakes = addRimBrakes(
    group,
    m,
    g,
    FORK,
    tubes.seatStays,
    middle(travel),
    TRACK_BRAKE_RIM,
    true,
  );

  const end = tubes.top.length;
  const ties = [0.13, 0.42, 0.72].map((part) => part * end);
  const levered = {
    ...trackLevers(g, cockpit, parts, STEM.base),
    post: POST.radius,
  };
  addTrackHousings(group, m, g, tubes, brakes, levered, {
    angle: -Math.PI / 2,
    from: ties[0],
    to: ties[2],
  });
  for (const d of ties) addZipTie(group, m, tubes.top, d, -Math.PI / 2);
}

/** All-City Big Block of 2021, black on black */
export const BIG_BLOCK_MODEL: TrackModel = {
  finish: { metalness: 0.35, roughness: 0.28 },
  frame: (m, g, skins, travel) =>
    createMetalFrame(m, g, skins, travel, {
      shape: BIG_BLOCK,
      forkTip: 6,
      post: POST.radius,
      headset: (group) =>
        addCups(group, g, m, {
          radius: 21.6,
          height: 14,
          text: "CANE CREEK",
        }),
      bolts: { seat: [145, 209], down: [], material: "polished" },
      beads: { shape: { size: [2, 0.8], pitch: 2.4 } },
      puller: 40,
      marks: (
        frame,
        fork,
        { head, seat, down, top, chainStays, seatStays },
      ) => {
        frame.around(BADGE, head, 0.5 * head.length, Math.PI / 2, [61, 38], -1);
        for (const [tube, from, to, height, edges, brand] of [
          [top, 0.24, 0.85, 30, [0.5, -0.5]],
          [down, 0.32, 0.92, 33, [0.8, 0.8], [0.26, 0.64]],
          [seat, 0.52, 0.86, 30, [0, 0.3]],
          [chainStays[0], 0.28, 0.66, 23, [0.6, -0.6]],
          [seatStays[0], 0.24, 0.62, 16, [0.6, 0.6]],
        ] as [typeof top, number, number, number, Pair, Pair?][]) {
          const length = (to - from) * tube.length;
          const [right, left] = panels(length / height, edges, brand);
          const ends: Pair = [from * tube.length, to * tube.length];
          frame.sides(right, tube, ends, height, { other: left });
        }
        // On the panels
        const place = Math.min(425, seat.length - 85);
        frame.around(TUBES, seat, place, -Math.PI / 2, [35, 31], 1);

        const blade = bladePoint(g, FORK, 1);
        const flat = (d: number) => blade.at(d).setZ(0);
        const dir = flat(225).sub(flat(95)).normalize();
        const [right, left] = panels(130 / 29, [0.4, -0.4]);
        fork.both(right, flat(160), dir, [29, 130], "turned", { other: left });
      },
      more: (group) =>
        addCrown(group, g, m, FORK, { length: 20, point: 20, corners: 5 }),
    }),
  cables: (m, g, travel, cockpit, parts) => {
    const group = new THREE.Group();
    addBrakes(group, m, g, travel, cockpit, parts);
    return mergeMeshes(group);
  },
  rearPads: (m, g, travel, axle) =>
    rearPads(
      m,
      g,
      metalTubes(BIG_BLOCK, g, travel).seatStays,
      middle(travel),
      TRACK_BRAKE_RIM,
      { x: axle, y: 0 },
    ),
  cockpit: (m, g, cockpit, parts) =>
    createTrackCockpit(m, g, cockpit, parts, STEM.base, true),
};
