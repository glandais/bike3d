import * as THREE from "three";
import { along, type BikeGeometry } from "../../geometry.ts";
import { artwork, decal } from "../decals.ts";
import type { Materials } from "../materials.ts";
import { toGeometry } from "../road/blend.ts";
import type { Skins } from "../road/skins.ts";
import { at, v3 } from "../shapes.ts";
import { addSeatClamp, addShell, addTrackEnds } from "../track-parts.ts";
import { addAxle } from "../track/frame.ts";
import { addMesh, aligned, lathe, mergeMeshes } from "../tubes.ts";
import {
  APPROVED,
  BLUE,
  LOOK,
  MODEL_NAME,
  RED,
  SIZE,
  TOP_COLORS,
  WHITE,
  YELLOW,
} from "./artwork.ts";
import { projector } from "./project.ts";
import { DOWN_TUBE, SHELL_RADIUS, downTubeLine } from "./skins.ts";

/** Height of the cap of the headset, above the head tube */
export const HEADSET = 19;
/** Radius of the seatpost */
export const POST_RADIUS = 15.6;
/** Half width of the fork inside, and thickness of its tips */
const FORK_INSIDE = 50;
const FORK_TIP = 9.3;

/**
 * Frame, fork and headset. The rear axle, at the origin, is at the rear of the
 * track ends; it can go forward by the travel, in mm.
 */
export function createLookFrame(
  materials: Materials,
  g: BikeGeometry,
  { frame, fork }: Skins,
  travel: number,
): THREE.Group {
  const group = new THREE.Group();
  const skin = toGeometry(frame);
  addMesh(group, skin, materials.paint);
  addMesh(group, toGeometry(fork), materials.paint);
  addMarkings(group, g, skin, travel);
  const details = new THREE.Group();
  addTrackEnds(details, travel, materials);
  addShell(details, g, SHELL_RADIUS, materials);
  addSeatClamp(details, g, POST_RADIUS, materials);
  addHeadset(details, g, materials);
  addAxle(details, at(g.f), FORK_INSIDE, FORK_TIP, materials);
  group.add(mergeMeshes(details));
  return group;
}

