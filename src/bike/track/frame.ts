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
import { addSocketHead, at as to3d, v3 } from "../shapes.ts";
import {
  addMesh,
  aligned,
  curve,
  lathe,
  line,
  mergeMeshes,
  plate,
  rounded,
  sleeve,
  sweep,
  type Cylinder,
} from "../tubes.ts";
import {
  barrel,
  box,
  carve,
  corner,
  melt,
  sculpt,
  type Solid,
} from "../sculpt.ts";
import { addSeatpost, createLeatherSaddle } from "./seat.ts";

const TOP_TUBE_RADIUS = 12.7;
/** Down tube and seat tube */
const TUBE_RADIUS = 14.3;
const HEAD_TUBE_RADIUS = 16;
const SHELL_RADIUS = 20;
const LUG = 1.4;
/** Sideways position of the top of the fork blades and of the seat stays */
const BLADE_Z = 29;
const SEAT_STAY_Z = 16.5;

/** Lengths along the steering axis start at the level of the front hub */
interface Rig {
  bb: THREE.Vector3;
  frontHub: THREE.Vector3;
  steerUp: THREE.Vector3;
  steerForward: THREE.Vector3;
  seatUp: THREE.Vector3;
  offset: number;
  crownRace: number;
  headBottom: number;
  headTop: number;
  seatTube: number;
  wheelRadius: number;
  steer(s: number, forward?: number, z?: number): THREE.Vector3;
  /** Distance from the bottom bracket along the seat tube */
  seat(s: number, forward?: number, z?: number): THREE.Vector3;
}

function createRig(p: GeometryParams, g: BikeGeometry): Rig {
  const foot = along(g.f, g.steerNormal, -p.forkOffset);
  const seatNormal = { x: g.seatAxis.y, y: -g.seatAxis.x };
  return {
    bb: to3d(g.bb),
    frontHub: to3d(g.f),
    steerUp: v3(-g.steerAxis.x, -g.steerAxis.y),
    steerForward: v3(g.steerNormal.x, g.steerNormal.y),
    seatUp: v3(g.seatAxis.x, g.seatAxis.y),
    offset: p.forkOffset,
    crownRace: distance(foot, g.c),
    headBottom: distance(foot, g.h),
    headTop: distance(foot, headTubeTop(g)),
    seatTube: p.seattubeCT,
    wheelRadius: g.wheelRadius,
    steer: (s, forward = 0, z = 0) =>
      to3d(along(along(foot, g.steerAxis, -s), g.steerNormal, forward), z),
    seat: (s, forward = 0, z = 0) =>
      to3d(along(along(g.bb, g.seatAxis, s), seatNormal, forward), z),
  };
}

type Lug = Parameters<typeof sleeve>;

/** Painted lug, underlined with a thin line */
function addLug(
  parent: THREE.Object3D,
  { paint, lining }: Materials,
  ...lug: Lug
): void {
  const parts = sleeve(...lug);
  addMesh(parent, parts.body, paint);
  addMesh(parent, parts.lining, lining);
}

/** Edge of a lug with a long point above and below the tube */
const pointed = (base: number, length: number) => (angle: number) =>
  base + length * (1 - Math.abs(Math.sin(angle))) ** 1.7;

/** Edge of a lug which ends with a point on the side of the reference */
const slanted = (base: number, length: number) => (angle: number) =>
  base + length * (1 - Math.abs(Math.sin(angle / 2))) ** 1.5;

/** Tube brazed in lugs at both ends, where it comes out of other tubes */
function luggedTube(
  frame: THREE.Group,
  ends: [THREE.Vector3, THREE.Vector3],
  radius: number,
  parents: [Cylinder, Cylinder | null],
  materials: Materials,
): void {
  const [a, b] = ends;
  addMesh(frame, sweep(line(a, b), radius, { sides: 48 }), materials.paint);
  const axis = b.clone().sub(a).normalize();
  const up = v3(-axis.y, axis.x);
  parents.forEach((parent, i) => {
    if (!parent) return;
    const direction = axis.clone().multiplyScalar(i ? -1 : 1);
    addLug(frame, materials, ends[i], direction, up, {
      radius: [radius, radius],
      edge: pointed(13, 27),
      parent,
    });
  });
}

