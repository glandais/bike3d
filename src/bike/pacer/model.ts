import * as THREE from "three";
import { type BikeGeometry, along } from "../../geometry.ts";
import type { Materials } from "../materials.ts";
import { addCrown } from "../metal/crown.ts";
import { type MetalTubes, createMetalFrame } from "../metal/frame.ts";
import { bladePoint } from "../metal/forks.ts";
import { addCups } from "../metal/headset.ts";
import {
  type PostShape,
  type SaddleShape,
  clampPosition,
  createMetalSaddle,
  createPost,
} from "../metal/seat.ts";
import { type StemShape, createStem, tapered } from "../metal/stem.ts";
import type { RoadModel } from "../road-model.ts";
import { type BarShape, createHandlebar } from "../road/cockpit.ts";
import { STI_HOOD } from "../road/hoods.ts";
import { Part, at, disc, splined, v3 } from "../shapes.ts";
import { BADGE, BRAND, TIRES, TUBES } from "../surly/artwork.ts";
import { addMesh, aligned, curve, lathe, line, sweep } from "../tubes.ts";
import { LETTERS, NAME } from "./artwork.ts";
import { addCables, rearPort } from "./cables.ts";
import { FORK, PACER } from "./shape.ts";

/** Bent backwards below its clamp */
const POST: PostShape = {
  radius: 13.6,
  height: 723,
  least: 95,
  setback: 21,
  head: [
    [-22, -6],
    [-22, -16],
    [-8, -23],
    [7, -20],
    [14, -27],
    [21, -42],
    [47, -42],
    [43, -29],
    [36, -17],
    [27, -8],
    [18, -5],
  ],
  top: -36,
  bolts: [{ x: 3, from: 8, to: -25 }],
  material: "crank",
  bolt: "polished",
};

const SADDLE: SaddleShape = {
  top: [
    [-124, 42],
    [-112, 48],
    [-90, 47],
    [-62, 46],
    [18, 45.5],
    [88, 47],
    [122, 44.5],
    [143, 37],
    [155, 24],
  ],
  bottom: [
    [-124, 28],
    [-108, 23],
    [-85, 16],
    [-58, 7],
    [-40, 6],
    [-14, 14],
    [8, 20],
    [38, 25],
    [68, 26],
    [106, 21],
    [124, 18],
    [155, 18],
  ],
  width: [
    [-124, 42],
    [-108, 64],
    [-80, 70],
    [-48, 62],
    [-8, 40],
    [40, 26],
    [95, 20],
    [140, 17],
    [155, 12],
  ],
  rail: "polished",
};

const STEM: StemShape = {
  length: 107,
  lean: 5.6,
  base: 47,
  half: 20.5,
  radius: 17.4,
  extension: tapered([16, 15], [15.6, 17], 11),
  face: 21,
  bolts: [21, 14],
  bolt: "polished",
};

const BAR: BarShape = {
  points: [
    [0, 0, 0],
    [0, 0, 60],
    [0, 0, 120],
    [3, 0, 162],
    [15, 0, 183],
    [33, -2, 196],
    [52, -9, 203],
    [66, -22, 206],
    [74, -38, 208],
    [77, -55, 209],
    [74, -73, 210],
    [60, -94, 212],
    [38, -108, 214],
    [12, -116, 215],
    [-20, -121, 216],
    [-50, -124, 217],
  ],
  lever: [64, -15, 206],
  angle: 0,
  hood: STI_HOOD,
  bare: [
    splined([0, 15.9], [0.42, 15.9], [0.85, 13]),
    splined([0, 15.9], [0.42, 15.9], [0.85, 13]),
  ],
  taped: 0.12,
  radius: splined([0, 15.6], [0.4, 15], [1, 15]),
};

/** Quick release: nut on the right, lever on the left */
function addSkewer(
  group: THREE.Group,
  m: Materials,
  center: THREE.Vector3,
  end: number,
  /** Where the lever goes */
  lever: THREE.Vector3,
): void {
  const add = (
    profile: [number, number][],
    side: number,
    material: THREE.Material,
  ) =>
    addMesh(
      group,
      aligned(lathe(profile, 40), center, v3(0, 0, side)),
      material,
    );
  addMesh(
    group,
    sweep(
      line(center.clone().setZ(-end - 6), center.clone().setZ(end + 12)),
      2.6,
      { sides: 16 },
    ),
    m.polished,
  );
  add(
    [
      [0, end],
      [9.6, end],
      [9.6, end + 3],
      [8.8, end + 9],
      [6.4, end + 13],
      [2.8, end + 13.6],
      [0, end + 13.6],
    ],
    1,
    m.crank,
  );
  add(
    [
      [0, end],
      [9.6, end],
      [9.8, end + 5],
      [8.6, end + 13],
      [6, end + 15],
      [0, end + 15],
    ],
    -1,
    m.crank,
  );
  const from = center.clone().setZ(-end - 9);
  const out = v3(0, 0, -1);
  const path = curve(
    [
      from,
      from.clone().addScaledVector(lever, 14).addScaledVector(out, 4),
      from.clone().addScaledVector(lever, 34).addScaledVector(out, 3),
      from.clone().addScaledVector(lever, 52).addScaledVector(out, -2),
    ],
    30,
  );
  addMesh(group, sweep(path, 4.6, { sides: 20 }), m.crank);
}

