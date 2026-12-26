import * as THREE from "three";
import {
  along,
  headTubeTop,
  type BikeGeometry,
  type GeometryParams,
  type Point,
} from "../../geometry.ts";
import type { Materials } from "../materials.ts";
import {
  Part,
  at,
  curveThrough,
  ellipse,
  keyed,
  rod,
  sweep,
  v3,
} from "../shapes.ts";

const LATERAL = v3(0, 0, 1);
const STEM_LENGTH = 100;
const SPACERS = 15;
const STEM_HEIGHT = 40;

/** Half handlebar, from the stem to the end of the drop */
const BAR: [number, number, number][] = [
  [0, 0, 0],
  [0, 0, 60],
  [1, 0, 130],
  [8, 0, 180],
  [30, 0, 203],
  [58, -2, 210],
  [78, -18, 212],
  [84, -48, 213],
  [72, -88, 215],
  [42, -116, 217],
  [5, -126, 218],
  [-38, -128, 219],
];

function halfBar(side: number) {
  return curveThrough(BAR.map(([x, y, z]) => v3(x, y, side * z)));
}

/** Handlebar with tape and shifters, centered on the stem clamp */
export function createHandlebar(m: Materials): Part {
  const part = new Part();
  for (const side of [1, -1]) {
    const bar = halfBar(side);
    part.solid(
      sweep(bar, {
        section: ellipse(keyed([0, 15.9], [0.11, 15.9], [0.24, 12.2], [1, 12])),
        segments: 90,
        radial: 24,
      }),
      m.black,
    );

    // Tape: wrapped, each turn slightly overlaps the previous one
    const taped = curveThrough(
      Array.from({ length: 60 }, (_, i) =>
        bar.getPointAt(0.19 + (0.805 * i) / 59),
      ),
    );
    const turns = 24;
    part.solid(
      sweep(taped, {
        section: (t, theta) => {
          const phase = t * turns + theta / (2 * Math.PI);
          const r = 14.6 + 0.9 * (phase - Math.floor(phase));
          return [r * Math.cos(theta), r * Math.sin(theta)];
        },
        segments: 480,
        radial: 28,
      }),
      m.tape,
    );
    const end = bar.getPointAt(1);
    part.solid(rod(end, end.clone().add(v3(-3, 0, 0)), 14.5), m.black);
    addShifter(part, m, side);
  }
  return part;
}

function addShifter(part: Part, m: Materials, side: number) {
  const z = (v: number) => side * v;
  // Hood
  part.solid(
    sweep(
      curveThrough([
        v3(56, -6, z(210)),
        v3(82, 6, z(211)),
        v3(112, 16, z(210)),
        v3(136, 32, z(208)),
        v3(147, 56, z(207)),
      ]),
      {
        side: LATERAL,
        section: ellipse(
          keyed([0, 15], [0.3, 13.5], [0.75, 13], [0.92, 11], [1, 5]),
          keyed([0, 18], [0.35, 16.5], [0.75, 17], [0.92, 13], [1, 5]),
          2.5,
        ),
        segments: 48,
      },
    ),
    m.rubber,
  );
  // Bracket body between the hood and the lever
  part.solid(
    sweep(curveThrough([v3(112, 10, z(210)), v3(134, 6, z(210))]), {
      side: LATERAL,
      section: ellipse(9.5, keyed([0, 15], [1, 11]), 3),
      segments: 8,
    }),
    m.black,
  );
  // Brake lever
  part.solid(
    sweep(
      curveThrough([
        v3(133, 22, z(210)),
        v3(139, -4, z(211)),
        v3(134, -40, z(213)),
        v3(121, -76, z(217)),
        v3(112, -104, z(222)),
      ]),
      {
        side: LATERAL,
        section: ellipse(
          keyed([0, 8], [0.4, 7.5], [0.9, 7], [1, 4]),
          keyed([0, 7], [0.3, 4], [0.95, 3], [1, 2]),
          2.6,
        ),
        segments: 48,
      },
    ),
    m.carbon,
  );
  // Shift paddle behind the lever
  part.solid(
    sweep(
      curveThrough([
        v3(124, 0, z(207)),
        v3(125, -28, z(208)),
        v3(117, -58, z(211)),
      ]),
      {
        side: LATERAL,
        section: ellipse(keyed([0, 5], [0.6, 9], [1, 5]), 1.8, 2.6),
        segments: 24,
      },
    ),
    m.black,
  );
}

/** Center of the stem clamp */
export function handlebarCenter(g: BikeGeometry): Point {
  const base = along(
    headTubeTop(g),
    g.steerAxis,
    -(SPACERS + 5 + STEM_HEIGHT / 2),
  );
  return along(base, stemDirection(g), STEM_LENGTH);
}

/** -6° stem */
function stemDirection(g: BikeGeometry): Point {
  const a = Math.atan2(g.steerNormal.y, g.steerNormal.x) - (6 * Math.PI) / 180;
  return { x: Math.cos(a), y: Math.sin(a) };
}

