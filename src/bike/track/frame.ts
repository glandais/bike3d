import * as THREE from "three";
import {
  along,
  distance,
  headTubeTop,
  type BikeGeometry,
  type GeometryParams,
} from "../../geometry.ts";
import { TRACK_CHAIN_LINE } from "../../sim/chain.ts";
import { decal } from "../decals.ts";
import type { Materials } from "../materials.ts";
import { at as to3d, v3 } from "../shapes.ts";
import {
  addMesh,
  aligned,
  circle,
  curve,
  lathe,
  line,
  plate,
  polygon,
  sweep,
} from "../tubes.ts";

const DOWN_TUBE_RADIUS = 16;
/** Height of the saddle clamp on the seat tube axis */
const SADDLE_CLAMP = 690;

/** Lengths along the steering axis start at the level of the front hub */
interface Rig {
  bb: THREE.Vector3;
  frontHub: THREE.Vector3;
  steerUp: THREE.Vector3;
  steerForward: THREE.Vector3;
  offset: number;
  crownRace: number;
  headBottom: number;
  headTop: number;
  seatTube: number;
  saddleClamp: number;
  steer(s: number, forward?: number, z?: number): THREE.Vector3;
  /** Distance from the bottom bracket along the seat tube */
  seat(s: number, z?: number): THREE.Vector3;
}

function createRig(p: GeometryParams, g: BikeGeometry): Rig {
  const foot = along(g.f, g.steerNormal, -p.forkOffset);
  return {
    bb: to3d(g.bb),
    frontHub: to3d(g.f),
    steerUp: v3(-g.steerAxis.x, -g.steerAxis.y),
    steerForward: v3(g.steerNormal.x, g.steerNormal.y),
    offset: p.forkOffset,
    crownRace: distance(foot, g.c),
    headBottom: distance(foot, g.h),
    headTop: distance(foot, headTubeTop(g)),
    seatTube: p.seattubeCT,
    saddleClamp: Math.max(SADDLE_CLAMP, p.seattubeCT + 50),
    steer: (s, forward = 0, z = 0) =>
      to3d(along(along(foot, g.steerAxis, -s), g.steerNormal, forward), z),
    seat: (s, z = 0) => to3d(along(g.bb, g.seatAxis, s), z),
  };
}

/** Tube with a lug at each end */
function luggedTube(
  parent: THREE.Object3D,
  a: THREE.Vector3,
  b: THREE.Vector3,
  radius: number,
  materials: Materials,
): void {
  addMesh(parent, sweep(line(a, b), radius, { sides: 40 }), materials.paint);
  const axis = b.clone().sub(a).normalize();
  const ends = [
    [a, axis],
    [b, axis.clone().negate()],
  ];
  for (const [origin, direction] of ends) {
    // Lugs make two points along the tube
    const lug = sweep(
      line(origin, origin.clone().addScaledVector(direction, 46), 60),
      (t, angle) => {
        const point = 0.72 + 0.28 * Math.cos(2 * angle);
        const edge = THREE.MathUtils.smoothstep(t, point - 0.08, point);
        const r = radius + 1.3 - 1.9 * edge;
        return [r, r];
      },
      { sides: 48 },
    );
    addMesh(parent, lug, materials.paint);
  }
}

function addFork(frame: THREE.Group, rig: Rig, materials: Materials): void {
  const crown = rig.crownRace - 12;
  const crownPiece = sweep(
    line(rig.steer(crown, 0, -37), rig.steer(crown, 0, 37), 24),
    (t) => {
      const edge = Math.sqrt(1 - Math.min(1, Math.abs(2 * t - 1)) ** 6);
      return [4 + 8 * edge, 6 + 9 * edge];
    },
    { ref: rig.steerUp, roundness: 0.8 },
  );
  addMesh(frame, crownPiece, materials.chrome);

  for (const side of [1, -1]) {
    const path: THREE.Vector3[] = [];
    for (let i = 0; i <= 40; i++) {
      const s = crown - 1 - ((crown - 13) * i) / 40;
      const bend = Math.max(0, (190 - s) / 190);
      path.push(
        rig.steer(s, rig.offset * bend ** 2, side * (28 + (24 * i) / 40)),
      );
    }
    addMesh(
      frame,
      sweep(path, (t) => [9.5 - 3.8 * t, 14 - 8 * t]),
      materials.paint,
    );
    // Chromed fork end
    const tip = new THREE.Shape().absarc(0, 0, 13, 0, 2 * Math.PI, false);
    tip.holes.push(circle(0, 0, 4.6));
    addMesh(
      frame,
      plate(tip, 50, 55).translate(
        rig.frontHub.x,
        rig.frontHub.y,
        side > 0 ? 0 : -105,
      ),
      materials.chrome,
    );
  }
}

