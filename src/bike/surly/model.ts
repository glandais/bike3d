import * as THREE from "three";
import { type Cockpit } from "../../cockpit.ts";
import type { BikeGeometry } from "../../geometry.ts";
import type { Materials } from "../materials.ts";
import { addClip, addRimBrakes, rearPads } from "../metal/brakes.ts";
import { addCrown } from "../metal/crown.ts";
import { createMetalFrame } from "../metal/frame.ts";
import { addCups } from "../metal/headset.ts";
import { addTrackHousings } from "../metal/housings.ts";
import type { TrackModel } from "../metal/model.ts";
import { metalTubes } from "../metal/skins.ts";
import type { CockpitParts } from "../cockpit-parts.ts";
import { createTrackCockpit, trackLevers } from "../track-cockpit.ts";
import { disc } from "../shapes.ts";
import { SLOT_BEHIND } from "../track-ends.ts";
import { TRACK_BRAKE_RIM } from "../track/wheel.ts";
import { addMesh, line, mergeMeshes, sweep } from "../tubes.ts";
import { BADGE, BRAND, NAME, TIRES, TUBES } from "./artwork.ts";
import { FORK, STEAMROLLER } from "./shape.ts";
import { POST, STEM } from "./parts.ts";

/** Middle of the track ends */
const middle = (travel: number) => ({ x: travel / 2, y: 0 });

/** Brakes, and their housings: the rear one is above the top tube */
function addBrakes(
  group: THREE.Group,
  m: Materials,
  g: BikeGeometry,
  travel: number,
  cockpit: Cockpit,
  parts: CockpitParts,
): void {
  const tubes = metalTubes(STEAMROLLER, g, travel);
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
  const clips = [0.17, 0.5, 0.86].map((part) => part * end);
  const levered = {
    ...trackLevers(g, cockpit, parts, STEM.base),
    post: POST.radius,
  };
  addTrackHousings(group, m, g, tubes, brakes, levered, {
    angle: Math.PI / 2,
    from: clips[0],
    to: clips[2],
  });
  for (const d of clips) addClip(group, m, tubes.top, d, Math.PI / 2);
}

/** Surly Steamroller of 2018, yellow with black markings */
export const STEAMROLLER_MODEL: TrackModel = {
  finish: { metalness: 0.08, roughness: 0.34 },
  trackEnd: 5.9,
  frame: (m, g, skins, travel) =>
    createMetalFrame(m, g, skins, travel, {
      shape: STEAMROLLER,
      forkTip: 6,
      post: POST.radius,
      headset: (group) =>
        addCups(group, g, m, {
          radius: 21.4,
          height: 14,
          text: "CANE CREEK",
        }),
      bolts: { seat: [130, 194], down: [], material: "polished" },
      marks: (frame, _, { head, down, top, chainStays }) => {
        frame.sides(BRAND, down, [340, 500], 30);
        frame.sides(NAME, top, [385, 460], 16, { above: 1.5 });
        frame.sides(TIRES, chainStays[0], [120, 217], 14.5);
        frame.around(BADGE, head, 0.5 * head.length, Math.PI / 2, [45, 38], -1);
        frame.around(TUBES, down, 62, Math.PI / 2, [31, 34], 1);
      },
      more: (group, tubes) => {
        addCrown(group, g, m, FORK, { length: 12, point: 17, corners: 3 });
        // Bridge behind the bottom bracket
        const [right, left] = tubes.chainStays.map(
          (stay) => stay.point(1 - 46 / stay.length, 0).axis,
        );
        addMesh(group, sweep(line(right, left), 7, { sides: 28 }), m.paint);
        // Eyelets above the open end of the track ends
        for (const side of [1, -1]) {
          const eyelet = disc(5, 59.2, 63.8, { hole: 2.5, chamfer: 0.5 });
          if (side < 0) eyelet.rotateY(Math.PI);
          addMesh(group, eyelet, m.paint).position.set(4 - SLOT_BEHIND, 19, 0);
        }
      },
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
      metalTubes(STEAMROLLER, g, travel).seatStays,
      middle(travel),
      TRACK_BRAKE_RIM,
      { x: axle, y: 0 },
    ),
  cockpit: (m, g, cockpit, parts) =>
    createTrackCockpit(m, g, cockpit, parts, STEM.base, true),
};
