import * as THREE from "three";
import { COCKPITS } from "../../cockpit.ts";
import { along } from "../../geometry.ts";
import { barFit } from "../bar-fit.ts";
import { type HalfBar, addBar, addTape, printTape } from "../metal/bars.ts";
import { addHeadsetCap, createMetalFrame } from "../metal/frame.ts";
import type { TrackModel } from "../metal/model.ts";
import {
  type PostShape,
  type SaddleShape,
  clampPosition,
  createMetalSaddle,
  createPost,
} from "../metal/seat.ts";
import { type StemShape, tapered } from "../metal/stem.ts";
import { at, v3 } from "../shapes.ts";
import { createTrackCockpit } from "../track-cockpit.ts";
import { mergeMeshes } from "../tubes.ts";
import {
  BRAND,
  DARK_EMBLEM,
  NAME,
  PATCHES,
  SMALL_BRAND,
  WHITE_EMBLEM,
} from "./artwork.ts";
import { TIPO_PISTA } from "./shape.ts";

const POST: PostShape = {
  radius: 13.6,
  height: 696,
  least: 95,
  setback: 30,
  head: [
    [-17, -2],
    [-18, -12],
    [-10, -21],
    [4, -23],
    [18, -17],
    [30, -24],
    [44, -20],
    [43, -8],
    [22, -3],
  ],
  top: -9,
  bolts: [{ x: 0, from: 8, to: -22 }],
  material: "crank",
  bolt: "polished",
};

const SADDLE: SaddleShape = {
  top: [
    [-130, 55],
    [-120, 60],
    [-95, 58],
    [-45, 50],
    [25, 46],
    [75, 44],
    [110, 40],
    [135, 31],
    [146, 25],
  ],
  bottom: [
    [-130, 47],
    [-100, 30],
    [-70, 18],
    [-45, 10],
    [-15, 12],
    [15, 22],
    [50, 25],
    [80, 23],
    [146, 15],
  ],
  width: [
    [-130, 54],
    [-105, 68],
    [-75, 70],
    [-40, 54],
    [-5, 33],
    [50, 23],
    [105, 20],
    [146, 17],
  ],
  rail: "polished",
  marks: (saddle) => {
    saddle.both(SMALL_BRAND, v3(100, 31), v3(0.98, -0.2), [9.6]);
    // On the round sides, seen from above
    for (const side of [1, -1]) {
      const u = v3(side, 0, 0);
      const w = v3(0, 0.72, 0.69 * side).normalize();
      saddle.print(
        WHITE_EMBLEM,
        v3(-72, 44, side * 44),
        [u, w.clone().cross(u)],
        [30, 58],
      );
    }
  },
};

const STEM: StemShape = {
  length: 112,
  lean: 8,
  base: 31.6,
  half: 22.5,
  radius: 17.6,
  extension: tapered([14.4, 14.4], [16, 16], 14.4),
  face: 21,
  bolts: [21.5, 14],
  bolt: "polished",
};

const BAR: HalfBar = [
  [0, 0, 0],
  [0, 0, 60],
  [0, 0, 128],
  [4, 0, 160],
  [22, 1, 185],
  [48, -3, 198],
  [70, -20, 202],
  [84, -53, 204],
  [77, -84, 205],
  [55, -112, 206],
  [27, -128, 206],
  [0, -137, 206],
  [-28, -143, 206],
];
/** Tape: start and radius */
const [TAPED, TAPE] = [92, 15.4];

/** Cinelli Tipo Pista of 2018, silver with dark grey markings */
export const TIPO_PISTA_MODEL: TrackModel = {
  finish: { metalness: 0.62, roughness: 0.4 },
  frame: (m, g, skins, travel) =>
    createMetalFrame(m, g, skins, travel, {
      shape: TIPO_PISTA,
      post: POST.radius,
      headset: (group) =>
        addHeadsetCap(
          group,
          g,
          m,
          [
            [20.6, 0],
            [20.4, 4],
            [17.4, 13],
            [16.6, 20],
            [16.6, 24.4],
            [17.6, 25],
            [17.6, 31.4],
          ],
          21.6,
        ),
      bolts: { seat: [175, 240], down: [225, 289], material: "paint" },
      beads: { shape: { size: [3.2, 1.5], pitch: 3.2 }, ends: [3, 3] },
      brakeHole: [15, 22.6],
      marks: (frame, fork, { head, down, top, chainStays, seatStays }) => {
        frame.sides(BRAND, down, [168, 508], 37, { wrap: true });
        frame.sides(BRAND, chainStays[0], [39, 211], 19.6, { wrap: true });
        frame.sides(NAME, top, [70, 172], 6.4, { above: 7 });
        frame.front(DARK_EMBLEM, head, 0.42 * head.length, [24]);
        // All around the stays, a bit thinner at their top
        for (const limit of [undefined, -5]) {
          frame.sides(PATCHES, seatStays[0], [12, 295], 20, {
            limit,
            scale: (x) => 1 - (0.1 * x) / 283,
          });
        }
        const blade = (d: number) =>
          at(
            along(
              along(g.c, g.steerAxis, d),
              g.steerNormal,
              -3 +
                ((g.f.x - g.c.x) * g.steerNormal.x +
                  (g.f.y - g.c.y) * g.steerNormal.y +
                  3) *
                  ((d - 45) / 320),
            ),
          );
        const dir = blade(330).sub(blade(60)).normalize();
        const up = v3(-dir.y, dir.x);
        fork.both(DARK_EMBLEM, blade(66), up, [25]);
        // Inside of the blades, from the crown down
        fork.both(BRAND, blade(200), dir, [32, 262], "upside down", {
          limit: -20,
          scale: (x) => 0.92 - (0.42 * x) / 262,
        });
      },
    }),
  seatpost: (m, p, g) => createPost(m, p, g, POST),
  cockpit: (m, g, cockpit) =>
    createTrackCockpit(m, g, cockpit, STEM, (group, bar) => {
      const { usual } = COCKPITS["tipo-pista"];
      const half = BAR.map(barFit(BAR, usual, cockpit));
      const parts = new THREE.Group();
      addBar(parts, m, bar, {
        half,
        radius: 11.9,
        taper: [40, 88],
        bare: "crank",
      });
      addTape(parts, m, bar, half, {
        from: TAPED,
        radius: TAPE,
        turns: 17,
        relief: 0.8,
        material: "corkTape",
        plug: "polished",
      });
      group.add(mergeMeshes(parts));
      printTape(group, bar, half, SMALL_BRAND, {
        from: TAPED + 24,
        radius: TAPE + 0.25,
        height: 8,
        pitch: 23,
      });
    }),
  saddle: (m) => createMetalSaddle(m, SADDLE),
  saddlePosition: (p, g) => clampPosition(p, g, POST),
};
