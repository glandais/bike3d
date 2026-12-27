import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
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
  addSocketHead,
  at,
  curveThrough,
  ellipse,
  instanced,
  plate,
  rod,
  splined,
  sweep,
  turned,
  v3,
} from "../shapes.ts";

const LATERAL = v3(0, 0, 1);
const STEM_LENGTH = 100;
const SPACERS = 15;
const STEM_HEIGHT = 40;

/**
 * Half handlebar, from the stem to the end of the drop: reach 70 mm, drop
 * 128 mm, the drops are 10 mm wider on each side
 */
const BAR: [number, number, number][] = [
  [0, 0, 0],
  [0, 0, 60],
  [0, 0, 120],
  [2, 0, 160],
  [12, -1, 188],
  [30, -5, 204],
  [50, -17, 209],
  [64, -37, 211],
  [69, -58, 213],
  [63, -82, 215],
  [46, -103, 217],
  [20, -120, 218],
  [-12, -127, 219],
  [-42, -128, 220],
  [-70, -128, 220],
];
/** Where the levers are clamped, and how much they go up */
const LEVER: [number, number, number] = [50, -13, 209];
const LEVER_ANGLE = 0.12;

function halfBar(side: number) {
  return curveThrough(BAR.map(([x, y, z]) => v3(x, y, side * z)));
}

/** Handlebar with tape and shifters, centered on the stem clamp */
export function createHandlebar(m: Materials): Part {
  const part = new Part();
  for (const side of [1, -1]) {
    const bar = halfBar(side);
    part.solid(
      // The rest is under the tape
      sweep(
        curveThrough(
          Array.from({ length: 16 }, (_, i) => bar.getPointAt((0.26 * i) / 15)),
        ),
        {
          section: ellipse(splined([0, 15.9], [0.42, 15.9], [0.85, 12.2])),
          segments: 20,
          radial: 24,
        },
      ),
      m.black,
    );

    // Tape: wrapped, each turn slightly overlaps the previous one
    const taped = curveThrough(
      Array.from({ length: 60 }, (_, i) =>
        bar.getPointAt(0.24 + (0.755 * i) / 59),
      ),
    );
    const turns = 21;
    part.solid(
      sweep(taped, {
        section: (t, theta) => {
          const phase = t * turns + (side * theta) / (2 * Math.PI);
          const step = phase - Math.floor(phase);
          // Rounded edge, then flat until the next turn
          const r = 14.5 + 0.9 * step - (0.8 * Math.max(0, step - 0.86)) / 0.14;
          return [r * Math.cos(theta), r * Math.sin(theta)];
        },
        segments: 190,
        radial: 14,
      }),
      m.tape,
    );
    // Finishing tape and end plug
    const start = taped.getPointAt(0);
    const dir = taped.getTangentAt(0);
    part.solid(
      rod(
        start.clone().addScaledVector(dir, -7),
        start.clone().addScaledVector(dir, 6),
        15.7,
      ),
      m.black,
    );
    const plug = part.solid(
      turned(
        [
          [0, 0],
          [14.8, 0],
          [14.8, 2.4],
          [12.5, 4.4],
          [0, 5],
        ],
        { segments: 32, crease: 0.9 },
      ),
      m.black,
    );
    plug.position.copy(bar.getPointAt(1));
    plug.rotation.y = -Math.PI / 2;

    const lever = createLever(m, side);
    lever.position.set(LEVER[0], LEVER[1], side * LEVER[2]);
    lever.rotation.z = LEVER_ANGLE;
    part.add(lever);
  }
  addComputer(part, m);
  return part;
}