let crown: THREE.BufferGeometry | undefined;

/**
 * Sloping fork crown, x: sideways, y: up from the race, z: forwards. The same
 * for all the frames.
 */
function crownShape(): THREE.BufferGeometry {
  const { smoothstep } = THREE.MathUtils;
  /** Around the top of a blade */
  const socket =
    (side: number): Solid =>
    (x, y, z) => {
      const wide = (Math.hypot((x - side * BLADE_Z) / 9.8, z / 15.2) - 1) * 9.8;
      return corner(wide + 3, y + 14 + 3, -28 - y + 1) - 3;
    };
  const arms = box([0, 0, 0], [BLADE_Z, 6.5, 11], 4);
  const body = melt(
    7,
    barrel([0, -17, 0], [0, 0, 0], 16.5, 1.6),
    // The shoulders go down to the blades
    (x, y, z) => arms(x, y + 9 + 8 * smoothstep(Math.abs(x), 8, 30), z) * 0.9,
    socket(1),
    socket(-1),
  );
  // Hole of the brake bolt, with its flat seat
  const drilled = carve(
    0.8,
    body,
    barrel([0, -9, -30], [0, -9, 30], 3.2, 0.1),
    barrel([0, -9, 15.4], [0, -9, 30], 7.4, 0.3),
    barrel([0, -9, -15.4], [0, -9, -30], 7.4, 0.3),
  );
  return sculpt(drilled, [-42, -32, -20, 42, 3, 20], 1);
}

function addCrown(frame: THREE.Group, rig: Rig, materials: Materials): void {
  crown ??= crownShape();
  const place = new THREE.Matrix4()
    .makeBasis(v3(0, 0, -1), rig.steerUp, rig.steerForward)
    .setPosition(rig.steer(rig.crownRace));
  addMesh(frame, crown.clone().applyMatrix4(place), materials.chrome);
  // It is dark inside the hole
  const middle = rig.crownRace - 9;
  const inside = line(rig.steer(middle, -13), rig.steer(middle, 13));
  addMesh(frame, sweep(inside, 3.4), materials.black);
}

/** Fork end around the hub at the origin, the blade is above */
const FORK_END = rounded([
  [-4.6, -13, 1.5],
  [-13, -10, 7],
  [-13, 9, 7],
  [-6.5, 15, 5],
  [-5, 36, 3],
  [5, 36, 3],
  [6.5, 15, 5],
  [13, 9, 7],
  [13, -10, 7],
  [4.6, -13, 1.5],
  [4.6, 4.7, 4.4],
  [-4.6, 4.7, 4.4],
]);

