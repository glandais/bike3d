import * as THREE from "three";
import { COCKPITS } from "../../cockpit.ts";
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
import { createStem, fitStem } from "../metal/stem.ts";
import { createRoadCockpit } from "../road-cockpit.ts";
import type { RoadModel } from "../road-model.ts";
import { at, disc, v3 } from "../shapes.ts";
import { BADGE, BRAND, TIRES, TUBES } from "../surly/artwork.ts";
import { addMesh, aligned, curve, lathe, line, sweep } from "../tubes.ts";
import { LETTERS, NAME } from "./artwork.ts";
import { createCables, frontWire, rearPort } from "./cables.ts";
import { BAR, STEM } from "./cockpit.ts";
import { FORK, PACER } from "./shape.ts";

/** Bent backwards below its clamp */
const POST: PostShape = {
  radius: 13.6,
  setback: 21,
  // The tube itself goes backwards, up to the forged end which has the bolt
  head: [
    [-20, -4],
    [-20, -11],
    [-9, -19],
    [9, -19],
    [16, -4],
  ],
  neck: [
    [35.3, -49, 13.65],
    [34, -44.5, 13.65],
    [30, -32, 13.6],
    [23, -22.5, 13],
    [13, -17, 12],
    [2, -15, 10.5],
  ],
  top: -46,
  bolts: [{ x: 0, from: 7, to: -23 }],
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
  seatpost: (m, rails, g) => createPost(m, rails, g, POST),
  cockpit: (m, g, gps, cockpit, controls) =>
    createRoadCockpit(m, g, gps, cockpit, {
      bar: BAR,
      controls,
      usual: COCKPITS.pacer.usual,
      stem: () => createStem(m, g, fitStem(STEM, cockpit)),
      top: at(g.s),
      base: STEM.base,
      rimBrakes: true,
    }),
  saddle: (m) => createMetalSaddle(m, SADDLE),
  saddlePosition: (rails, g) => clampPosition(rails, g, POST),
  seatTube: PACER.seatTube.width as number,
  rimBrakes: true,
  cables: createCables,
  port: rearPort,
  frontWire,
};
