import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { BAR as BMC } from "../src/bike/bmc/cockpit.ts";
import { createFlatBar, flatPoints } from "../src/bike/flat-bar.ts";
import { BAR as INTEGRATED } from "../src/bike/integrated.ts";
import { createMaterials } from "../src/bike/materials.ts";
import { BAR as MERIDA } from "../src/bike/merida/parts.ts";
import { type HalfBar, barPath } from "../src/bike/metal/bars.ts";
import { addLevers } from "../src/bike/metal/brakes.ts";
import { BAR as PACER } from "../src/bike/pacer/cockpit.ts";
import {
  type BarShape,
  CUSTOM_BAR,
  fitBar,
  leverReach,
} from "../src/bike/road/cockpit.ts";
import type { GpsScreen } from "../src/bike/road/gps-screen.ts";
import { HOODS, type Shifters } from "../src/bike/road/hoods.ts";
import {
  BAR as STEAMROLLER,
  LEVERS as SURLY,
} from "../src/bike/surly/parts.ts";
import {
  BAR as BIG_BLOCK,
  LEVERS as ALLCITY,
} from "../src/bike/allcity/parts.ts";
import { curveThrough, v3 } from "../src/bike/shapes.ts";
import { BAR as TARMAC } from "../src/bike/tarmac/parts.ts";
import { BAR as VENGE } from "../src/bike/venge/parts.ts";
import {
  COCKPITS,
  DROP_SIZES,
  type BarSizes,
  FLAT_SIZES,
  INTEGRATED_SIZES,
  cockpitLimits,
} from "../src/cockpit.ts";
import { barFit } from "../src/bike/bar-fit.ts";
import { canvases } from "./canvas.ts";

/*
 * Every lever is where a usual adult hand finds it: 80 mm wide with four
 * fingers of 20 mm, whose outer side is 5 mm from the end of a flat bar. The
 * longest reaches are the ones of ISO 4210: 90 mm, then 100 mm towards the tip.
 */

canvases();
const m = createMaterials();
const [INDEX, MIDDLE] = [75, 55];
/** The hand ends there: the grip has to be as long, and the thumb starts */
const HAND = 85;
/** How far the end of the thumb goes from there, without letting the bar go */
const THUMB = 20;
const GRIP = 15.4;

/** Places along the right half of a bar, from its end */
function along(half: HalfBar) {
  const path = barPath(v3(), half, 1);
  const last = path.length - 1;
  const step = path[0].distanceTo(path[1]);
  return {
    at(s: number) {
      const i = Math.round(last - s / step);
      return { p: path[i], dir: path[i + 1].clone().sub(path[i]).normalize() };
    },
    /** Of the nearest point: its distance from the end, and how far it is */
    near(p: THREE.Vector3) {
      let [best, far] = [0, Infinity];
      path.forEach((q, i) => {
        const d = q.distanceToSquared(p);
        if (d < far) [best, far] = [i, d];
      });
      return { s: (last - best) * step, far: Math.sqrt(far) };
    },
  };
}

function withMaterials(o: THREE.Object3D, materials: THREE.Material[]) {
  o.updateMatrixWorld(true);
  const found: THREE.Mesh[] = [];
  o.traverse((mesh) => {
    if (!(mesh instanceof THREE.Mesh)) return;
    if (materials.includes(mesh.material)) found.push(mesh);
  });
  return found;
}

/** From the back of the grip to the front of the blade, at a finger */
function reachAt(
  blade: THREE.Mesh[],
  half: HalfBar,
  drop: number,
  finger: number,
): number {
  const { p, dir } = along(half).at(finger);
  const lean = THREE.MathUtils.degToRad(drop);
  const ahead = v3(Math.cos(lean), -Math.sin(lean));
  ahead.addScaledVector(dir, -ahead.dot(dir)).normalize();
  const hits = new THREE.Raycaster(p, ahead)
    .intersectObjects(blade)
    .filter(({ distance }) => distance > 25);
  assert.ok(hits.length, `no blade before the finger at ${finger}`);
  return hits[hits.length - 1].distance + GRIP;
}