/** Stem, spacers and hoses: everything depending on the head tube */
export function createStem(m: Materials, g: BikeGeometry): Part {
  const part = new Part();
  const top = headTubeTop(g);
  const up = (d: number) => at(along(top, g.steerAxis, -d));
  const stack = (d0: number, d1: number, r: number, material: THREE.Material) =>
    part.solid(rod(up(d0), up(d1), r), material);

  stack(0, 5, 22, m.black);
  for (let i = 0; i < 3; i++) stack(5.3 + i * 5, 9.9 + i * 5, 17.5, m.carbon);
  const clampBase = SPACERS + 5;
  stack(clampBase, clampBase + STEM_HEIGHT, 18.5, m.black);
  stack(clampBase + STEM_HEIGHT, clampBase + STEM_HEIGHT + 4, 17, m.carbon);
  stack(clampBase + STEM_HEIGHT + 4, clampBase + STEM_HEIGHT + 5.5, 5, m.steel);

  const base = along(top, g.steerAxis, -(clampBase + STEM_HEIGHT / 2));
  const center = handlebarCenter(g);
  part.solid(
    sweep(curveThrough([at(base), at(center)]), {
      side: LATERAL,
      section: ellipse(
        keyed([0, 18], [0.35, 15], [0.8, 17], [1, 20]),
        keyed([0, 19], [0.4, 15], [0.8, 15.5], [1, 17]),
        2.8,
      ),
      segments: 24,
    }),
    m.black,
  );
  // Face plate around the bar
  part.solid(rod(at(center, -21), at(center, 21), 20.5), m.black);
  const dir = stemDirection(g);
  const normal = { x: -dir.y, y: dir.x };
  for (const [z, n] of [
    [14, 13],
    [-14, 13],
    [14, -13],
    [-14, -13],
  ]) {
    const bolt = along(center, normal, n);
    part.solid(
      rod(at(along(bolt, dir, 10), z), at(along(bolt, dir, 18.5), z), 3.2),
      m.steel,
    );
  }

  // Brake hoses, from under the tape to the down tube
  for (const side of [1, -1]) {
    const entry = along(along(g.h, g.steerAxis, -30), g.steerNormal, -34);
    part.solid(
      sweep(
        curveThrough([
          at({ x: center.x - 2, y: center.y - 13 }, side * 92),
          at({ x: center.x + 12, y: center.y - 22 }, side * 66),
          at({ x: center.x + 16, y: center.y - 62 }, side * 44),
          at(along(along(g.h, g.steerAxis, -62), g.steerNormal, 14), side * 31),
          at(entry, side * 19),
        ]),
        { section: ellipse(2.4), segments: 64, radial: 12 },
      ),
      m.rubber,
    );
  }
  return part;
}

/** Saddle, centered on the seatpost clamp; the origin is on its top */
export function createSaddle(m: Materials): Part {
  const part = new Part();
  const width = keyed(
    [0, 66],
    [0.12, 71],
    [0.3, 60],
    [0.55, 27],
    [0.8, 19],
    [1, 17],
  );
  const height = keyed([0, 6], [0.25, 0], [0.55, -3], [0.85, 0], [1, -5]);
  const rounded = (t: number) => {
    const d = Math.min(t / 0.1, (1 - t) / 0.06, 1);
    return Math.sqrt(Math.max(1 - (1 - d) ** 2, 0.001));
  };
  const shell = (
    thickness: number,
    skirt: number,
    inset: number,
  ): THREE.BufferGeometry =>
    sweep(curveThrough([v3(-132, -10, 0), v3(142, -10, 0)]), {
      side: LATERAL,
      segments: 96,
      radial: 72,
      section: (t, theta) => {
        const end = rounded(t);
        const c = Math.cos(theta);
        const s = Math.sin(theta);
        const w = (width(t) - inset) * end;
        const a = w * Math.sign(c) * Math.abs(c) ** 0.75;
        const k = w ? Math.abs(a) / w : 0;
        // Sides drop, more on the nose
        const drop = k ** 3 * (t > 0.5 ? 14 : 10);
        const channel =
          s > 0
            ? 5 *
              Math.exp(-((a / 7) ** 2)) *
              keyed([0.05, 0], [0.2, 1], [0.8, 1], [0.92, 0])(t)
            : 0;
        const b =
          (s > 0 ? thickness * Math.sqrt(s) : -skirt * Math.sqrt(-s)) * end;
        return [a, height(t) + b - drop - channel];
      },
    });
  part.solid(shell(10, 6, 0), m.saddle);
  part.solid(shell(-2, 13, 5), m.carbon);

  // Rails
  for (const side of [1, -1]) {
    part.solid(
      sweep(
        curveThrough([
          v3(-104, -22, side * 34),
          v3(-72, -42, side * 25),
          v3(-40, -48, side * 22),
          v3(40, -48, side * 22),
          v3(76, -40, side * 16),
          v3(112, -20, side * 8),
        ]),
        { section: ellipse(3.5), segments: 64, radial: 16 },
      ),
      m.alloy,
    );
  }
  // Clamp
  part.solid(rod(v3(0, -49, -28), v3(0, -49, 28), 9), m.black);
  for (const y of [-42, -55]) {
    const jaw = new THREE.BoxGeometry(38, 5, 56);
    jaw.translate(0, y, 0);
    part.solid(jaw, m.black);
  }
  return part;
}

const SADDLE_HEIGHT = 745;
const RAIL_CLAMP = 49;

/** Top of the saddle, above its clamp which is on the seat tube axis */
export function saddlePosition(p: GeometryParams, g: BikeGeometry): Point {
  const height = Math.max(SADDLE_HEIGHT, p.seattubeCT + 110);
  const top = along(g.bb, g.seatAxis, height);
  const x = top.x - (RAIL_CLAMP * g.seatAxis.x) / g.seatAxis.y;
  return { x, y: top.y };
}

export function createSeatpost(
  m: Materials,
  p: GeometryParams,
  g: BikeGeometry,
): Part {
  const part = new Part();
  const saddle = saddlePosition(p, g);
  part.solid(
    rod(
      at(along(g.j, g.seatAxis, -30)),
      at({ x: saddle.x, y: saddle.y - RAIL_CLAMP }),
      13.6,
    ),
    m.carbon,
  );
  return part;
}