function addFork(frame: THREE.Group, rig: Rig, materials: Materials): void {
  const { chrome, paint } = materials;
  const top = rig.crownRace - 16;
  addCrown(frame, rig, materials);
  const tip = 24;
  // The curve of the blades is in their lower part
  const forward = (s: number) =>
    rig.offset * Math.max(0, (215 - s) / 215) ** 2.1;
  const blade = (t: number, side: number) => {
    const s = top - (top - tip) * t;
    return rig.steer(s, forward(s), side * (BLADE_Z + (52.5 - BLADE_Z) * t));
  };
  const slope = Math.atan2(forward(0) - forward(tip), tip);
  const steer = Math.atan2(-rig.steerUp.x, rig.steerUp.y);

  for (const side of [1, -1]) {
    const path = Array.from({ length: 27 }, (_, i) => blade(i / 26, side));
    addMesh(
      frame,
      sweep(
        path,
        (t) => {
          const taper = THREE.MathUtils.smoothstep(t, 0.15, 1);
          return [8.2 - 2.4 * taper, 13.6 - 7.4 * taper];
        },
        { sides: 26 },
      ),
      paint,
    );
    const start = blade(0, side);
    const axis = blade(0.06, side).sub(start).normalize();
    // Sockets of the crown, with a point inside and outside
    const socket = sleeve(start, axis, v3(0, 0, 1), {
      radius: [8.2, 13.6],
      edge: pointed(14, 15),
      thickness: 1.5,
      sides: 48,
    });
    addMesh(frame, socket.body, chrome);
    addMesh(frame, socket.lining, materials.lining);

    const end = path[path.length - 1];
    const dome = new THREE.SphereGeometry(1, 16, 8)
      .scale(6.2, 6.2, 5.8)
      .translate(end.x, end.y, end.z);
    addMesh(frame, dome, paint);
    addMesh(
      frame,
      plate(FORK_END, 50, 55, 0.8, 8)
        .translate(0, 0, side > 0 ? 0 : -105)
        .rotateZ(steer + slope)
        .translate(rig.frontHub.x, rig.frontHub.y, 0),
      chrome,
    );
  }
}

/** Of the axles, and depth and pitch of their thread */
const AXLE_RADIUS = 4.8;
const THREAD = 0.6;
const PITCH = 1;

/** End of an axle from z0 to z1, threaded, with a chamfer */
function threadedEnd(z0: number, z1: number): THREE.BufferGeometry {
  const length = z1 - z0;
  const rows = Math.ceil((6 * length) / PITCH);
  const geometry = new THREE.CylinderGeometry(1, 1, length, 28, rows);
  geometry.rotateX(Math.PI / 2).translate(0, 0, (z0 + z1) / 2);
  geometry.deleteAttribute("uv");
  const position = geometry.getAttribute("position");
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
    // The middle of the flat ends stays there
    if (Math.hypot(x, y) < 0.5) continue;
    const turns = z / PITCH - Math.atan2(y, x) / (2 * Math.PI);
    const depth = Math.abs(2 * (turns - Math.floor(turns)) - 1);
    const r = Math.min(
      AXLE_RADIUS - THREAD * depth,
      AXLE_RADIUS - 1 + (z1 - z),
    );
    position.setXY(i, r * x, r * y);
  }
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * Axle with its nuts and locknuts, inner: half width between the drop-outs.
 * thickness: of the drop-outs, up to the washers.
 */
export function addAxle(
  parent: THREE.Object3D,
  hub: THREE.Vector3,
  inner: number,
  thickness: number,
  { black, steel, chrome }: Materials,
): void {
  const end = inner + thickness;
  const axle = sweep(
    line(hub.clone().setZ(-inner), hub.clone().setZ(inner)),
    AXLE_RADIUS - THREAD,
  );
  addMesh(parent, axle, steel);
  for (const side of [1, -1]) {
    addMesh(
      parent,
      aligned(threadedEnd(inner - 1, end + 14), hub, v3(0, 0, side)),
      steel,
    );
    const add = (
      profile: [number, number][],
      material: THREE.Material,
      segments = 24,
    ) =>
      addMesh(
        parent,
        aligned(lathe(profile, segments), hub, v3(0, 0, side)),
        material,
      );
    // Cone and spacers, then the locknut against the drop-out
    add(
      [
        [0, 34],
        [8.2, 34],
        [8.2, inner - 6],
        [0, inner - 6],
      ],
      black,
    );
    add(
      [
        [0, inner - 6],
        [8.8, inner - 6],
        [9.4, inner - 5.4],
        [9.4, inner - 0.6],
        [8.8, inner],
        [0, inner],
      ],
      chrome,
      6,
    );
    // Track nut and its washer, pressed in the paint
    add(
      [
        [0, end - 0.5],
        [10.6, end - 0.5],
        [11, end + 0.4],
        [11, end + 1.6],
        [9.6, end + 2.4],
        [0, end + 2.4],
      ],
      steel,
    );
    add(
      [
        [0, end + 2.4],
        [8.6, end + 2.4],
        [8.6, end + 9],
        [7.4, end + 10.4],
        [5.2, end + 10.4],
        [5.2, end + 9.4],
        [0, end + 9.4],
      ],
      chrome,
      6,
    );
  }
}