/** Axle with its nuts and locknuts, inner: half width between the drop-outs */
function addAxle(
  parent: THREE.Object3D,
  hub: THREE.Vector3,
  inner: number,
  thickness: number,
  materials: Materials,
): void {
  const { black, steel, chrome } = materials;
  const end = inner + thickness;
  const rod = (z0: number, z1: number, r: number, m: THREE.Material) =>
    addMesh(
      parent,
      sweep(line(v3(hub.x, hub.y, z0), v3(hub.x, hub.y, z1)), r),
      m,
    );
  rod(-end - 15, end + 15, 4.5, steel);
  for (const side of [1, -1]) {
    rod(side * 33, side * inner, 8, black);
    rod(side * end, side * (end + 2), 11, steel);
    const nut = lathe(
      [
        [0, 2],
        [8.8, 2],
        [8.8, 9],
        [7.6, 10.5],
        [0, 10.5],
      ],
      6,
    );
    addMesh(
      parent,
      aligned(nut, v3(hub.x, hub.y, side * end), v3(0, 0, side)),
      chrome,
    );
  }
}

function addBottomBracket(
  frame: THREE.Group,
  rig: Rig,
  materials: Materials,
): void {
  addMesh(
    frame,
    sweep(line(rig.bb.clone().setZ(-34), rig.bb.clone().setZ(34)), 20, {
      sides: 40,
    }),
    materials.paint,
  );
  for (const side of [1, -1]) {
    const cup = lathe(
      [
        [0, 33],
        [18.5, 33],
        [18.5, 37],
        [17, 38.5],
        [0, 38.5],
      ],
      40,
    );
    addMesh(frame, aligned(cup, rig.bb, v3(0, 0, side)), materials.polished);
  }
}

function addHeadset(frame: THREE.Group, rig: Rig, materials: Materials): void {
  const cup = (s: number, height: number, up: 1 | -1) => {
    const geometry = lathe(
      [
        [17, 0],
        [20.5, 0],
        [21, 5],
        [19, 9],
        [16.5, 11],
        [0, 11],
      ],
      40,
    ).scale(1, 1, height / 11);
    const axis = rig.steerUp.clone().multiplyScalar(up);
    addMesh(frame, aligned(geometry, rig.steer(s), axis), materials.chrome);
  };
  cup(rig.headTop, 11, 1);
  const lower = rig.headBottom - rig.crownRace;
  if (lower > 0.5) cup(rig.headBottom, lower, -1);
}

function saddleShell(): THREE.BufferGeometry {
  const { smoothstep, lerp } = THREE.MathUtils;
  const sections = 64;
  const path: THREE.Vector3[] = [];
  const widths: number[] = [];
  const heights: number[] = [];
  for (let i = 0; i <= sections; i++) {
    // Tighter sections at both ends, where the shape is round
    const t = (1 - Math.cos((Math.PI * i) / sections)) / 2;
    let round = 1;
    if (t < 0.16) round = Math.sqrt(1 - ((0.16 - t) / 0.16) ** 2);
    if (t > 0.94) round = Math.sqrt(Math.max(0, 1 - ((t - 0.94) / 0.06) ** 2));
    path.push(v3(lerp(-125, 150, t), 7 * (1 - t) ** 2 + 3 * t ** 3));
    widths.push(Math.max(0.5, lerp(72, 18, smoothstep(t, 0.16, 0.66)) * round));
    heights.push(Math.max(0.04, round));
  }
  return sweep(
    path,
    (t, angle) => {
      const i = Math.round(t * sections);
      const below = Math.sin(angle) > 0;
      return [widths[i], (below ? 24 : 11) * heights[i]];
    },
    { sides: 64, roundness: 0.72 },
  );
}