/** Hydraulic brake and shift lever; the origin is on the bar */
function createLever(m: Materials, side: number): Part {
  const part = new Part();
  const z = (v: number) => side * v;
  // Hood: a level grip which rises into a horn, with ribs around the grip
  const height = splined(
    [0, 17],
    [0.06, 20],
    [0.4, 19.5],
    [0.62, 19],
    [0.8, 20.5],
    [0.93, 19],
    [1, 16],
  );
  const width = splined(
    [0, 15],
    [0.06, 17],
    [0.35, 15.5],
    [0.6, 14],
    [0.82, 16.5],
    [0.93, 15],
    [1, 10],
  );
  /** The horn ends with a rounded face */
  const face = (t: number) =>
    Math.sqrt(Math.max(0.12, 1 - Math.max(0, (t - 0.95) / 0.05) ** 2.4));
  part.solid(
    sweep(
      curveThrough([
        v3(-9, 1, z(0)),
        v3(20, 1.5, z(0.5)),
        v3(48, 5, z(0)),
        v3(70, 13, z(-1.5)),
        v3(88, 27, z(-3.5)),
        v3(103, 41, z(-5)),
      ]),
      {
        side: LATERAL,
        section: (t, theta) => {
          const rib =
            0.55 *
            Math.max(0, Math.cos(t * 2 * Math.PI * 26)) ** 6 *
            splined([0.12, 0], [0.18, 1], [0.6, 1], [0.66, 0])(t);
          // The ribs are on the sides, not on the palm rest
          const k =
            face(t) * (1 - (rib * Math.abs(Math.cos(theta)) ** 1.5) / 16);
          return ellipse(width(t) * k, height(t) * k, 2.35)(t, theta);
        },
        segments: 104,
        radial: 24,
      },
    ),
    m.rubber,
  );
  // Bracket showing under the horn, which holds the pivot of the lever
  part.solid(
    sweep(curveThrough([v3(80, 13, z(-2)), v3(107, 27, z(-4))]), {
      side: LATERAL,
      section: ellipse(12.5, splined([0, 11], [1, 8.5]), 3),
      segments: 8,
    }),
    m.black,
  );
  part.solid(
    rod(v3(107, 24, z(-4) - 13.4), v3(107, 24, z(-4) + 13.4), 2.6),
    m.steel,
  );

  // Carbon blade: wraps the fingers, then curls forwards at its end
  part.solid(
    sweep(
      curveThrough([
        v3(109, 30, z(-4)),
        v3(107, 14, z(-3.5)),
        v3(104, -8, z(-2)),
        v3(103, -30, z(0.5)),
        v3(100, -48, z(3)),
        v3(94, -64, z(6)),
        v3(87.5, -80, z(9)),
        v3(86, -95, z(12)),
        v3(91, -112, z(15)),
      ]),
      {
        side: LATERAL,
        section: ellipse(
          splined(
            [0, 5],
            [0.07, 10],
            [0.2, 10.5],
            [0.6, 8.5],
            [0.92, 7.5],
            [1, 3],
          ),
          splined(
            [0, 1.5],
            [0.06, 5],
            [0.15, 6.2],
            [0.75, 6.2],
            [0.92, 4.6],
            [1, 2],
          ),
          2.6,
        ),
        segments: 36,
        radial: 20,
      },
    ),
    m.carbon,
  );
  // Shift paddle behind the blade, with its grip lines
  const outline = new THREE.Shape();
  outline.moveTo(100, -28);
  outline.lineTo(84, -39);
  outline.quadraticCurveTo(76, -43, 75, -48);
  outline.lineTo(68, -76);
  outline.quadraticCurveTo(67, -80, 70, -82);
  outline.lineTo(79, -88);
  outline.lineTo(98, -52);
  outline.closePath();
  const paddle = part.solid(plate(outline, -2.6, 2.6, 1.2, 6), m.black);
  paddle.position.z = z(3);
  const ribs = Array.from({ length: 7 }, (_, i) =>
    new THREE.Matrix4()
      .makeRotationZ(0.5)
      .setPosition(84.5 - 1.5 * i, -46 - 3.7 * i, z(3)),
  );
  part.add(instanced(new THREE.BoxGeometry(13, 0.9, 6), m.rubber, ribs));
  return part;
}

