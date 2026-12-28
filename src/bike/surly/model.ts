import * as THREE from "three";
import { along, type BikeGeometry } from "../../geometry.ts";
import type { Materials } from "../materials.ts";
import { type HalfBar, addBar, addGrips } from "../metal/bars.ts";
import {
  type LeverShape,
  addClip,
  addHousing,
  addLevers,
  addRimBrakes,
  leverCable,
  rearPads,
} from "../metal/brakes.ts";
import { addCrown } from "../metal/crown.ts";
import { type MetalTubes, createMetalFrame } from "../metal/frame.ts";
import { addCups } from "../metal/headset.ts";
import type { TrackModel } from "../metal/model.ts";
import {
  type PostShape,
  type SaddleShape,
  clampPosition,
  createMetalSaddle,
  createPost,
} from "../metal/seat.ts";
import { metalTubes } from "../metal/skins.ts";
import { type StemShape, createStem, stemBar, tapered } from "../metal/stem.ts";
import { at, disc, v3 } from "../shapes.ts";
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
const LEVERS: LeverShape = { z: 150, reach: 88, drop: 42, blade: "crank" };

/** Middle of the track ends */
const middle = (travel: number) => ({ x: travel / 2, y: 0 });

/** Brakes, and their housings: the rear one is above the top tube */
function addBrakes(
  group: THREE.Group,
  m: Materials,
  g: BikeGeometry,
  { top, seatStays }: MetalTubes,
  travel: number,
): void {
  const { front, rear } = addRimBrakes(
    group,
    m,
    g,
    FORK,
    seatStays,
    middle(travel),
    TRACK_BRAKE_RIM,
    true,
  );
  const bar = stemBar(g, STEM);
  const [right, left] = [1, -1].map((side) =>
    leverCable(BAR, bar, LEVERS, side),
  );
  addHousing(group, m, [
    left,
    bar.clone().add(v3(42, -14, -80)),
    bar.clone().add(v3(48, -74, -42)),
    front.cable.clone().add(v3(34, 88, -26)),
    front.cable.clone().addScaledVector(front.entry, 30),
    front.cable,
  ]);
  const over = (d: number) => {
    const { axis, out } = top.point(d / top.length, Math.PI / 2);
    return axis.add(out).addScaledVector(out, 2.6 / out.length());
  };
  const end = top.length;
  addHousing(group, m, [
    right,
    bar.clone().add(v3(40, -14, 84)),
    bar.clone().add(v3(20, -62, 44)),
    at(along(g.s, g.steerAxis, 8)).add(v3(0, 0, 27)),
    over(end - 78),
    over(0.6 * end),
    over(0.3 * end),
    over(66).add(v3(0, 0, 4)),
    at(along(g.j, g.seatAxis, -15)).add(v3(-6, 0, 24)),
    rear.cable.clone().add(v3(24, 62, 4)),
    rear.cable,
  ]);
  for (const part of [0.17, 0.5, 0.86]) {
    addClip(group, m, top, part * end, Math.PI / 2);
  }
}

/** Surly Steamroller of 2018, yellow with black markings */
export const STEAMROLLER_MODEL: TrackModel = {
  finish: { metalness: 0.08, roughness: 0.34 },
  frame: (m, g, skins, travel) =>
    createMetalFrame(m, g, skins, travel, {
      shape: STEAMROLLER,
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
