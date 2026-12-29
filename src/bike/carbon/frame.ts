import * as THREE from "three";
import { along, type BikeGeometry, distance } from "../../geometry.ts";
import type { Materials } from "../materials.ts";
import { Printer } from "../metal/printer.ts";
import type { Tube } from "../road/blend.ts";
import type { CaliperName } from "../road/calipers.ts";
import { addFrontAxle, addRearAxle } from "../road/frame.ts";
import { type Skins, LATERAL, toGeometry } from "../road/skins.ts";
import {
  Part,
  addSocketHead,
  at,
  curveThrough,
  ellipse,
  sweep,
  v3,
} from "../shapes.ts";
import { type CarbonShape, GAP, carbonFork, carbonFrame } from "./skins.ts";

export type CarbonTubes = ReturnType<typeof carbonFrame> & {
  blades: Tube;
};

export interface CarbonFrameOptions {
  shape: CarbonShape;
  /** Screws of the bottle cages, from the bottom bracket */
  bosses: { seat: number[]; down: number[] };
  /** Around the seatpost: see addGasket */
  gasket: Gasket;
  /** Printed on the frame, then on the fork */
  marks?: (frame: Printer, fork: Printer, tubes: CarbonTubes) => void;
  more?: (part: Part, tubes: CarbonTubes) => void;
}

/** Rubber cover of the seat clamp, half sizes as for a tube */
export interface Gasket {
  rear: number;
  front: number;
  width: number;
  height: number;
  /** Length of its tongue on the top tube, 0: none */
  tongue: number;
  /** Of the tongue, above the top tube alone */
  raise?: number;
}

function addGasket(
  part: Part,
  m: Materials,
  g: BikeGeometry,
  { top }: CarbonTubes,
  { rear, front, width, height, tongue, raise = 0 }: Gasket,
): void {
  const collar = part.solid(
    sweep(curveThrough([v3(0, 0, -1), v3(0, 0, height)]), {
      side: v3(1),
      section: ellipse((rear + front) / 2, width, 2.3),
      segments: 2,
      radial: 48,
    }),
    m.rubber,
  );
  const { x, y } = g.seatAxis;
  collar.quaternion.setFromRotationMatrix(
    new THREE.Matrix4().makeBasis(v3(y, -x), v3(0, 0, -1), v3(x, y)),
  );
  collar.position.copy(at(g.j)).addScaledVector(v3(y, -x), (front - rear) / 2);
  if (!tongue) return;
  // Lies on the top tube
  const start = (front - 6) / top.length;
  const points = Array.from({ length: 9 }, (_, i) => {
    const t = start + ((tongue + 6) * i) / 8 / top.length;
    const { axis, out } = top.point(Math.max(0.001, t), Math.PI / 2);
    return axis.addScaledVector(out, 1 + raise / out.length());
  });
  part.solid(
    sweep(curveThrough(points), {
      side: LATERAL,
      section: (t, a) => {
        const end = Math.sqrt(
          Math.max(0, 1 - Math.max(0, (t - 0.6) / 0.4) ** 2),
        );
        return [0.62 * width * end * Math.cos(a), 1.8 * end * Math.sin(a)];
      },
      segments: 24,
      radial: 24,
    }),
    m.rubber,
  );
}

/** Carbon frame and its fork, with their thru axles and disc brakes */
export function createCarbonFrame(
  m: Materials,
  g: BikeGeometry,
  skins: Skins,
  caliper: CaliperName,
  { shape, bosses, gasket, marks, more }: CarbonFrameOptions,
): Part {
  const part = new Part();
  const [frame, fork] = [skins.frame, skins.fork].map(toGeometry);
  part.solid(frame, m.paint);
  part.solid(fork, m.paint);
  const { blades, middle, length, mountDir } = carbonFork(shape, g);
  const tubes = { ...carbonFrame(shape, g), blades };

  // Seal between the head tube and the fork
  const { edges, exponent } = shape.fork.race;
  const [, front, rear, width] = edges[0];
  const seal = part.solid(
    sweep(curveThrough([v3(0, 0, -2), v3(0, 0, GAP + 2)]), {
      side: v3(1),
      section: ellipse((front + rear) / 2 - 1.2, width - 1.2, exponent),
      segments: 2,
      radial: 48,
    }),
    m.black,
  );
  seal.position.copy(at(along(g.c, g.steerNormal, (front - rear) / 2)));
  seal.quaternion.setFromRotationMatrix(
    new THREE.Matrix4().makeBasis(
      at(g.steerNormal),
      at(g.steerAxis).cross(at(g.steerNormal)),
      at(g.steerAxis),
    ),
  );

  addGasket(part, m, g, tubes, gasket);
  for (const [tube, places, angle, room] of [
    [tubes.seat, bosses.seat, -Math.PI / 2, distance(g.bb, g.j) - 60],
    [tubes.down, bosses.down, Math.PI / 2, tubes.down.length - 90],
  ] as const) {
    for (const d of places) {
      if (d > room) continue;
      const { axis, out } = tube.point(d / tube.length, angle);
      addSocketHead(part, axis.add(out), out, [4.5, 1.8], [m.black, m.pit]);
    }
  }
  addRearAxle(part, m, g, caliper);
  addFrontAxle(part, m, g, mountDir, middle(length - 165, -49), caliper);
  marks?.(new Printer(part, frame), new Printer(part, fork), tubes);
  more?.(part, tubes);
  return part;
}
