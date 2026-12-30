import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { createHoses } from "../src/bike/bmc/hoses.ts";
import { Loom } from "../src/bike/housings.ts";
import { createMaterials } from "../src/bike/materials.ts";
import { createRoadHoses } from "../src/bike/road/hoses.ts";
import { usualCockpit, type Cockpit } from "../src/cockpit.ts";
import {
  ROAD_PARAMS,
  computeGeometry,
  type GeometryParams,
} from "../src/geometry.ts";
import { ownParts } from "../src/parts.ts";
import { PRESETS } from "../src/presets.ts";
import { type Rod, type Vec3, bendRod, tightest } from "../src/sim/rod.ts";

const lengthOf = (points: Vec3[]) =>
  points
    .slice(1)
    .reduce(
      (sum, p, i) => sum + Math.hypot(...p.map((v, c) => v - points[i][c])),
      0,
    );

const HALF_TURN: Rod = {
  from: { point: [0, 0, 0], direction: [1, 0, 0] },
  to: { point: [0, 0, 100], direction: [-1, 0, 0] },
  route: [
    [40, 0, 20],
    [50, 0, 50],
    [40, 0, 80],
  ],
  length: 50 * Math.PI,
  radius: 2.5,
};

test("a rod which turns back makes a round loop of its length", () => {
  const points = bendRod(HALF_TURN);
  assert.ok(Math.abs(lengthOf(points) - HALF_TURN.length) < 1);
  assert.deepEqual(points[0], HALF_TURN.from.point);
  assert.deepEqual(points.at(-1), HALF_TURN.to.point);
  for (const [x, , z] of points) {
    assert.ok(Math.abs(Math.hypot(x, z - 50) - 50) < 2);
  }
});

test("a rod keeps its directions at both ends", () => {
  const points = bendRod(HALF_TURN);
  const [a, b] = [points[1], points.at(-2)!];
  assert.ok(a[0] > 5 && Math.abs(a[2]) < 0.01);
  assert.ok(b[0] > 5 && Math.abs(b[2] - 100) < 0.01);
});

test("a longer rod goes farther, and hangs under its weight", () => {
  const near = Math.max(...bendRod(HALF_TURN).map(([x]) => x));
  const long = bendRod({ ...HALF_TURN, length: 400 });
  assert.ok(Math.max(...long.map(([x]) => x)) > near + 30);
  assert.ok(Math.min(...long.map(([, y]) => y)) < -1);
});

test("a rod lies on a solid instead of going through it", () => {
  const wall = (x: number) => 40 - x;
  const points = bendRod({ ...HALF_TURN, length: 180, solids: [wall] });
  for (const [x] of points) assert.ok(x < 40 - 2.5 + 0.5);
});

const bmc = PRESETS.find(({ model }) => model === "teammachine")!;
const SHAPES: Partial<GeometryParams>[] = [
  {},
  { stack: 470, reach: 430 },
  { stack: 650, reach: 300 },
  { headtubeAngle: 68 },
  { headtubeAngle: 80 },
  { forkLength: 480 },
];

/** With the usual frame */
const COCKPITS: Partial<Cockpit>[] = [
  { kind: "flat" },
  { spacers: 0 },
  { spacers: 0, stemAngle: -20 },
  { kind: "flat", spacers: 30, barWidth: 760 },
  { spacers: 30, stemLength: 130, stemAngle: 10 },
  { barWidth: 460, barReach: 90, barFlare: 20 },
];
const FITS = [
  ...SHAPES.map((shape) => ({ shape, cockpit: {} as Partial<Cockpit> })),
  ...COCKPITS.map((cockpit) => ({ shape: {}, cockpit })),
];

for (const [name, model, params, create] of [
  ["custom road bike", "custom", ROAD_PARAMS, createRoadHoses],
  ["BMC", "teammachine", bmc.params, createHoses],
] as const) {
  test(`the housings of the ${name} fit any frame and cockpit`, (t) => {
    const lines: THREE.Vector3[][] = [];
    const { draw } = Loom.prototype;
    t.mock.method(
      Loom.prototype,
      "draw",
      function (this: Loom, ...args: Parameters<typeof draw>) {
        lines.push(args[0]);
        draw.apply(this, args);
      },
    );
    const m = createMaterials();
    for (const { shape, cockpit } of FITS) {
      const fitted = {
        ...usualCockpit("road", model, cockpit.kind),
        ...cockpit,
      };
      for (const [control, count] of [
        ["cable", 4],
        ["wireless", 2],
      ] as const) {
        lines.length = 0;
        const geometry = computeGeometry({ ...params, ...shape });
        create(
          m,
          geometry,
          control,
          fitted,
          false,
          ownParts("road", model, fitted.kind),
        );
        assert.equal(lines.length, count);
        for (const line of lines) {
          assert.ok(tightest(line.map((p) => p.toArray())) > 25);
        }
        // They do not go through each other
        lines.forEach((line, i) => {
          for (const other of lines.slice(0, i)) {
            for (const p of line.slice(3, -3)) {
              assert.ok(other.every((q) => p.distanceTo(q) > 3.5));
            }
          }
        });
      }
    }
  });
}