function addMarkings(
  group: THREE.Group,
  g: BikeGeometry,
  skin: THREE.BufferGeometry,
  travel: number,
): void {
  const { start, dir, up, length } = downTubeLine(g);
  // The logo ends before the head tube; it is smaller on a short tube
  const logoEnd = length - 52;
  const logo = Math.min(436, logoEnd - 90);
  const scale = logo / 436;
  const logoStart = logoEnd - logo;
  const bands = [
    [18, logoStart + 24 * scale, RED],
    [logoStart + 31 * scale, logoStart + 254 * scale, YELLOW],
    [logoStart + 260 * scale, logoStart + 334 * scale, WHITE],
    [logoStart + 340 * scale, logoStart + 414 * scale, BLUE],
  ] as const;

  for (const side of [1, -1]) {
    const forward = v3(dir.x, dir.y).multiplyScalar(side);
    const onTube = projector(skin, forward, v3(up.x, up.y));
    /** Middle of a drawing, from the start of the tube and above its axis */
    const place = (s: number, above: number) => {
      const p = at(along(along(start, dir, s), up, above));
      const [a, b] = [p.dot(forward), p.x * up.x + p.y * up.y];
      return (x: number, y: number) => onTube(a + x, b + y);
    };
    group.add(
      artwork(
        LOOK,
        place(logoStart + logo / 2, 0.28 * DOWN_TUBE),
        43 * scale,
        logo,
      ),
      ...bands.map(([a, b, color]) =>
        artwork(color, place((a + b) / 2, -0.585 * DOWN_TUBE), 5.2, b - a),
      ),
    );

    // Along the chain stay
    const lean = -0.018;
    const right = v3(side * Math.cos(lean), side * Math.sin(lean));
    const above = v3(-Math.sin(lean), Math.cos(lean));
    const onStay = projector(skin, right, above);
    const name = v3(travel + 46 + 97, -25.8);
    group.add(
      artwork(
        MODEL_NAME,
        (x, y) => onStay(name.dot(right) + x, name.dot(above) + y),
        20.4,
      ),
    );
  }

  // Same stripes on the top tube, from the seat tube
  const from = along(g.j, g.seatAxis, -68);
  const to = along(g.s, g.steerAxis, 32);
  const topLength = Math.hypot(to.x - from.x, to.y - from.y);
  const topDir = v3((to.x - from.x) / topLength, (to.y - from.y) / topLength);
  const acrossTop = v3(0, 0, -1);
  const onTop = projector(skin, topDir, acrossTop);
  const [first, last] = [38, topLength - 44];
  const origin = at(from).dot(topDir) + first;
  for (const [i, [a, b]] of [
    [0, 0.262],
    [0.274, 0.694],
    [0.706, 0.838],
    [0.85, 1],
  ].entries()) {
    const color = TOP_COLORS[i];
    const size = last - first;
    const middle = origin + ((a + b) / 2) * size;
    group.add(
      artwork(color, (x, y) => onTop(middle + x, y), 6, (b - a) * size),
    );
  }

  // Upwards on the front of the head tube
  const headUp = v3(-g.steerAxis.x, -g.steerAxis.y);
  const onHead = projector(skin, headUp, LEFT_OF_FRONT);
  const tall = Math.min(100, g.headTubeLength - 22);
  const headMiddle = at(along(g.s, g.steerAxis, g.headTubeLength * 0.47));
  if (tall > 30) {
    group.add(
      artwork(
        LOOK,
        (x, y) => onHead(headMiddle.dot(headUp) + x, y),
        0.165 * tall,
        tall,
      ),
    );
  }

  // Stickers below the top tube and above the crankset, on the front of the tube
  const seatUp = v3(g.seatAxis.x, g.seatAxis.y);
  const front = v3(g.seatAxis.y, -g.seatAxis.x);
  const beside = seatUp.clone().cross(front);
  // The top tube and the down tube are in front
  const limit = at(g.bb).dot(front) + 40;
  const onSeat = projector(skin, beside, seatUp, limit);
  const seatLength = Math.hypot(g.j.x - g.bb.x, g.j.y - g.bb.y);
  for (const [sticker, height, size] of [
    [APPROVED, seatLength - 134, 22],
    [SIZE, 172, 19],
  ] as const) {
    const p = at(along(g.bb, g.seatAxis, height));
    const [a, b] = [p.dot(beside), p.dot(seatUp)];
    group.add(artwork(sticker, (x, y) => onSeat(a + x, b + y), size));
  }
}

/** Upper side of a text going up along the front, seen from the front */
const LEFT_OF_FRONT = v3(0, 0, 1);

/** Conical cap above the head tube, and the joint of the fork */
function addHeadset(
  group: THREE.Group,
  g: BikeGeometry,
  { black, anodized }: Materials,
): void {
  const up = v3(-g.steerAxis.x, -g.steerAxis.y);
  const cap: [number, number][] = [
    [0, 0],
    [20, 0],
    [20.4, 0.6],
    [20.4, 3],
    [19.6, 4],
    [17.8, 13],
    [17.6, HEADSET - 0.6],
    [17, HEADSET],
    [0, HEADSET],
  ];
  addMesh(group, aligned(lathe(cap, 48), at(g.s), up), anodized);
  // Name of the headset, on both sides
  const forward = v3(g.steerNormal.x, g.steerNormal.y);
  for (const side of [1, -1]) {
    group.add(
      decal(
        "FSA",
        (x, y) => {
          const s = 8.6 + y;
          const r = 19.6 - (s - 4) * 0.2 + 0.2;
          const a = x / r;
          return at(g.s)
            .addScaledVector(up, s)
            .addScaledVector(forward, side * r * Math.sin(a))
            .add(v3(0, 0, side * r * Math.cos(a)));
        },
        { height: 8, color: "#d5d8da", font: "italic 900 $px sans-serif" },
      ),
    );
  }
  const joint: [number, number][] = [
    [0, -2],
    [21.6, -2],
    [21.6, 3],
    [0, 3],
  ];
  addMesh(group, aligned(lathe(joint, 48), at(g.c), up), black);
}