const WIDTHS = cockpitLimits("road", "custom", { kind: "flat" }).barWidth;
const gps = { createMesh: () => new THREE.Object3D() } as unknown as GpsScreen;
/** How far the grips go from the end of the bar */
const GRIPS: Record<Shifters["kind"], number> = {
  trigger: 104,
  switch: 113,
  pod: 113,
};
const PLASTIC: Record<Shifters["kind"], THREE.Material[]> = {
  trigger: [m.shifter],
  switch: [m.switchShell],
  pod: [m.pod],
};

for (const barWidth of [WIDTHS[0], FLAT_SIZES.barWidth, WIDTHS[1]]) {
  const half = flatPoints({ ...FLAT_SIZES, barWidth });
  const bar = along(half);
  for (const kind of ["trigger", "switch", "pod"] as const) {
    // The shifters are at the same place with both kinds of brakes
    const rimBrakes = kind === "trigger";
    const road = { gps, shifters: { kind, left: 1, right: 11 }, rimBrakes };
    const flat = createFlatBar(m, { ...FLAT_SIZES, barWidth }, { road });
    test(`the fingers are on the levers, ${kind}, ${barWidth} mm`, () => {
      const blade = withMaterials(flat, [m.brakeBlade]);
      const reach = reachAt(blade, half, 36, INDEX);
      assert.ok(reach > 60 && reach <= 90, `index ${reach}`);
      if (!rimBrakes) return;
      const middle = reachAt(blade, half, 36, MIDDLE);
      assert.ok(middle <= 100, `middle ${middle}`);
    });

    test(`the thumb is on the shifter, ${kind}, ${barWidth} mm`, () => {
      let [end, clear] = [Infinity, Infinity];
      const p = v3();
      for (const mesh of withMaterials(flat, PLASTIC[kind])) {
        const { position } = mesh.geometry.attributes;
        for (let i = 0; i < position.count; i += 7) {
          p.fromBufferAttribute(position as THREE.BufferAttribute, i);
          p.applyMatrix4(mesh.matrixWorld);
          if (p.z < 0) continue;
          const { s, far } = bar.near(p);
          end = Math.min(end, s);
          if (s < GRIPS[kind]) clear = Math.min(clear, far - GRIP - 1.2);
        }
      }
      assert.ok(end > HAND - 5 && end < HAND + THUMB, `${end}`);
      assert.ok(clear > 1, `the grip is ${clear} mm from it`);
    });
  }

  for (const kind of ["trigger", "switch", "pod"] as const)
    test(`the grips go up to the controls, ${kind}, ${barWidth} mm`, () => {
      const p = v3();
      let from = 0;
      const flat = createFlatBar(
        m,
        { ...FLAT_SIZES, barWidth },
        {
          road: {
            gps,
            shifters: { kind, left: 0, right: 1 },
            rimBrakes: false,
          },
        },
      );
      for (const mesh of withMaterials(flat, [m.tape])) {
        const { position } = mesh.geometry.attributes;
        for (let i = 0; i < position.count; i++) {
          p.fromBufferAttribute(position as THREE.BufferAttribute, i);
          p.applyMatrix4(mesh.matrixWorld);
          const { s, far } = bar.near(p);
          if (p.z > 0 && far < GRIP + 2) from = Math.max(from, s);
        }
      }
      // Without the ring of their inner end
      assert.ok(Math.abs(from - GRIPS[kind] + 9) < 2.5, `${from}`);
      assert.ok(from > HAND + 8, `${from}`);
      // The clamp of the brake is beside them, not in them: the main lever of the
      // shifter with a cable is in between
      let clamp = Infinity;
      for (const mesh of withMaterials(flat, [m.brakeBody, m.brakeCap])) {
        const { position } = mesh.geometry.attributes;
        for (let i = 0; i < position.count; i++) {
          p.fromBufferAttribute(position as THREE.BufferAttribute, i);
          p.applyMatrix4(mesh.matrixWorld);
          const { s, far } = bar.near(p);
          if (p.z > 0 && far < GRIP + 1.2) clamp = Math.min(clamp, s);
        }
      }
      assert.ok(
        clamp > GRIPS[kind] - 0.5 &&
          clamp < GRIPS[kind] + (kind === "trigger" ? 24 : 6),
        `${clamp}`,
      );
    });
}