function addDetails(
  group: THREE.Group,
  m: Materials,
  g: BikeGeometry,
  tubes: MetalTubes,
): void {
  addCrown(group, g, m, FORK, {
    length: 15,
    point: 15,
    tip: [
      [-7, 38, 3],
      [6, 38, 3],
      [9, 19, 6],
      [13.6, 8, 7],
      [14, -4, 7],
      [9, -12.4, 4],
      [5, -13.4, 1.4],
      [4.8, 0, 4.4],
      [-4.8, 0, 4.4],
      [-5, -13.4, 1.4],
      [-9, -12.4, 4],
      [-14, -4, 7],
      [-13.6, 8, 7],
      [-9, 19, 6],
    ],
  });
  for (const side of [1, -1]) {
    const eyelet = disc(5.4, 50.4, 55.6, { hole: 2.5, chamfer: 0.5 });
    if (side < 0) eyelet.rotateY(Math.PI);
    addMesh(group, eyelet, m.paint).position.copy(at(g.f)).add(v3(-17.6, 4));
  }
  // Bridge behind the bottom bracket
  const [right, left] = tubes.chainStays.map(
    (stay) => stay.point(1 - 52 / stay.length, 0).axis,
  );
  addMesh(group, sweep(line(right, left), 6, { sides: 28 }), m.paint);
  // Peg of a pump behind the head tube
  const behind = at(along(along(g.s, g.steerAxis, 63), g.steerNormal, -16));
  const back = v3(-g.steerNormal.x, -g.steerNormal.y);
  addMesh(
    group,
    sweep(line(behind, behind.clone().addScaledVector(back, 8)), 2.6, {
      sides: 16,
    }),
    m.paint,
  );
  addCables(group, m, g, tubes);
}

/** Surly Pacer of 2013, red with black markings */
export const PACER_MODEL: RoadModel = {
  finish: { metalness: 0.2, roughness: 0.3 },
  frame: (m, g, skins) =>
    createMetalFrame(m, g, skins, 0, {
      shape: PACER,
      post: POST.radius,
      headset: (group) =>
        addCups(group, g, m, {
          radius: 20.8,
          height: 13,
          spacers: STEM.base,
          text: "CANE CREEK",
        }),
      bolts: { seat: [180, 244], down: [220, 284], material: "polished" },
      axles: (group) => {
        addSkewer(group, m, at(g.r), 77.7, v3(0.94, 0.34).normalize());
        addSkewer(group, m, at(g.f), 56, v3(-0.36, 0.93).normalize());
      },
      marks: (frame, fork, { head, down, top, chainStays }) => {
        frame.sides(BRAND, down, [340, 496], 26);
        frame.sides(NAME, top, [432, 473], 10);
        frame.sides(TIRES, chainStays[0], [172, 268], 11);
        frame.around(
          BADGE,
          head,
          0.45 * head.length,
          Math.PI / 2,
          [45, 36],
          -1,
        );
        frame.around(TUBES, down, 62, Math.PI / 2, [31, 32], 1);
        for (const side of [1, -1]) {
          const blade = bladePoint(g, FORK, side);
          LETTERS.forEach((letter, i) =>
            fork.print(
              letter,
              blade.at(150 + 24 * i),
              [v3(0, 0, -1), at(g.steerAxis).negate()],
              [8.5],
            ),
          );
        }
      },
      more: (group, tubes) => addDetails(group, m, g, tubes),
    }),
  seatpost: (m, p, g) => createPost(m, p, g, POST),
  cockpit: (m, g, gps) => {
    const part = new Part();
    const { stem, bar: center } = createStem(m, g, STEM);
    const bar = createHandlebar(m, gps, BAR);
    bar.position.copy(center);
    part.add(stem, bar);
    return part;
  },
  saddle: (m) => createMetalSaddle(m, SADDLE),
  saddlePosition: (p, g) => clampPosition(p, g, POST),
  seatTube: PACER.seatTube.width as number,
  rimBrakes: true,
  port: rearPort,
};
