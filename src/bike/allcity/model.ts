import * as THREE from "three";
import { type Cockpit, COCKPITS, DROP_SIZES } from "../../cockpit.ts";
import type { BikeGeometry } from "../../geometry.ts";
import { barFit } from "../bar-fit.ts";
import { addZipTie, tapeEnd } from "../housings.ts";
import { type HalfBar, addBar, addGrips } from "../metal/bars.ts";
import {
  type LeverShape,
  addLevers,
  addRimBrakes,
  leverCable,
  rearPads,
} from "../metal/brakes.ts";
import { addCrown } from "../metal/crown.ts";
import { bladePoint } from "../metal/forks.ts";
import { createMetalFrame } from "../metal/frame.ts";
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
import {
  type StemShape,
  createStem,
  fitStem,
  stemBar,
  tapered,
} from "../metal/stem.ts";
import { CUSTOM_BAR, createHandlebar, fitBar } from "../road/cockpit.ts";
import { CUSTOM_HOOD } from "../road/hoods.ts";
import { v3 } from "../shapes.ts";
import { TRACK_BRAKE_RIM } from "../track/wheel.ts";
import { mergeMeshes } from "../tubes.ts";
import { BADGE, SHIELD, TUBES, panels } from "./artwork.ts";
import { BIG_BLOCK, FORK } from "./shape.ts";

type Pair = [number, number];

const POST: PostShape = {
  radius: 13.6,
  setback: 0,
  head: [
    [-20, -2],
    [-20, -8],
    [-11, -18],
    [11, -18],
    [20, -8],
    [20, -2],
  ],
  top: -13,
  bolts: [
    { x: -19, from: 7, to: -12 },
    { x: 20, from: 7, to: -11 },
  ],
  material: "crank",
  bolt: "polished",
};

const SADDLE: SaddleShape = {
  top: [
    [-122, 50],
    [-112, 60],
    [-70, 53],
    [-20, 50],
    [60, 52],
    [110, 50],
    [140, 40],
    [153, 24],
  ],
  bottom: [
    [-122, 46],
    [-100, 38],
    [-60, 17],
    [-38, 6],
    [-10, 8],
    [30, 22],
    [80, 29],
    [108, 23],
    [153, 20],
  ],
  width: [
    [-122, 52],
    [-100, 70],
    [-70, 71],
    [-35, 52],
    [0, 33],
    [55, 23],
    [110, 20],
    [153, 16],
  ],
  rail: "polished",
  marks: (saddle) => {
    saddle.both(SHIELD, v3(-74, 37), v3(1), [16]);
  },
};

const STEM: StemShape = {
  length: 102,
  lean: 6,
  base: 14,
  half: 21.5,
  radius: 17.8,
  extension: tapered([15.6, 14.6], [16.4, 16.4], 13),
  face: 21,
  bolts: [21, 14],
};

const BAR: HalfBar = [
  [0, 0, 0],
  [0, 0, 48],
  [-3, 5, 72],
  [-9, 17, 108],
  [-16, 22, 138],
  [-34, 23, 200],
  [-68, 24, 302],
];
const LEVERS: LeverShape = { z: 172, drop: 32 };

/** Its own bar, and the drop bar which can replace it */
function barsOf(cockpit: Cockpit) {
  const fit = barFit(BAR, COCKPITS["big-block"].usual, cockpit);
  return {
    half: BAR.map(fit),
    levers: { ...LEVERS, z: fit([0, 0, LEVERS.z])[2] },
    drops: fitBar(CUSTOM_BAR, DROP_SIZES, cockpit),
  };
}

/** Middle of the track ends */
const middle = (travel: number) => ({ x: travel / 2, y: 0 });

function addBrakes(
  group: THREE.Group,
  m: Parameters<TrackModel["frame"]>[0],
  g: BikeGeometry,
  travel: number,
  cockpit: Cockpit,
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
  const stem = fitStem(STEM, cockpit);
  const bar = stemBar(g, stem);
  const { half, levers, drops } = barsOf(cockpit);
  const flat = cockpit.kind === "flat";
  const levered = {
    stem,
    bar: flat ? half : drops.points,
    outlet: (side: number) =>
      flat
        ? leverCable(half, bar, levers, side)
        : tapeEnd(bar, drops, side, 1.9),
    ferrule: flat,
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
  cables: (m, g, travel, cockpit) => {
    const group = new THREE.Group();
    addBrakes(group, m, g, travel, cockpit);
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
  seatpost: (m, rails, g) => createPost(m, rails, g, POST),
  cockpit: (m, g, cockpit) => {
    const { stem, bar } = createStem(m, g, fitStem(STEM, cockpit));
    const { half, levers, drops } = barsOf(cockpit);
    if (cockpit.kind === "drop") {
      const road = createHandlebar(m, null, drops, CUSTOM_HOOD);
      road.position.copy(bar);
      return new THREE.Group().add(stem, road);
    }
    const parts = new THREE.Group();
    addBar(parts, m, bar, {
      half,
      radius: 11.1,
      taper: [46, 100],
      bare: "crank",
    });
    addGrips(parts, m, bar, half, { length: 116, radius: 15.4, rings: 2 });
    addLevers(parts, m, bar, half, levers);
    return new THREE.Group().add(stem, mergeMeshes(parts));
  },
  saddle: (m) => createMetalSaddle(m, SADDLE),
  saddlePosition: (rails, g) => clampPosition(rails, g, POST),
};