function addBottomBracket(
  frame: THREE.Group,
  rig: Rig,
  { paint, polished, steel }: Materials,
): void {
  const add = (
    profile: [number, number][],
    side: number,
    material: THREE.Material,
    segments = 36,
  ) =>
    addMesh(
      frame,
      aligned(lathe(profile, segments), rig.bb, v3(0, 0, side)),
      material,
    );
  add(
    [
      [0, -34],
      [SHELL_RADIUS - 0.8, -34],
      [SHELL_RADIUS, -33.2],
      [SHELL_RADIUS, 33.2],
      [SHELL_RADIUS - 0.8, 34],
      [0, 34],
    ],
    1,
    paint,
  );
  for (const side of [1, -1]) {
    add(
      [
        [0, 34],
        [17, 34],
        [17, 37.4],
        [16, 38],
        [11, 38],
        [10.5, 36.5],
        [0, 36.5],
      ],
      side,
      polished,
    );
  }
  // Lockring of the adjustable cup, with its notches
  const notches = 8;
  const ring: [number, number, number][] = [];
  for (let i = 0; i < notches; i++) {
    const step = (2 * Math.PI) / notches;
    for (const [r, a] of [
      [21.5, 0.1],
      [21.8, 0.3],
      [21.8, 0.5],
      [21.8, 0.7],
      [21.5, 0.9],
      [19.4, 0.9],
      [19.4, 1.1],
    ]) {
      const angle = (i + a) * step;
      ring.push([r * Math.cos(angle), r * Math.sin(angle), 0.3]);
    }
  }
  addMesh(
    frame,
    plate(rounded(ring), -37.4, -34, 0.4, 2).translate(rig.bb.x, rig.bb.y, 0),
    steel,
  );
}

function addHeadset(frame: THREE.Group, rig: Rig, materials: Materials): void {
  const { chrome, steel } = materials;
  const add = (
    profile: [number, number][],
    s: number,
    up: number,
    material: THREE.Material,
    segments = 36,
  ) =>
    addMesh(
      frame,
      aligned(
        lathe(profile, segments),
        rig.steer(s),
        rig.steerUp.clone().multiplyScalar(up),
      ),
      material,
    );
  /** Pressed cup, bulging around the balls */
  const cup = (height: number, width: number): [number, number][] => [
    [17.4, 0],
    [17.6, height * 0.2],
    [width - 0.8, height * 0.36],
    [width, height * 0.5],
    [width - 0.2, height * 0.68],
    [width - 1.8, height * 0.86],
    [17, height],
    [0, height],
  ];
  add(cup(10, 21), rig.headTop, 1, chrome);
  add(
    [
      [17.2, 10],
      [18.8, 10.6],
      [18.8, 14.2],
      [18, 15],
      [14.5, 15.4],
      [14.5, 16.6],
      [0, 16.6],
    ],
    rig.headTop,
    1,
    chrome,
  );
  add(
    [
      [0, 16.4],
      [16.4, 16.4],
      [16.4, 18],
      [0, 18],
    ],
    rig.headTop,
    1,
    steel,
  );
  add(
    [
      [0, 18],
      [17.6, 18],
      [18.4, 18.8],
      [18.4, 24],
      [16.4, 25.4],
      [12.4, 25.4],
      [12.4, 24.6],
      [0, 24.6],
    ],
    rig.headTop,
    1,
    chrome,
    6,
  );
  // The lower cup follows the geometry, there is none on an integrated headset
  const lower = rig.headBottom - rig.crownRace;
  if (lower > 0.5) {
    const width = 18 + 3.4 * THREE.MathUtils.smoothstep(lower, 2, 11);
    add(cup(lower, width), rig.headBottom, -1, chrome);
  }
}

