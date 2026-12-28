import * as THREE from "three";
import type { BikeGeometry } from "../../geometry.ts";
import type { Materials } from "../materials.ts";
import { type HalfBar, addBar, addGrips } from "../metal/bars.ts";
import {
  type LeverShape,
  addClip,
  addLevers,
  addRimBrakes,
  rearPads,
} from "../metal/brakes.ts";
import { addCrown } from "../metal/crown.ts";
import { type MetalTubes, createMetalFrame } from "../metal/frame.ts";
import { addCups } from "../metal/headset.ts";
import { addTrackHousings } from "../metal/housings.ts";
import type { TrackModel } from "../metal/model.ts";
import {
  type PostShape,
  type SaddleShape,
  clampPosition,
  createMetalSaddle,
  createPost,
} from "../metal/seat.ts";
import { metalTubes } from "../metal/skins.ts";
import { type StemShape, createStem, tapered } from "../metal/stem.ts";
import { disc, v3 } from "../shapes.ts";
import { SLOT_BEHIND } from "../track-ends.ts";
import { TRACK_BRAKE_RIM } from "../track/wheel.ts";
import { addMesh, line, mergeMeshes, sweep } from "../tubes.ts";
import { BADGE, BRAND, NAME, SADDLE_BRAND, TIRES, TUBES } from "./artwork.ts";
import { FORK, STEAMROLLER } from "./shape.ts";

const POST: PostShape = {
  radius: 13.6,
  height: 695,
  least: 95,
  setback: 2,
  head: [
    [-22, -2],
    [-22, -8],
    [-12, -17],
    [12, -17],
    [22, -8],
    [22, -2],
  ],
  top: -12,
  bolts: [
    { x: -17, from: 9, to: -20 },
    { x: 17, from: 9, to: -20 },
  ],
  material: "crank",
  bolt: "polished",
};

const SADDLE: SaddleShape = {
  top: [
    [-110, 54],
    [-102, 60],
    [-85, 58],
    [-50, 52],
    [0, 50],
    [80, 52],
    [120, 49],
    [145, 40],
    [158, 26],
  ],
  bottom: [
    [-110, 40],
    [-85, 25],
    [-40, 14],
    [-5, 15],
    [20, 22],
    [60, 29],
    [100, 29],
    [158, 21],
  ],
  width: [
    [-110, 52],
    [-90, 70],
    [-60, 72],
    [-25, 52],
    [10, 32],
    [60, 23],
    [115, 20],
    [158, 16],
  ],
  rail: "anodized",
  marks: (saddle) => {
    saddle.both(SADDLE_BRAND, v3(24, 32), v3(0.995, 0.1), [11, 32]);
  },
};

const STEM: StemShape = {
  length: 115,
  lean: -5.5,
  base: 47,
  half: 21,
  radius: 17.8,
  extension: tapered([15, 14.4], [16.4, 16.4], 13),
  face: 21,
  bolts: [21, 14],
  bolt: "polished",
};

/** Bent backwards, and a bit upwards */
const BAR: HalfBar = [
  [0, 0, 0],
  [0, 0, 42],
  [2, 3, 78],
  [-2, 8, 122],
  [-20, 8, 165],
  [-56, 5, 210],
  [-122, 0, 288],
];
const LEVERS: LeverShape = { z: 150, drop: 42 };
const COCKPIT = { stem: STEM, bar: BAR, levers: LEVERS, post: POST.radius };

/** Middle of the track ends */
const middle = (travel: number) => ({ x: travel / 2, y: 0 });

/** Brakes, and their housings: the rear one is above the top tube */
function addBrakes(
  group: THREE.Group,
  m: Materials,
  g: BikeGeometry,
  tubes: MetalTubes,
  travel: number,
): void {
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
  addTrackHousings(group, m, g, tubes, brakes, COCKPIT, {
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
          spacers: STEM.base,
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
        addBrakes(group, m, g, tubes, travel);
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
  rearPads: (m, g, travel, axle) =>
    rearPads(
      m,
      g,
      metalTubes(STEAMROLLER, g, travel).seatStays,
      middle(travel),
      TRACK_BRAKE_RIM,
      { x: axle, y: 0 },
    ),
  seatpost: (m, p, g) => createPost(m, p, g, POST),
  cockpit: (m, g) => {
    const { stem, bar } = createStem(m, g, STEM);
    const parts = new THREE.Group();
    addBar(parts, m, bar, {
      half: BAR,
      radius: 11.1,
      taper: [46, 90],
      bare: "polished",
    });
    addGrips(parts, m, bar, BAR, { length: 124, radius: 15.6, rings: 0 });
    addLevers(parts, m, bar, BAR, LEVERS);
    return new THREE.Group().add(stem, mergeMeshes(parts));
  },
  saddle: (m) => createMetalSaddle(m, SADDLE),
  saddlePosition: (p, g) => clampPosition(p, g, POST),
};