for (const [name, own, usual, levers] of [
  ["Surly Steamroller", STEAMROLLER, COCKPITS.steamroller.usual, SURLY],
  ["All-City Big Block", BIG_BLOCK, COCKPITS["big-block"].usual, ALLCITY],
] as const) {
  test(`the fingers are on the levers of the ${name}`, () => {
    for (const barWidth of [WIDTHS[0], usual.barWidth, WIDTHS[1]]) {
      const half = own.map(barFit(own, usual, { ...usual, barWidth }));
      const group = new THREE.Group();
      addLevers(group, m, v3(), half, levers);
      const blade = withMaterials(group, [m.leverBlade]);
      const index = reachAt(blade, half, levers.drop, INDEX);
      const middle = reachAt(blade, half, levers.drop, MIDDLE);
      assert.ok(index <= 90, `index ${index}, ${barWidth}`);
      assert.ok(middle <= 100, `middle ${middle}, ${barWidth}`);
    }
  });
}

const { barReach, barFlare } = cockpitLimits("road", "custom", {
  kind: "drop",
});
const BARS: [string, BarShape, BarSizes][] = [
  ["custom", CUSTOM_BAR, DROP_SIZES],
  ["Tarmac", TARMAC, COCKPITS["tarmac-sl8"].usual],
  ["Venge", VENGE, COCKPITS.venge.usual],
  ["Scultura", MERIDA, COCKPITS.scultura.usual],
  ["Teammachine", BMC, COCKPITS.teammachine.usual],
  ["Pacer", PACER, COCKPITS.pacer.usual],
  ["one-piece", INTEGRATED, INTEGRATED_SIZES],
];
/** Where the palm lies on each hood, between its mouth and its horn */
const PALMS: Record<keyof typeof HOODS, [number, number][]> = {
  di2: [
    [5, 24],
    [54, 23.2],
  ],
  sram: [
    [-20, 28],
    [23, 36.6],
  ],
  sti: [
    [-15, 35],
    [15, 41],
  ],
  custom: [
    [0, 22.5],
    [45, 12.8],
  ],
};

for (const [name, bar, usual] of BARS) {
  test(`the hoods are on the bar and level, ${name}`, () => {
    const points = curveThrough(bar.points.map((p) => v3(...p))).getPoints(400);
    const far = Math.min(...points.map((p) => p.distanceTo(v3(...bar.lever))));
    assert.ok(far < 4, `${far} mm from the bar`);
    for (const key of Object.keys(HOODS) as (keyof typeof HOODS)[]) {
      const [[ax, ay], [bx, by]] = PALMS[key];
      const { pitch = 0 } = HOODS[key] as { pitch?: number };
      const slope = Math.atan2(by - ay, bx - ax) + bar.angle + pitch;
      const degrees = THREE.MathUtils.radToDeg(slope);
      assert.ok(Math.abs(degrees) < 10, `${key} ${degrees}`);
    }
  });

  test(`the fingers reach the blades from the drops, ${name}`, () => {
    for (const hood of Object.values(HOODS))
      for (const reach of [barReach[0], usual.barReach, barReach[1]])
        for (const flare of [barFlare[0], usual.barFlare, barFlare[1]]) {
          const sizes = { ...usual, barReach: reach, barFlare: flare };
          const found = leverReach(hood, fitBar(bar, usual, sizes));
          // The screw of the reach is at its end on the shortest bar
          const longest = reach === barReach[0] ? 95 : 90.5;
          assert.ok(found.reach <= longest, `${reach} ${found.reach}`);
          assert.ok(found.reach > 60, `${reach} ${found.reach}`);
        }
  });
}