/** Head tube, its two lugs, and the tubes of the main triangle */
function addMainTriangle(
  frame: THREE.Group,
  rig: Rig,
  materials: Materials,
): void {
  const { paint, lining, chrome } = materials;
  const { headBottom, headTop, seatTube, steerUp, seatUp } = rig;
  addMesh(
    frame,
    sweep(line(rig.steer(headBottom), rig.steer(headTop)), HEAD_TUBE_RADIUS, {
      sides: 48,
    }),
    paint,
  );
  const back = rig.steerForward.clone().negate();
  const down = steerUp.clone().negate();
  const long = Math.min(31, (headTop - headBottom) / 2 - 16);
  for (const [s, axis] of [
    [headTop, down],
    [headBottom, steerUp],
  ] as const) {
    addLug(frame, materials, rig.steer(s), axis, back, {
      radius: [HEAD_TUBE_RADIUS, HEAD_TUBE_RADIUS],
      edge: slanted(14, long),
    });
  }
  const head: Cylinder = {
    point: rig.steer(0),
    axis: steerUp,
    radius: HEAD_TUBE_RADIUS + LUG,
  };
  const shell: Cylinder = {
    point: rig.bb,
    axis: v3(0, 0, 1),
    radius: SHELL_RADIUS,
  };
  const seat: Cylinder = {
    point: rig.bb,
    axis: seatUp,
    radius: TUBE_RADIUS + LUG,
  };
  const downTubeEnd = rig.steer(headBottom + 28);
  luggedTube(
    frame,
    [rig.bb, downTubeEnd],
    TUBE_RADIUS,
    [shell, head],
    materials,
  );
  luggedTube(
    frame,
    [rig.seat(seatTube - 25), rig.steer(headTop - 25)],
    TOP_TUBE_RADIUS,
    [seat, head],
    materials,
  );
  luggedTube(
    frame,
    [rig.bb, rig.seat(seatTube)],
    TUBE_RADIUS,
    [shell, null],
    materials,
  );

  // Seat lug, with the bolt which holds the seat post
  const forward = rig.seat(0, 1).sub(rig.bb);
  addLug(
    frame,
    materials,
    rig.seat(seatTube),
    seatUp.clone().negate(),
    forward,
    {
      radius: [TUBE_RADIUS, TUBE_RADIUS],
      // Its point is seen below the lug of the top tube
      edge: slanted(22, 38),
    },
  );
  const ear = (z0: number, z1: number, r: number, m: THREE.Material) =>
    addMesh(
      frame,
      sweep(
        line(rig.seat(seatTube - 9, -20, z0), rig.seat(seatTube - 9, -20, z1)),
        r,
      ),
      m,
    );
  ear(-10, 10, 5.6, paint);
  ear(-12.5, 12.5, 4, chrome);
  for (const side of [1, -1]) {
    const seat = rig.seat(seatTube - 9, -20, side * 12.5);
    const dir = v3(0, 0, side);
    addSocketHead(frame, seat, dir, [4.6, 2], [chrome, materials.black]);
  }
  addMesh(
    frame,
    sweep(
      line(rig.seat(seatTube - 9, -12), rig.seat(seatTube - 9, -20)),
      () => [8, 5],
      { roundness: 0.6 },
    ),
    paint,
  );
  // Painted bands around the seat tube
  for (const [s, half] of [
    [0.36, 4],
    [0.36, 0],
    [0.68, 4],
    [0.68, 0],
  ]) {
    const middle = seatTube * s;
    for (const shift of half ? [-half - 3, half + 3] : [0]) {
      const width = half ? 0.8 : 4;
      const band = line(
        rig.seat(middle + shift - width),
        rig.seat(middle + shift + width),
      );
      addMesh(frame, sweep(band, TUBE_RADIUS + 0.12, { sides: 48 }), lining);
    }
  }

  const direction = downTubeEnd.clone().sub(rig.bb).normalize();
  const up = v3(-direction.y, direction.x);
  const middle = rig.bb.clone().lerp(downTubeEnd, 0.56);
  for (const side of [1, -1]) {
    const logo = decal(
      "BIKE3D",
      (x, y) => {
        const a = y / TUBE_RADIUS;
        const r = TUBE_RADIUS + 0.15;
        return middle
          .clone()
          .addScaledVector(direction, side * x)
          .addScaledVector(up, r * Math.sin(a))
          .add(v3(0, 0, side * r * Math.cos(a)));
      },
      { height: 25, color: "#f3ead6", font: "italic 800 $px sans-serif" },
    );
    frame.add(logo);
  }
}

