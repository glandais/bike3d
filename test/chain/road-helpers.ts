import { shiftingSprocket } from "../../src/bike/road/drivetrain.ts";
import { ROAD_PARAMS as BIKE, computeGeometry } from "../../src/geometry.ts";
import { GROUPSETS, roadParts } from "../../src/groupsets.ts";
import { PITCH, pitchRadius } from "../../src/sim/chain.ts";
import { RoadDrive } from "../../src/sim/road/drive.ts";
import type { RoadParts } from "../../src/sim/road/parts.ts";
import type { Stack } from "../../src/sim/road/stack.ts";

/** Half thickness of the chainrings, mm */
const RING_HALF = 0.95;
/** Side plates as they are drawn, for a chain of 10 mm: see bike/chain.ts */
const INNER = { near: 2.05, far: 3.35 };
const OUTER = { near: 3.4, far: 4.7 };
/** Lower edge of a plate: along the link, then its half height, mm */
const EDGE = [0, 0.25, 0.5, 0.75, 1].map((t) => [
  t * PITCH,
  t === 0.5 ? 2.9 : t % 1 ? 3.4 : 4.2,
]);

type Polygon = [number, number][];

export interface Cut {
  /** How deep a plate is in a tooth, mm */
  depth: number;
  /** The link which climbs on a sprocket or leaves it, by its lowered tooth */
  gate: boolean;
  text: string;
}

/** How deep a point is in a polygon, 0 outside */
function inside(polygon: Polygon, x: number, y: number): number {
  let odd = false;
  let least = Infinity;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = polygon[i];
    const [xj, yj] = polygon[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) {
      odd = !odd;
    }
    const [dx, dy] = [xj - xi, yj - yi];
    const t = ((x - xi) * dx + (y - yi) * dy) / (dx * dx + dy * dy || 1);
    const c = Math.max(0, Math.min(1, t));
    least = Math.min(least, Math.hypot(x - xi - c * dx, y - yi - c * dy));
  }
  return odd ? least : 0;
}

/** Looks for the plates of the chain in the teeth, as both are drawn */
export function createCutFinder(drive: RoadDrive, parts: RoadParts) {
  const narrow = parts.chain.width / 10;
  const outlines = (stack: Stack, kind: "cog" | "chainring") =>
    stack.sprockets.map((_, i) =>
      shiftingSprocket(stack.sprockets, i, kind, [])
        .getPoints()
        .map(({ x, y }): [number, number] => [x, y]),
    );
  const stacks = [
    {
      stack: drive.rings,
      name: "ring",
      half: RING_HALF,
      outlines: outlines(drive.rings, "chainring"),
    },
    {
      stack: drive.cassette,
      name: "cog",
      half: parts.cogThickness / 2,
      outlines: outlines(drive.cassette, "cog"),
    },
  ];
  /** The deepest cuts now: of the links on their sprocket, then of the others */
  return (): [Cut, Cut] => {
    const { pins, crank, sprocket } = drive.pose;
    const none = { depth: 0, text: "" };
    const worst: [Cut, Cut] = [
      { ...none, gate: false },
      { ...none, gate: true },
    ];
    for (const { stack, name, half, outlines } of stacks) {
      const rotation = name === "ring" ? crank : sprocket;
      const { center, sprockets } = stack;
      const biggest = pitchRadius(sprockets[sprockets.length - 1].teeth) + 9;
      for (let i = 0; i < drive.links; i++) {
        const j = (i + 1) % drive.links;
        const [ax, ay, az] = [0, 1, 2].map((k) => pins[3 * i + k]);
        const [bx, by, bz] = [0, 1, 2].map((k) => pins[3 * j + k]);
        if (Math.hypot(ax - center.x, ay - center.y) > biggest) continue;
        const length = Math.hypot(bx - ax, by - ay);
        const [ux, uy] = [(bx - ax) / length, (by - ay) / length];
        const plates = i % 2 ? OUTER : INNER;
        const [first, second] = [stack.sprocketOf(i), stack.sprocketOf(j)];
        const climbs = i === stack.climbing || j === stack.climbing;
        sprockets.forEach((s, k) => {
          // One end only is on this sprocket: the other is beside it
          const passing =
            (first === k) !== (second === k) ||
            (climbs && (k === stack.target || k === stack.newest));
          const radius = pitchRadius(s.teeth);
          for (const [along, height] of EDGE) {
            const t = along / PITCH;
            // The lower edge: the chain turns clockwise around the teeth
            const x = ax + (bx - ax) * t + uy * height - center.x;
            const y = ay + (by - ay) * t - ux * height - center.y;
            if (Math.hypot(x, y) > radius + 3.4) continue;
            const middle = az + (bz - az) * t;
            for (const side of [-1, 1]) {
              const near = middle + side * plates.near * narrow;
              const far = middle + side * plates.far * narrow;
              const lateral = Math.min(
                Math.max(near, far) - (s.z - half),
                s.z + half - Math.min(near, far),
              );
              if (lateral <= worst[Number(passing)].depth) continue;
              const a = -rotation - s.offset;
              const depth = Math.min(
                lateral,
                inside(
                  outlines[k],
                  x * Math.cos(a) - y * Math.sin(a),
                  x * Math.sin(a) + y * Math.cos(a),
                ),
              );
              if (depth <= worst[Number(passing)].depth) continue;
              const text = `${name} ${s.teeth}, link ${i}, ${t} of it, at ${x.toFixed(1)}, ${y.toFixed(1)}, ${(middle - s.z).toFixed(2)} mm aside`;
              worst[Number(passing)] = { depth, gate: passing, text };
            }
          }
        });
      }
    }
    return worst;
  };
}

export const geometry = computeGeometry(BIKE);
export const FRAME = 1 / 240;

export function createDrive(
  groupset: string,
  ring: number,
  cog: number,
  rpm = 80,
) {
  const { usual } = GROUPSETS.find((g) => g.id === groupset)!;
  const parts = roadParts({ groupset, ...usual });
  const drive = new RoadDrive();
  drive.configure(geometry, parts, ring, cog);
  drive.launch(rpm);
  const go = (seconds: number, wanted = rpm, seen = () => {}) => {
    for (let t = 0; t < seconds; t += FRAME) {
      drive.step(FRAME, wanted);
      seen();
    }
  };
  return { drive, parts, go };
}