function addSeat(frame: THREE.Group, rig: Rig, materials: Materials): void {
  const { polished, chrome, brass, leather } = materials;
  const post = (s0: number, s1: number, r: number) =>
    addMesh(frame, sweep(line(rig.seat(s0), rig.seat(s1)), r), polished);
  post(rig.seatTube - 12, rig.seatTube + 4, 17);
  post(rig.seatTube - 20, rig.saddleClamp - 8, 13.6);
  const head = rig.seat(rig.saddleClamp);
  addMesh(
    frame,
    sweep(line(v3(head.x, head.y, -26), v3(head.x, head.y, 26)), 11),
    polished,
  );

  const saddle = new THREE.Group();
  saddle.position.set(head.x + 6, head.y + 38, 0);
  addMesh(saddle, saddleShell(), leather);
  for (const side of [1, -1]) {
    const rail = curve(
      [
        v3(-112, 2, side * 34),
        v3(-100, -16, side * 30),
        v3(-50, -32, side * 22),
        v3(30, -32, side * 22),
        v3(95, -16, side * 9),
        v3(134, -3, side * 4),
      ],
      40,
    );
    addMesh(saddle, sweep(rail, 3.5, { sides: 12 }), chrome);
    // Copper rivets, like on the old leather saddles
    for (const [x, z] of [
      [-104, 22],
      [-96, 44],
    ]) {
      const rivet = new THREE.SphereGeometry(5, 16, 8).scale(1, 0.4, 1);
      addMesh(saddle, rivet.translate(x, 16, side * z), brass);
    }
  }
  frame.add(saddle);
}

/** Half of a track drop bar: forward, up and sideways from the stem */
const DROPS: [number, number, number][] = [
  [0, 0, 0],
  [0, 0, 60],
  [2, -1, 110],
  [22, -5, 158],
  [55, -18, 186],
  [82, -44, 198],
  [90, -78, 203],
  [76, -110, 206],
  [44, -130, 208],
  [0, -136, 210],
  [-48, -138, 211],
];

function addCockpit(frame: THREE.Group, rig: Rig, materials: Materials): void {
  const { polished, black, leather, chrome } = materials;
  const clamp = rig.steer(rig.headTop + 34);
  const bar = clamp.clone().add(v3(100, 0));
  const ring = (s0: number, s1: number, r: number, m: THREE.Material) =>
    addMesh(
      frame,
      sweep(line(rig.steer(rig.headTop + s0), rig.steer(rig.headTop + s1)), r),
      m,
    );
  ring(8, 16, 17, black);
  ring(15, 53, 18, polished);
  ring(53, 56, 16, black);
  addMesh(
    frame,
    sweep(line(clamp, bar, 20), (t) => [16 - 2 * t, 16 - 1.5 * t]),
    polished,
  );
  addMesh(
    frame,
    sweep(line(bar.clone().setZ(-22), bar.clone().setZ(22)), 20),
    polished,
  );

  for (const side of [1, -1]) {
    const path = curve(
      DROPS.map(([x, y, z]) => bar.clone().add(v3(x, y, side * z))),
      240,
    );
    const across = { ref: rig.steerForward };
    addMesh(frame, sweep(path.slice(0, 120), 12.7, across), polished);
    const tape = sweep(
      path.slice(92),
      (t, a) => {
        // Overlapping turns of tape
        const turn = (t * 17 + a / (2 * Math.PI)) % 1;
        const r = 14.6 + 1.1 * turn;
        return [r, r];
      },
      across,
    );
    addMesh(frame, tape, leather);
    const [last, end] = path.slice(-2);
    const plug = end.clone().add(end.clone().sub(last).setLength(4));
    addMesh(frame, sweep(line(end, plug), 14.5), chrome);
  }
}

/**
 * The frame, with its fork, saddle and handlebar. The rear axle, at the origin,
 * is at the rear of the track ends; it can go forward by the travel, in mm.
 */