/**
 * The frame, with its fork. The rear axle, at the origin, is at the rear of
 * the track ends; it can go forward by the travel, in mm.
 */
export function createTrackFrame(
  materials: Materials,
  p: GeometryParams,
  g: BikeGeometry,
  travel: number,
): THREE.Group {
  const rig = createRig(p, g);
  const frame = new THREE.Group();
  addMainTriangle(frame, rig, materials);
  addBottomBracket(frame, rig, materials);
  addFork(frame, rig, materials);
  addHeadset(frame, rig, materials);
  addAxle(frame, rig.frontHub, 50, 5, materials);
  addRearTriangle(frame, rig, travel, materials);
  return mergeMeshes(frame);
}

/**
 * Seat post of the steel frame, where the frame is; rails: height of the ones
 * of the saddle, along the seat tube.
 */
export function createTrackSeatpost(
  materials: Materials,
  p: GeometryParams,
  g: BikeGeometry,
  rails: number,
): THREE.Group {
  const rig = createRig(p, g);
  const post = new THREE.Group();
  addSeatpost(post, rig.seat(rig.seatTube), rig.seat(rails), materials);
  return mergeMeshes(post);
}

/** Its saddle, where the frame is too */
export function createTrackSaddle(
  materials: Materials,
  p: GeometryParams,
  g: BikeGeometry,
  rails: number,
): THREE.Group {
  const head = createRig(p, g).seat(rails);
  return mergeMeshes(
    new THREE.Group().add(createLeatherSaddle(head, materials)),
  );
}

/**
 * Axle and nuts of the rear wheel, which slides in the track ends; thickness:
 * of the track ends, from the locknuts
 */
export function createRearAxle(
  materials: Materials,
  thickness = 5,
): THREE.Group {
  const axle = new THREE.Group();
  addAxle(axle, v3(0, 0), 59, thickness, materials);
  return mergeMeshes(axle);
}

/**
 * Track end, open to the rear, with a tab in each stay. The front part is
 * moved by the travel; angle: of the seat stay.
 */
