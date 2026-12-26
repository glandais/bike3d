import * as THREE from "three";
import { RIM_RADIUS } from "../../geometry.ts";
import type { Materials } from "../materials.ts";
import {
  Part,
  circlePath,
  disc,
  instanced,
  plate,
  rodMatrix,
  turned,
  v3,
} from "../shapes.ts";

export const FRONT_ROTOR_Z = -36;
export const REAR_ROTOR_Z = -52;
const ROTOR_RADIUS = 80;

const SPOKES = 24;
const RIM_INNER = 274;

interface HubSpec {
  /** Flange z position: non drive side, drive side */
  flanges: [number, number];
  rotorZ: number;
  halfWidth: number;
}

const FRONT_HUB: HubSpec = {
  flanges: [-22, 34],
  rotorZ: FRONT_ROTOR_Z,
  halfWidth: 50,
};
const REAR_HUB: HubSpec = {
  flanges: [-37, 17],
  rotorZ: REAR_ROTOR_Z,
  halfWidth: 71,
};

const polar = (r: number, a: number, z: number) =>
  v3(r * Math.cos(a), r * Math.sin(a), z);

function addTire(part: Part, m: Materials, width: number) {
  const r = width / 2;
  const center = RIM_RADIUS + r;
  // Tan sidewalls, and a slightly thicker black tread on the outside
  const casing: [number, number][] = [];
  const tread: [number, number][] = [];
  for (let i = 0; i < 40; i++) {
    const a = (2 * Math.PI * i) / 40;
    casing.push([center + (r - 0.6) * Math.cos(a), (r - 0.6) * Math.sin(a)]);
  }
  const half = 1.05;
  for (let i = 0; i <= 20; i++) {
    const a = -half + (2 * half * i) / 20;
    tread.push([center + r * Math.cos(a), r * Math.sin(a)]);
  }
  for (let i = 0; i <= 8; i++) {
    const a = half - (2 * half * i) / 8;
    tread.push([center + (r - 2) * Math.cos(a), (r - 2) * Math.sin(a)]);
  }
  part.solid(turned(casing, { segments: 180, crease: 1 }), m.skinwall);
  part.solid(turned(tread, { segments: 180, crease: 0.5 }), m.rubber);
}

function addRim(part: Part, m: Materials) {
  const outer: [number, number][] = [
    [316, 12.2],
    [314, 13.2],
    [304, 13.8],
    [294, 12.6],
    [284, 9],
    [277, 4.6],
    [RIM_INNER, 0],
  ];
  const profile: [number, number][] = [
    ...outer,
    ...outer
      .slice(0, -1)
      .reverse()
      .map(([r, z]): [number, number] => [r, -z]),
  ];
  part.solid(turned(profile, { segments: 180, crease: 0.7 }), m.carbon);

  // Valve
  const valve = new THREE.CylinderGeometry(2.6, 2.6, 34, 12);
  valve.translate(0, RIM_INNER - 12, 0);
  part.solid(valve, m.black);
}

function addSpokes(part: Part, m: Materials, hub: HubSpec) {
  const spokes: THREE.Matrix4[] = [];
  const nipples: THREE.Matrix4[] = [];
  for (let i = 0; i < SPOKES; i++) {
    // Shifted by half a spoke to leave room for the valve
    const rimAngle = Math.PI / 2 + ((i + 0.5) * 2 * Math.PI) / SPOKES;
    const drive = i % 2;
    const leading = Math.floor(i / 2) % 2 ? 1 : -1;
    // Two-cross lacing
    const head = polar(
      21,
      rimAngle + leading * 1.15,
      hub.flanges[drive] + leading * 2,
    );
    const nipple = polar(RIM_INNER + 4, rimAngle, drive ? 1.5 : -1.5);
    spokes.push(rodMatrix(head, nipple, 1.05));
    nipples.push(rodMatrix(nipple.clone().lerp(head, 0.05), nipple, 1.9));
  }
  const cylinder = new THREE.CylinderGeometry(1, 1, 1, 8);
  part.add(instanced(cylinder, m.spoke, spokes));
  part.add(instanced(cylinder.clone(), m.alloy, nipples));
}

function addHub(part: Part, m: Materials, hub: HubSpec) {
  const [left, right] = hub.flanges;
  const w = hub.halfWidth;
  part.solid(
    turned([
      [6, -w],
      [10, -w],
      [10, hub.rotorZ - 6],
      [17, hub.rotorZ - 5],
      [17, hub.rotorZ + 5],
      [15, left - 4],
      [24, left - 2],
      [24, left + 2],
      [14, left + 7],
      [11, (left + right) / 2],
      [14, right - 7],
      [24, right - 2],
      [24, right + 2],
      [15, right + 4],
      [10, right + 10],
      [10, w],
      [6, w],
    ]),
    m.black,
  );
}

function rotorGeometry(z: number): THREE.BufferGeometry {
  const arms = 6;
  const shape = new THREE.Shape();
  for (let i = 0; i <= 240; i++) {
    const a = (2 * Math.PI * i) / 240;
    const r = ROTOR_RADIUS - 0.9 + 0.9 * Math.cos(12 * a);
    shape[i ? "lineTo" : "moveTo"](r * Math.cos(a), r * Math.sin(a));
  }
  shape.holes.push(circlePath(0, 0, 14));
  for (let i = 0; i < arms; i++) {
    // Window between two swept arms
    const a0 = (2 * Math.PI * i) / arms + 0.09;
    const a1 = (2 * Math.PI * (i + 1)) / arms - 0.09;
    const twist = 0.5;
    const window = new THREE.Path();
    const points: THREE.Vector2[] = [];
    const add = (r: number, a: number) =>
      points.push(new THREE.Vector2(r * Math.cos(a), r * Math.sin(a)));
    for (let k = 0; k <= 10; k++) add(64, a0 + twist + ((a1 - a0) * k) / 10);
    for (let k = 0; k <= 6; k++)
      add(26, a1 - 0.12 - ((a1 - a0 - 0.24) * k) / 6);
    window.setFromPoints(points);
    shape.holes.push(window);
  }
  for (let i = 0; i < 36; i++) {
    const a = (2 * Math.PI * i) / 36;
    const r = [68.5, 72, 75.5][i % 3];
    shape.holes.push(circlePath(r * Math.cos(a), r * Math.sin(a), 1.9));
  }
  return plate(shape, z - 0.9, z + 0.9, 0, 10);
}

export function createRoadWheel(
  m: Materials,
  position: "front" | "rear",
  tireWidth: number,
): Part {
  const hub = position === "front" ? FRONT_HUB : REAR_HUB;
  const part = new Part();
  addTire(part, m, tireWidth);
  addRim(part, m);
  addSpokes(part, m, hub);
  addHub(part, m, hub);
  part.solid(rotorGeometry(hub.rotorZ), m.steel);
  part.solid(disc(20, hub.rotorZ - 4, hub.rotorZ - 1), m.black);
  return part;
}