/** Out-front mount with a GPS computer */
function addComputer(part: Part, m: Materials): void {
  part.solid(rod(v3(0, 0, 27), v3(0, 0, 37), 18), m.black);
  part.solid(
    sweep(
      curveThrough([
        v3(14, 8, 32),
        v3(34, 15, 30),
        v3(48, 17, 12),
        v3(52, 17, 0),
      ]),
      {
        side: v3(0, 1, 0),
        section: ellipse(3, 6, 3),
        segments: 24,
        radial: 16,
      },
    ),
    m.black,
  );
  const base = part.solid(
    turned([
      [0, 0],
      [15, 0],
      [15, 5],
      [0, 5],
    ]),
    m.black,
  );
  base.position.set(56, 14.5, 0);
  base.rotation.x = -Math.PI / 2;
  const body = new RoundedBoxGeometry(86, 15, 50, 4, 5);
  body.translate(60, 27, 0);
  part.solid(body, m.rubber);
  const screen = new RoundedBoxGeometry(66, 1.2, 42, 2, 0.6);
  screen.translate(64, 34.4, 0);
  part.solid(screen, m.screen);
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

/** Part of a ring around the z axis */
function arch(
  [r0, r1]: [number, number],
  [a0, a1]: [number, number],
  [z0, z1]: [number, number],
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.absarc(0, 0, r1, a0, a1, false);
  shape.absarc(0, 0, r0, a1, a0, true);
  shape.closePath();
  return plate(shape, z0, z1, 0.5, 9);
}

/** Stem, spacers and headset: everything depending on the head tube */
export function createStem(m: Materials, g: BikeGeometry): Part {
  const part = new Part();
  const top = headTubeTop(g);

  // Along the steerer, from the head tube
  const column = new Part();
  column.position.copy(at(top));
  column.quaternion.setFromUnitVectors(
    LATERAL,
    v3(-g.steerAxis.x, -g.steerAxis.y),
  );
  const clampBase = SPACERS + 5;
  const clampTop = clampBase + STEM_HEIGHT;
  // Cover of the headset: the hoses go through it, from under the stem
  column.solid(
    turned([
      [0, 0.6],
      [25.6, 0.6],
      [25.6, 1.4],
      [19.5, 5],
      [0, 5],
    ]),
    m.black,
  );
  for (let i = 0; i < 3; i++) {
    const z0 = 5.3 + i * 5;
    column.solid(
      turned([
        [0, z0],
        [18.2, z0],
        [18.8, z0 + 0.6],
        [18.8, z0 + 4],
        [18.2, z0 + 4.6],
        [0, z0 + 4.6],
      ]),
      m.carbon,
    );
  }
  column.solid(
    turned(
      [
        [0, clampBase],
        [18, clampBase],
        [18.8, clampBase + 1],
        [18.8, clampTop - 1],
        [18, clampTop],
        [0, clampTop],
      ],
      { crease: 0.9 },
    ),
    m.black,
  );
  // Top cap, with the bolt of the headset
  column.solid(
    turned(
      [
        [4.2, clampTop],
        [17, clampTop],
        [17, clampTop + 2],
        [15.5, clampTop + 3.6],
        [4.2, clampTop + 4],
      ],
      { crease: 0.9 },
    ),
    m.black,
  );
  column.solid(
    turned([
      [1.8, clampTop],
      [3.9, clampTop],
      [3.9, clampTop + 3.6],
      [1.8, clampTop + 3.6],
    ]),
    m.steel,
  );
  part.add(column);

  // Origin on the bar, x: along the stem
  const dir = stemDirection(g);
  const center = handlebarCenter(g);
  const stem = new Part();
  stem.position.copy(at(center));
  stem.rotation.z = Math.atan2(dir.y, dir.x);
  part.add(stem);
  stem.solid(
    sweep(curveThrough([v3(-STEM_LENGTH - 4), v3(-12)]), {
      side: LATERAL,
      section: ellipse(
        splined([0, 17.5], [0.3, 16], [0.75, 16], [0.95, 21], [1, 21]),
        splined([0, 19.5], [0.3, 17.5], [0.8, 16.5], [0.95, 21], [1, 20]),
        3,
      ),
      segments: 28,
      radial: 36,
    }),
    m.black,
  );
  // Lugs and bolts clamping the steerer
  for (const y of [11, -11]) {
    const lug = new RoundedBoxGeometry(12, 11, 25, 2, 3);
    lug.translate(-STEM_LENGTH - 20, y, 0);
    stem.solid(lug, m.black);
    for (const side of [1, -1]) {
      addSocketHead(
        stem,
        v3(-STEM_LENGTH - 21, y, 12.5 * side),
        v3(0, 0, side),
        [3.6, 1.8],
        [m.steel, m.black],
      );
    }
  }
  // Clamp of the bar: half ring of the stem, then the face plate
  const half = Math.PI / 2;
  stem.solid(arch([15.9, 21], [half, 3 * half], [-22, 22]), m.black);
  const gap = 0.05;
  for (const [z0, z1] of [
    [-23, -14],
    [14, 23],
  ] as [number, number][]) {
    stem.solid(arch([15.9, 20], [gap - half, half - gap], [z0, z1]), m.black);
  }
  for (const a of [-1.24, 0, 1.24]) {
    const size = a ? 0.28 : 0.2;
    stem.solid(arch([15.9, 20], [a - size, a + size], [-22, 22]), m.black);
  }
  for (const z of [16.5, -16.5]) {
    for (const y of [22, -22]) {
      stem.solid(rod(v3(-9, y, z), v3(8, y, z), 5), m.black);
      addSocketHead(stem, v3(8, y, z), v3(1), [3.8, 2], [m.steel, m.black]);
    }
  }
  return part;
}

/** Half size of the saddle, and of its cut-out */
const SADDLE_REAR = -128;
const SADDLE_FRONT = 118;
const saddleWidth = splined(
  [-128, 48],
  [-105, 66],
  [-78, 75],
  [-50, 71],
  [-5, 45],
  [38, 26],
  [80, 21],
  [118, 20],
);

/** Saddle, centered on the seatpost clamp; the origin is on its top */
export function createSaddle(m: Materials): Part {
  const part = new Part();
  const middle = (SADDLE_REAR + SADDLE_FRONT) / 2;
  const length = (SADDLE_FRONT - SADDLE_REAR) / 2;
  const power = (v: number, p: number) => Math.sign(v) * Math.abs(v) ** p;
  const outer = (a: number, inset: number): [number, number] => {
    const x = middle + (length - inset) * Math.cos(a);
    return [
      x,
      (saddleWidth(x) - inset) * power(Math.sin(a), x > middle ? 0.62 : 0.5),
    ];
  };
  const hole = (a: number): [number, number] => {
    const c = Math.cos(a);
    const x = 8 + 63 * c;
    return [x, (x < 0 ? 11 : 9) * power(Math.sin(a), 0.85)];
  };
  // Raised at the rear, wings going down along the thighs
  const wave = splined(
    [-128, 9],
    [-70, 3],
    [-10, -2],
    [70, 1],
    [105, -1],
    [118, -5],
  );
  const top = (x: number, z: number) => {
    const k = Math.min(1, Math.abs(z) / saddleWidth(x));
    const drop = splined(
      [-128, 14],
      [-70, 32],
      [0, 30],
      [60, 17],
      [118, 10],
    )(x);
    // Shallow channel before and after the hole
    const channel =
      3.5 *
      Math.exp(-((z / 9) ** 2)) *
      splined([-110, 0], [-70, 1], [70, 1], [95, 0])(x);
    return wave(x) - drop * k ** 2.7 - channel;
  };

  /**
   * Skin going from the hole to the edge on the top, and back below: rows are
   * the distance from the hole, columns go around the saddle
   */
  const around = 84;
  const skin = (rows: { k: number; depth: number; inset: number }[]) => {
    const positions: number[] = [];
    const index: number[] = [];
    rows.forEach(({ k, depth, inset }, i) => {
      for (let j = 0; j < around; j++) {
        const a = (2 * Math.PI * j) / around;
        const [x0, z0] = hole(a);
        const [x1, z1] = outer(a, inset);
        const x = x0 + (x1 - x0) * k;
        const z = z0 + (z1 - z0) * k;
        positions.push(x, top(x, z) - depth, z);
        const next = (i + 1) % rows.length;
        const p = i * around + j;
        const q = i * around + ((j + 1) % around);
        const [r, s] = [p, q].map((v) => v + (next - i) * around);
        index.push(p, q, r, q, s, r);
      }
    });
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(positions, 3),
    );
    geometry.setIndex(index);
    geometry.computeVertexNormals();
    return geometry;
  };
  const steps = [0.02, 0.08, 0.2, 0.34, 0.48, 0.62, 0.75, 0.86, 0.94];
  part.solid(
    skin([
      { k: 0, depth: 9, inset: 0 },
      { k: 0, depth: 2.5, inset: 0 },
      ...steps.map((k) => ({
        k,
        depth: 1.6 * Math.max(0, 1 - k / 0.08) ** 2,
        inset: 0,
      })),
      { k: 0.985, depth: 0.8, inset: 0 },
      { k: 1, depth: 3, inset: 0 },
      { k: 1, depth: 7, inset: 0 },
      { k: 1, depth: 10, inset: 1.5 },
      { k: 0.96, depth: 10.5, inset: 1.5 },
    ]),
    m.saddle,
  );
  part.solid(
    skin([
      { k: 0, depth: 6, inset: 3 },
      { k: 0.5, depth: 6, inset: 3 },
      { k: 1, depth: 8, inset: 3 },
      { k: 1, depth: 12, inset: 3 },
      { k: 0.75, depth: 12, inset: 3 },
      { k: 0.4, depth: 12, inset: 3 },
      { k: 0.05, depth: 11, inset: 3 },
    ]),
    m.carbon,
  );

  // Rails
  for (const side of [1, -1]) {
    part.solid(
      sweep(
        curveThrough([
          v3(-108, -14, side * 34),
          v3(-96, -20, side * 32),
          v3(-66, -41, side * 25),
          v3(-44, -48, side * 22),
          v3(0, -49, side * 22),
          v3(36, -48, side * 21.5),
          v3(58, -42, side * 17),
          v3(90, -21, side * 9),
          v3(102, -14, side * 8),
        ]),
        { section: ellipse(3.5), segments: 48, radial: 10 },
      ),
      m.alloy,
    );
    const socket = new RoundedBoxGeometry(22, 12, 14, 2, 4);
    socket.translate(-106, -11, side * 34);
    part.solid(socket, m.carbon);
  }
  const nose = new RoundedBoxGeometry(24, 10, 26, 2, 4);
  nose.translate(100, -13, 0);
  part.solid(nose, m.carbon);

  // Clamp: cradle on the post, upper jaws, and their two bolts
  const cradle = new RoundedBoxGeometry(38, 9, 54, 3, 3.5);
  cradle.translate(0, -54, 0);
  part.solid(cradle, m.black);
  for (const side of [1, -1]) {
    const jaw = new RoundedBoxGeometry(34, 5, 13, 2, 2);
    jaw.translate(0, -44.5, side * 21);
    part.solid(jaw, m.black);
  }
  for (const x of [-15, 15]) {
    const yoke = new RoundedBoxGeometry(11, 7, 40, 2, 2.5);
    yoke.translate(x, -43.5, 0);
    part.solid(yoke, m.black);
    // Tight: the head and its washer touch the cradle, the nut the yoke
    part.solid(rod(v3(x, -60, 0), v3(x, -36, 0), 2.5), m.steel);
    part.solid(rod(v3(x, -59.6, 0), v3(x, -58.3, 0), 5.6), m.steel);
    part.solid(rod(v3(x, -62, 0), v3(x, -59.6, 0), 4.4), m.steel);
    addSocketHead(part, v3(x, -62), v3(0, -1), [4.4, 3], [m.steel, m.black]);
    part.solid(rod(v3(x, -40.2, 0), v3(x, -37, 0), 4.4), m.steel);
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

/** Aero seatpost, in the shape of the seat tube, with a narrow head */
export function createSeatpost(
  m: Materials,
  p: GeometryParams,
  g: BikeGeometry,
): Part {
  const part = new Part();
  const saddle = saddlePosition(p, g);
  const base = at(along(g.j, g.seatAxis, -40));
  const head = at({ x: saddle.x, y: saddle.y - RAIL_CLAMP - 5 });
  const length = base.distanceTo(head);
  const below = (d: number) => 1 - d / length;
  part.solid(
    sweep(curveThrough([base, head]), {
      side: LATERAL,
      section: ellipse(
        splined([0, 12.6], [below(55), 12.6], [below(12), 17], [1, 17]),
        splined([0, 18], [below(60), 18], [below(15), 13], [1, 13]),
        2.3,
      ),
      segments: 24,
      radial: 28,
    }),
    m.carbon,
  );
  return part;
}