function trackEnd(travel: number, angle: number): THREE.Shape {
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  /** Along the seat stay and in front of it */
  const tab = (s: number, w: number, r: number): [number, number, number] => [
    travel + 13 + s * cos + w * sin,
    20 + s * sin - w * cos,
    r,
  ];
  const shape = rounded([
    [-15, 5.1, 1],
    [travel + 5.2, 5.1, 5],
    [travel + 5.2, -5.1, 5],
    [-15, -5.1, 1],
    [-14, -13, 6],
    [4, -17, 10],
    [travel + 20, -14, 12],
    [travel + 46, -8, 2],
    [travel + 47, 3, 2],
    [travel + 27, 9, 12],
    tab(20, 4.6, 2),
    tab(20, -4.6, 2),
    [Math.min(travel, 8) - 1, 15, 14],
    [-13, 12, 5],
  ]);
  // Opening between the stays, for the screw which holds the axle
  shape.holes.push(
    rounded([
      [travel + 11.5, -6, 2.5],
      [travel + 24, -5, 4],
      [travel + 22, 5, 4],
      [travel + 14.5, 10, 3],
      [travel + 11.5, 6, 2.5],
    ]),
  );
  return shape;
}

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
  const seatStayAt = (t: number, side: number) =>
    at(13, 20, side * 61.5).lerp(
      rig.seat(rig.seatTube - 10, -9, side * SEAT_STAY_Z),
      t,
    );
  const seatStay = seatStayAt(1, 1).sub(seatStayAt(0, 1));
  const cap = 48 / seatStay.length();
  const steps = [0.0, 0.25, 0.5, 0.75].map((t) => t * (1 - cap));
  for (let i = 0; i <= 12; i++) steps.push(1 - cap + (cap * i) / 12);
  const outline = trackEnd(travel, Math.atan2(seatStay.y, seatStay.x));

  for (const side of [1, -1]) {
    // Between the tyre and the chainring, then around the sprocket
    const chainStay = curve(
      [
        stay(8, side * 21),
        stay(63, side * 26.5),
        stay(126, side * (TRACK_CHAIN_LINE - 13)),
        stay(length - 121 - travel, side * 46),
        at(36, -2, side * 61.5),
      ],
      32,
    );
    addMesh(
      group,
      sweep(chainStay, (t) => [7.5 - 1.5 * t, 11 - 4.5 * t], { sides: 20 }),
      paint,
    );
    const start = stay(8, side * 21);
    addLug(
      group,
      materials,
      start,
      stay(55, side * 25.6)
        .sub(start)
        .normalize(),
      v3(0, 1),
      {
        radius: [10.8, 7.5],
        edge: pointed(10, 16),
        parent: { point: rig.bb, axis: v3(0, 0, 1), radius: SHELL_RADIUS },
        flare: 0,
      },
    );

    // The top of the seat stays is cut by a slanted cap
    const last = steps.length - 1;
    addMesh(
      group,
      sweep(
        steps.map((t) => seatStayAt(t, side)),
        (i, angle) => {
          const t = steps[Math.round(i * last)];
          const r = 6.2 + 1 * Math.sin(Math.PI * Math.min(1, t));
          const cut = r * (1 - 1.7 * Math.max(0, (t - 1 + cap) / cap));
          const out = side * Math.cos(angle);
          return [(side * Math.min(r * out, cut)) / Math.cos(angle), r];
        },
        { sides: 20 },
      ),
      paint,
    );
    // The stays are closed by a dome on the track end
    const domes: [THREE.Vector3, number, number][] = [
      [chainStay[chainStay.length - 1], 6.5, 6],
      [seatStayAt(0.0, side), 6.2, 6.2],
    ];
    for (const [end, height, width] of domes) {
      const dome = new THREE.SphereGeometry(1, 16, 8)
        .scale(height, height, width)
        .translate(end.x, end.y, end.z);
      addMesh(group, dome, paint);
    }
    addMesh(
      group,
      plate(outline, 59, 64, 0.7, 8).translate(0, 0, side > 0 ? 0 : -123),
      chrome,
    );
    // Its screw, from the opening to the axle
    addMesh(
      group,
      sweep(line(v3(4, 0, side * 61.5), at(18, 0, side * 61.5)), 1.7),
      materials.steel,
    );
    const head = lathe(
      [
        [0, 0],
        [3.6, 0],
        [4, 0.4],
        [4, 3.6],
        [3.6, 4],
        [0, 4],
      ],
      6,
    );
    addMesh(
      group,
      aligned(head, at(12, 0, side * 61.5), v3(1)),
      materials.brushed,
    );
  }

  // Bridge between the seat stays, just above the tyre
  const clearance = rig.wheelRadius + 16;
  const hub = v3(travel);
  for (let t = 0.4; t < 0.93; t += 0.01) {
    const middle = seatStayAt(t, 0);
    if (middle.distanceTo(hub) < clearance) continue;
    addMesh(group, sweep(line(seatStayAt(t, -1), seatStayAt(t, 1)), 5), paint);
    break;
  }
}