export function createTrackFrame(
  materials: Materials,
  p: GeometryParams,
  g: BikeGeometry,
  travel: number,
): THREE.Group {
  const rig = createRig(p, g);
  const frame = new THREE.Group();
  const { paint } = materials;

  const headTube = (s0: number, s1: number, r: number) =>
    addMesh(
      frame,
      sweep(line(rig.steer(s0), rig.steer(s1)), r, { sides: 40 }),
      paint,
    );
  headTube(rig.headBottom, rig.headTop, 18);
  headTube(rig.headBottom, rig.headBottom + 9, 19.5);
  headTube(rig.headTop - 9, rig.headTop, 19.5);

  const downTubeEnd = rig.steer(rig.headBottom + 28);
  luggedTube(frame, rig.bb, downTubeEnd, DOWN_TUBE_RADIUS, materials);
  luggedTube(
    frame,
    rig.seat(rig.seatTube - 26),
    rig.steer(rig.headTop - 28),
    14.3,
    materials,
  );
  luggedTube(frame, rig.bb, rig.seat(rig.seatTube), 14.3, materials);

  addBottomBracket(frame, rig, materials);
  addFork(frame, rig, materials);
  addHeadset(frame, rig, materials);
  addSeat(frame, rig, materials);
  addCockpit(frame, rig, materials);
  addAxle(frame, rig.frontHub, 50, 5, materials);

  const direction = downTubeEnd.clone().sub(rig.bb).normalize();
  const up = v3(-direction.y, direction.x);
  const middle = rig.bb.clone().lerp(downTubeEnd, 0.56);
  for (const side of [1, -1]) {
    const logo = decal(
      "BIKE3D",
      (x, y) => {
        const a = y / DOWN_TUBE_RADIUS;
        const r = DOWN_TUBE_RADIUS + 0.15;
        return middle
          .clone()
          .addScaledVector(direction, side * x)
          .addScaledVector(up, r * Math.sin(a))
          .add(v3(0, 0, side * r * Math.cos(a)));
      },
      { height: 27, color: "#f3ead6", font: "italic 800 $px sans-serif" },
    );
    frame.add(logo);
  }
  addRearTriangle(frame, rig, travel, materials);
  return frame;
}

/** Axle and nuts of the rear wheel, which slides in the track ends */
export function createRearAxle(materials: Materials): THREE.Group {
  const axle = new THREE.Group();
  addAxle(axle, v3(0, 0), 59, 5, materials);
  return axle;
}

/** Track end, open to the rear: the front part is moved by the travel */
const TRACK_END: [number, number][] = [
  [-12, 5],
  [14, 5],
  [17.5, 3.5],
  [19, 0],
  [17.5, -3.5],
  [14, -5],
  [-12, -5],
  [-13, -13],
  [8, -15],
  [36, -8],
  [39, 5],
  [25, 14],
  [19, 30],
  [8, 30],
  [3, 14],
  [-13, 13],
];

/** Stays and track ends */
function addRearTriangle(
  group: THREE.Group,
  rig: Rig,
  travel: number,
  materials: Materials,
): void {
  const { paint, chrome } = materials;
  const at = (x: number, y: number, z: number) => v3(x + travel, y, z);
  /** Point at a distance of the bottom bracket, towards the hub */
  const stay = (d: number, z: number) =>
    rig.bb
      .clone()
      .multiplyScalar(1 - d / rig.bb.length())
      .setZ(z);
  const length = rig.bb.length();
  const outline = polygon(
    TRACK_END.map(([x, y]) => [x > 0 ? x + travel : x, y]),
  );

  for (const side of [1, -1]) {
    // Between the tyre and the chainring, then around the sprocket
    const chainStay = curve(
      [
        stay(8, side * 21),
        stay(63, side * 26.5),
        stay(126, side * (TRACK_CHAIN_LINE - 13)),
        stay(length - 121 - travel, side * 46),
        at(32, -2, side * 61),
      ],
      60,
    );
    addMesh(
      group,
      sweep(chainStay, (t) => [7.5 - 1.5 * t, 11 - 4.5 * t]),
      paint,
    );
    const seatStay = line(
      at(13, 24, side * 61.5),
      rig.seat(rig.seatTube - 22, side * 17),
      30,
    );
    addMesh(
      group,
      sweep(seatStay, (t) => {
        const r = 6 + 1.5 * Math.sin(Math.PI * t);
        return [r, r];
      }),
      paint,
    );
    // The stays are closed by a dome on the track end
    const domes: [THREE.Vector3, number, number][] = [
      [chainStay[chainStay.length - 1], 6.5, 6],
      [seatStay[0], 6, 6],
    ];
    for (const [end, height, width] of domes) {
      const dome = new THREE.SphereGeometry(1, 20, 14)
        .scale(height, height, width)
        .translate(end.x, end.y, end.z);
      addMesh(group, dome, paint);
    }
    const trackEnd = plate(outline, 59, 64, 0.6);
    trackEnd.translate(0, 0, side > 0 ? 0 : -123);
    addMesh(group, trackEnd, chrome);
  }
}
