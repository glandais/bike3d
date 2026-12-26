import * as THREE from "three";
import { TRACK_CHAIN_LINE, pitchRadius } from "../../sim/chain.ts";
import { arcDecal } from "../decals.ts";
import type { Materials } from "../materials.ts";
import { v3 } from "../shapes.ts";
import { teethShape } from "../teeth.ts";
import { addMesh, circle, curve, lathe, line, plate, sweep } from "../tubes.ts";

/** Largest usual bolt circle fitting in the chainring */
function boltCircle(teeth: number): number {
  if (teeth >= 42) return 144;
  if (teeth >= 38) return 130;
  if (teeth >= 34) return 110;
  return 94;
}

export function createTrackSprocket(
  materials: Materials,
  teeth: number,
): THREE.Group {
  const group = new THREE.Group();
  const radius = pitchRadius(teeth);
  const shape = teethShape(teeth);
  const bore = Math.min(17, radius - 9);
  shape.holes.push(circle(0, 0, bore));
  addMesh(
    group,
    plate(shape, TRACK_CHAIN_LINE - 1.5, TRACK_CHAIN_LINE + 1.5, 0.6),
    materials.steel,
  );
  // Threaded carrier, then the lockring
  addMesh(
    group,
    lathe([
      [bore, 34],
      [bore, TRACK_CHAIN_LINE + 1],
    ]),
    materials.brushed,
  );
  addMesh(
    group,
    lathe([
      [bore + 1.5, TRACK_CHAIN_LINE + 1.5],
      [bore + 1.5, TRACK_CHAIN_LINE + 4],
      [bore + 0.5, TRACK_CHAIN_LINE + 5],
      [8, TRACK_CHAIN_LINE + 5],
    ]),
    materials.black,
  );
  if (radius > 27) {
    const text = { height: 5, color: "#111" };
    group.add(
      arcDecal(
        teeth + "T",
        Math.PI / 2,
        radius - 6.8,
        1,
        () => TRACK_CHAIN_LINE + 1.5,
        text,
      ),
    );
  }
  return group;
}

function addCrankArm(
  group: THREE.Object3D,
  crankLength: number,
  materials: Materials,
): void {
  const path = curve(
    [v3(0, 0, 53), v3(50, 0, 54.5), v3(110, 0, 59), v3(crankLength, 0, 62)],
    30,
  );
  addMesh(
    group,
    sweep(path, (t) => [6.8 - t, 13.5 - 3.5 * t], {
      sides: 32,
      roundness: 0.6,
    }),
    materials.polished,
  );
  const boss = (r: number, z0: number, z1: number) =>
    lathe([
      [0, z0],
      [r - 1.5, z0],
      [r, z0 + 1.5],
      [r, z1 - 1.5],
      [r - 1.5, z1],
      [0, z1],
    ]);
  addMesh(group, boss(18, 44, 61), materials.polished);
  addMesh(
    group,
    boss(12.5, 55.5, 68.5).translate(crankLength, 0, 0),
    materials.polished,
  );
  addMesh(group, boss(9.5, 58, 62.5), materials.black);
}

/** Chainring, spider, crank arms and axle, turning around the origin */
export function createTrackCrankset(
  materials: Materials,
  teeth: number,
  crankLength: number,
): THREE.Group {
  const group = new THREE.Group();
  const radius = pitchRadius(teeth);
  const bolts = boltCircle(teeth) / 2;
  const shape = teethShape(teeth);
  shape.holes.push(circle(0, 0, bolts - 7));
  addMesh(
    group,
    plate(shape, TRACK_CHAIN_LINE - 1.5, TRACK_CHAIN_LINE + 1.5, 0.6),
    materials.brushed,
  );
  // One of the 5 spider arms is behind the crank
  for (let i = 0; i < 5; i++) {
    const a = (i * 2 * Math.PI) / 5;
    const at = (r: number, z: number) =>
      v3(r * Math.cos(a), r * Math.sin(a), z);
    addMesh(
      group,
      sweep(
        line(at(8, 47.5), at(bolts + 5, 45.4), 12),
        (t) => [3.6 - 1.7 * t, 12 - 5.5 * t],
        { roundness: 0.6 },
      ),
      materials.polished,
    );
    const bolt = at(bolts, 0);
    addMesh(
      group,
      lathe([
        [0, 38.5],
        [5, 38.5],
        [5, 47.6],
        [4, 48.4],
        [2.4, 48.4],
        [2.4, 47],
        [0, 47],
      ]).translate(bolt.x, bolt.y, 0),
      materials.chrome,
    );
  }
  const text = { height: 8, color: "#222", font: "bold $px serif" };
  // On small chainrings there is no room between the bolts and the teeth
  if (radius - bolts > 20) {
    group.add(
      arcDecal(
        teeth + "T",
        0.63,
        radius - 12,
        1,
        () => TRACK_CHAIN_LINE + 1.5,
        text,
      ),
    );
  }

  addMesh(
    group,
    sweep(line(v3(0, 0, -50), v3(0, 0, 50)), 8.5),
    materials.steel,
  );
  addCrankArm(group, crankLength, materials);
  const left = new THREE.Group();
  left.rotation.z = Math.PI;
  left.scale.z = -1;
  addCrankArm(left, crankLength, materials);
  group.add(left);
  return group;
}

/** Quill pedal with its toe clip, on the drive side, axle on the z axis */
export function createTrackPedal(materials: Materials): THREE.Group {
  const pedal = new THREE.Group();
  addMesh(pedal, sweep(line(v3(0, 0, 66), v3(0, 0, 84)), 4.5), materials.steel);
  addMesh(
    pedal,
    lathe([
      [0, 80],
      [12, 80],
      [9.5, 90],
      [8.5, 120],
      [10.5, 146],
      [10.5, 158],
      [8, 161],
      [0, 161],
    ]),
    materials.polished,
  );
  const bar = (a: THREE.Vector3, b: THREE.Vector3, z: number, h: number) =>
    addMesh(
      pedal,
      sweep(line(a, b), () => [z, h], {
        roundness: 0.3,
        ref: Math.abs(b.z - a.z) > 1 ? v3(1, 0, 0) : v3(0, 0, 1),
      }),
      materials.brushed,
    );
  for (const x of [-33, 33]) bar(v3(x, 0, 82), v3(x, 0, 160), 1.2, 8);
  for (const z of [85, 152]) bar(v3(-33, 0, z), v3(33, 0, z), 2, 5);

  for (const z of [104, 132]) {
    const clip = curve(
      [
        v3(34, -4, z),
        v3(62, 0, z),
        v3(92, 12, 118 + (z - 118) * 0.8),
        v3(94, 34, 118 + (z - 118) * 0.5),
        v3(62, 52, 118 + (z - 118) * 0.35),
        v3(12, 66, 118 + (z - 118) * 0.35),
      ],
      40,
    );
    addMesh(
      pedal,
      sweep(clip, () => [3, 0.9], { sides: 12 }),
      materials.chrome,
    );
  }
  const strap: THREE.Vector3[] = [];
  for (let i = 0; i <= 48; i++) {
    const a = (i / 48) * 2 * Math.PI;
    strap.push(
      v3(
        8,
        28 + 38 * Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** 0.8,
        118 + 45 * Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.7,
      ),
    );
  }
  addMesh(
    pedal,
    sweep(strap, () => [5.5, 1.1], { sides: 12, ref: v3(1, 0, 0) }),
    materials.leather,
  );
  return pedal;
}
