import * as THREE from "three";
import type { Point } from "../../geometry.ts";
import { FRONT_CAGE } from "../../sim/road/drive.ts";
import { turn as rotated } from "../../sim/road/mechanism.ts";
import type { RearModel } from "../../sim/road/parts.ts";
import { decal } from "../decals.ts";
import type { Materials } from "../materials.ts";
import {
  type Solid,
  barrel,
  box,
  carve,
  melt,
  pill,
  polygonField,
  sculpt,
  slab,
} from "../sculpt.ts";
import { Part, addSocketHead, disc, keep, rod, v3 } from "../shapes.ts";
import type { Outline } from "./derailleur-shapes.ts";
import { addBolt, common, inlay, outerFace, under } from "./forging.ts";
import { CAMPAGNOLO, SRAM } from "./front-shapes.ts";

const { smoothstep } = THREE.MathUtils;

/** Radius of the chain on the big ring of the photos, with the gap above it */
const RADIUS = 107;
/** Pivots of the links, on each side of the middle of the parallelogram */
const SPREAD = 6;
/** The parallelogram is inside of the cage */
const INWARDS = -9;

type Span = [number, number];

interface FrontLook {
  /** The derailleur leans back with the seat tube */
  lean: number;
  /** Direction of the derailleur from the bottom bracket, before it leans */
  toward: number;
  /** Height of the pivots of the links: on the body, and on the cage */
  high: number;
  low: number;
  /** Where the body is held, before it leans */
  mount: Point;
  /** z: from the middle of the parallelogram */
  body(m: Materials): Part;
  /** Links from their high pivot: the outer one, and the inner one */
  links: [Solid, Solid];
  /** 0: outer link, 1: inner one */
  link(m: Materials, i: number): Part;
  /** z: from the middle of the chain; side: half distance between the plates */
  cage(m: Materials, side: number): Part;
}

const outline = (points: Outline, r = 1.5) => polygonField(points, r);

function bounds(points: Outline, z0: number, z1: number) {
  const xs = points.map(([x]) => x);
  const ys = points.map(([, y]) => y);
  return [
    Math.min(...xs) - 3,
    Math.min(...ys) - 3,
    z0 - 3,
    Math.max(...xs) + 3,
    Math.max(...ys) + 3,
    z1 + 3,
  ] as [number, number, number, number, number, number];
}

/** Below a facet which starts at a line and goes down on one side of it */
function facet(p: Point, angle: number, slope: number, z: number): Solid {
  const [a, b] = [-slope * Math.cos(angle), -slope * Math.sin(angle)];
  return under(a, b, z - a * p.x - b * p.y);
}

/** Pressed plate, whose outer face has the given height */
function sheet(
  points: Outline,
  face: (x: number, y: number) => number,
  thickness: number,
): Solid {
  const edge = polygonField(points, 1.2);
  const half = thickness / 2;
  const r = 0.6;
  return (x, y, z) => {
    const d = r - edge(x, y);
    const h = (Math.abs(z - face(x, y) + half) - half) * 0.85 + r;
    return (
      Math.min(Math.max(d, h), 0) +
      Math.hypot(Math.max(d, 0), Math.max(h, 0)) -
      r
    );
  };
}

/** Largest swing of the links, with some margin */
const SWING = 0.3;

/** Room of the links, from the solid of each one, seen from one of its ends */
function rooms(look: FrontLook, end: "high" | "low"): Solid[] {
  const pivot = end === "high" ? 0 : look.low - look.high;
  const z0 = end === "high" ? 0 : INWARDS;
  return look.links.map((link, i) => {
    const middle = z0 + (i ? -SPREAD : SPREAD);
    return (x, y, z) => {
      const [dy, dz] = [y - look[end], z - middle];
      // The nearest position of the link: right below or above its pivot
      const turn = pivot ? Math.atan2(dz, dy) : Math.atan2(-dz, -dy);
      const a = Math.abs(turn) > Math.PI / 2 ? 0 : turn;
      const swing = Math.max(-SWING, Math.min(SWING, a));
      let d = Infinity;
      for (const s of [0, swing]) {
        const [c, n] = [Math.cos(s), Math.sin(s)];
        d = Math.min(d, link(x, dy * c + dz * n + pivot, dz * c - dy * n));
      }
      return d - 0.7;
    };
  });
}

/** Bar along x, at a height, on one of the pivots */
const along = ([a, b]: Span, y: number, z: number, r: number, edge = 0.8) =>
  barrel([a, y, z], [b, y, z], r, edge);

/** Pin through the parts, with a head at each end */
function addPin(
  part: Part,
  [a, b]: Span,
  y: number,
  z: number,
  metal: THREE.Material,
  pit: THREE.Material,
) {
  part.solid(rod(v3(a, y, z), v3(b, y, z), 1.7), metal);
  addSocketHead(part, v3(b, y, z), v3(1, 0, 0), [2.8, 1.8], [metal, pit]);
  part.solid(rod(v3(a - 1.4, y, z), v3(a, y, z), 2.8), metal);
}

const text = (
  [x0, y0]: [number, number],
  angle: number,
  height: number,
  color: string,
  face: (x: number, y: number) => number,
) =>
  decal(
    "BIKE3D",
    (x, y) => {
      const p = rotated({ x, y }, angle);
      return v3(x0 + p.x, y0 + p.y, face(x0 + p.x, y0 + p.y) + 0.2);
    },
    { height, color, font: "italic 700 $px sans-serif" },
  );

/** Inner plate: flared below the teeth, and behind for the crossed chain */
const flared = (side: number, depth: number) => (x: number, y: number) =>
  -side -
  Math.max(
    depth * smoothstep(RADIUS - 5 - Math.hypot(x, y), 0, 9),
    3.6 * smoothstep(-x, 12, 50),
  );

const sramCage =
  (bright: boolean): FrontLook["cage"] =>
  (m, side) => {
    const cage = new Part();
    // A fold all along the outer plate, and a pocket in front
    const face = (x: number, y: number) => {
      const fold = (y - 90.1 - 0.411 * (x + 69.5)) * 0.925;
      return side + 2.1 + 1.7 * smoothstep(fold, -2.2, 2.2);
    };
    const insets = [outline(SRAM.inset, 0.8), outline(SRAM.sticker, 0.8)];
    const inset = insets[bright ? 0 : 1];
    const depth = bright ? 0.7 : 0.4;
    const outer = (x: number, y: number) =>
      face(x, y) - depth * smoothstep(inset(x, y), -0.5, 0.5);
    const plate = sheet(SRAM.outer, outer, 2);
    const ribs = [
      [-27, 122.3, -17, 117.8],
      [-17, 117.8, 5, 116.6],
      [-18.7, 116.5, -21, 105.8],
      [-11.6, 115.8, -14.9, 106],
    ].map(([ax, ay, bx, by]) =>
      pill([ax, ay, face(ax, ay)], [bx, by, face(bx, by)], 1.3),
    );
    const web = slab(outline(SRAM.web), -side - 1.8, side + 2.2, 1);
    const ears = [-21.3, -1.2].map((x) =>
      box([x, 129.5, INWARDS], [1.1, 8.8, 10], 0.7),
    );
    const saddle = slab(outline(SRAM.saddle), INWARDS - 10, side + 1, 1);
    const links = rooms(sram(bright), "low");
    const body = carve(
      0.8,
      melt(1.2, plate, web, ...(bright ? [] : ribs)),
      ...links,
    );
    cage.solid(
      sculpt(body, bounds(SRAM.outer, -side - 2, side + 5), 0.75),
      m.anodized,
    );
    cage.solid(
      sculpt(
        carve(0.8, melt(1, saddle, ...ears), ...links),
        [-28, 121, INWARDS - 12, 4, 141, side + 3],
        0.75,
      ),
      m.crank,
    );
    // Closed behind, below the chain
    const lifted = SRAM.tail.map(([x, y]): [number, number] => [x, y + 2.6]);
    const tail = carve(
      0.8,
      slab(outline(SRAM.tail), -side - 5.4, side + 1.6, 0.8),
      slab(outline(lifted, 0.5), -side - 3.6, side + 0.1, 0.3),
      // Out of the teeth of the big ring
      (x, y, z) => Math.max(Math.hypot(x, y) - RADIUS + 1.4, 3.5 - side - z),
    );
    const back = flared(side, 1.8);
    const inner = melt(
      1,
      sheet(SRAM.inner, back, 1.8),
      ...[
        [-32, 102, -14.1, 95],
        [-14.1, 95, 0.5, 111],
      ].map(([ax, ay, bx, by]) =>
        pill([ax, ay, back(ax, ay)], [bx, by, back(bx, by)], 1.1),
      ),
      tail,
    );
    cage.solid(
      sculpt(
        inner,
        bounds([...SRAM.inner, ...SRAM.tail], -side - 6, side + 2),
        0.75,
      ),
      m.anodized,
    );
    if (bright) {
      cage.solid(
        inlay(SRAM.insert, (x, y) => face(x, y), 0.6),
        m.brushed,
      );
      cage.add(
        text([-27.6, 121.4], 0.62, 5, "#17181a", (x, y) => face(x, y) + 0.6),
      );
    } else {
      cage.solid(inlay(SRAM.sticker, outer, 0.3), m.brushed);
      cage.add(
        text([-55.6, 103.6], 0.6, 5, "#17181a", (x, y) => outer(x, y) + 0.3),
      );
      addBolt(cage, m, { x: -65.3, y: 83 }, side + 2.6, 3);
    }
    for (const z of [-SPREAD, SPREAD]) {
      const span: Span = z > 0 ? [-23, 0] : [-25.6, 0];
      addPin(cage, span, 134.3, INWARDS + z, m.steel, m.pit);
    }
    return cage;
  };

const lowered = (points: Outline, by: number): Outline =>
  points.map(([x, y]) => [x, y - by]);

const sram = (bright: boolean): FrontLook => ({
  links: [
    melt(
      2,
      slab(outline(lowered(SRAM.link, 154.2)), -0.5, 4.2, 1),
      along([-3.6, 10], 0, 0, 4),
      along([-19.6, -2.9], -19.9, 0, 3.8),
    ),
    melt(
      2,
      box([-23.8, -10, 0], [1.4, 10, 3], 0.8),
      along([-25.2, -18.4], 0, 0, 3.6),
      along([-25.2, -22.7], -19.9, 0, 3.6),
    ),
  ],
  lean: 0.28,
  toward: 1.667,
  high: 154.2,
  low: 134.3,
  mount: { x: -22, y: 166 },

  body(m) {
    const body = new Part();
    const main = common(
      1.5,
      slab(outline(SRAM.body), -13, 11, 1.5),
      facet({ x: -41.8, y: 168 }, 1.287, 0.32, 11),
      facet({ x: -3.3, y: 169.5 }, 0.274, 0.55, 11),
    );
    const gears = slab(outline(SRAM.gears), -13, -1.5, 1.5);
    const cheek = slab(outline(SRAM.cheek), -13, 10, 1.2);
    body.solid(
      sculpt(
        carve(0.8, melt(1.2, main, gears, cheek), ...rooms(this, "high")),
        bounds([...SRAM.body, ...SRAM.cheek], -13, 11),
        0.9,
      ),
      m.crank,
    );
    const battery = common(
      1.5,
      slab(outline(SRAM.battery), -12, 10, 1.5),
      facet({ x: -53, y: 160 }, Math.PI, 0.7, 10),
      facet({ x: -48, y: 178 }, 1.95, 0.6, 10),
    );
    body.solid(sculpt(battery, bounds(SRAM.battery, -12, 10), 0.9), m.molded);
    body.solid(
      sculpt(
        slab(outline(SRAM.clip, 1), -6, 5, 1),
        bounds(SRAM.clip, -6, 5),
        0.8,
      ),
      m.rubber,
    );
    body.add(
      text([-29.5, 166], -0.28, 5.4, "#6d7176", (x, y) =>
        outerFace(main, x, y, 20),
      ),
    );
    addPin(body, [-3, 13.4], this.high, SPREAD, m.steel, m.pit);
    addPin(body, [-27.4, -17.6], this.high, -SPREAD, m.steel, m.pit);
    return body;
  },

  link(m, i) {
    const link = new Part();
    const y = this.high;
    const drop = this.low - this.high;
    if (i) {
      link.solid(
        sculpt(this.links[1], [-28, drop - 6, -6, -15, 6, 6], 0.7),
        m.black,
      );
      return link;
    }
    const shape = lowered(SRAM.link, y);
    const holes = [
      [-2.4, 150.3],
      [-8, 143.8],
    ].map(([a, b]) => [a, b - y]);
    const solid = carve(
      0.6,
      this.links[0],
      ...holes.map(([a, b]) => barrel([a, b, 2.4], [a, b, 9], 2.7, 0.2)),
    );
    link.solid(
      sculpt(solid, bounds([...shape, [10, 4], [-19, drop - 4]], -4, 5), 0.75),
      m.crank,
    );
    for (const [x, b] of holes) {
      addSocketHead(
        link,
        v3(x, b, 2.2),
        v3(0, 0, 1),
        [2.3, 1.6],
        [m.anodized, m.pit],
      );
    }
    return link;
  },

  cage: sramCage(bright),
});

const campagnoloCage =
  (carbon: boolean): FrontLook["cage"] =>
  (m, side) => {
    const cage = new Part();
    const recess = outline(
      carbon ? CAMPAGNOLO.recess12 : CAMPAGNOLO.recess13,
      1,
    );
    const face = (x: number, y: number) => {
      const h = Math.hypot(x, y) - RADIUS;
      return (
        side +
        2 +
        1.7 * smoothstep(h, 0, 9) -
        0.9 * smoothstep(recess(x, y), -0.6, 0.6)
      );
    };
    const points = carbon ? CAMPAGNOLO.outer12 : CAMPAGNOLO.outer13;
    cage.solid(
      sculpt(sheet(points, face, 2), bounds(points, side, side + 4), 0.75),
      carbon ? m.carbon : m.crank,
    );
    cage.add(text([-37, 107.8], 0.36, 5, carbon ? "#d5d7d9" : "#6d7176", face));
    // Pressed fork, closed above the chain
    const back = flared(side, 3);
    const ears = [-17.9, 3.3].map((x) =>
      box([x, 130.7, INWARDS], [1.2, 6.6, 10], 0.8),
    );
    const fork = melt(
      1.4,
      sheet(CAMPAGNOLO.inner, back, 1.8),
      slab(outline(CAMPAGNOLO.web, 0.8), -side - 1.8, side + 1.2, 0.8),
      slab(outline(CAMPAGNOLO.saddle, 0.8), INWARDS - 10, side - 0.5, 0.8),
      ...ears,
    );
    cage.solid(
      sculpt(
        carve(0.8, fork, ...rooms(campagnolo(carbon), "low")),
        bounds([...CAMPAGNOLO.inner, [0, 140]], INWARDS - 11, side + 2),
        0.75,
      ),
      m.brushed,
    );
    // Spacer behind, below the chain
    const p = { x: -64.3, y: 89.3 };
    cage.solid(
      disc(3.4, -side - 5.6, side + 2, { chamfer: 0.3 }).translate(p.x, p.y, 0),
      m.black,
    );
    addBolt(cage, m, p, side + 3.4, 4, m.black);
    for (const z of [-SPREAD, SPREAD]) {
      addPin(cage, [-19.6, 5], 135.1, INWARDS + z, m.steel, m.pit);
    }
    return cage;
  };

const campagnolo = (carbon: boolean): FrontLook => ({
  links: [
    melt(
      2,
      slab(outline(lowered(CAMPAGNOLO.link, 149.3)), -0.5, 4, 1.4),
      along([-7.2, -0.8], 0, 0, 3.6),
      along([-16.2, 1.6], -14.2, 0, 4),
    ),
    melt(
      2,
      box([-4, -7.1, 0], [3, 7, 2], 0.8),
      along([-7.2, -0.8], 0, 0, 3.4),
      along([-16.2, 1.6], -14.2, 0, 3.4),
    ),
  ],
  lean: 0.31,
  toward: 1.606,
  high: 149.3,
  low: 135.1,
  mount: { x: -12, y: 165 },

  body(m) {
    const body = new Part();
    const { body: shape, battery, clip } = CAMPAGNOLO;
    const main = common(
      2,
      slab(outline(shape, 2), -13, 11, 2),
      // Narrower towards its rear end, and above and below
      facet({ x: -19, y: 160 }, Math.PI + 0.1, 0.5, 11),
      facet({ x: -10, y: 176 }, 1.42, 0.35, 11),
      facet({ x: -10, y: 154.5 }, -1.7, 0.3, 11),
    );
    const open = carve(
      0.8,
      main,
      ...rooms(this, "high"),
      // Pins of the cage in front
      box([5.6, 135.2, -1], [3.4, 4, 15], 1),
    );
    body.solid(sculpt(open, bounds(shape, -13, 11), 0.9), m.crank);
    const pack = common(
      2,
      slab(outline(battery, 2), -12, 9.5, 2),
      facet({ x: 28, y: 160 }, 0, 0.6, 9.5),
      facet({ x: 20, y: 167 }, 1.75, 0.35, 9.5),
    );
    body.solid(sculpt(pack, bounds(battery, -12, 10), 0.9), m.molded);
    body.solid(
      sculpt(slab(outline(clip, 0.8), -7, 6, 1), bounds(clip, -7, 6), 0.8),
      m.anodized,
    );
    body.add(
      text([3, 162.6], -0.16, 5.4, carbon ? "#d5d7d9" : "#6d7176", (x, y) =>
        outerFace(main, x, y, 20),
      ),
    );
    for (const z of [-SPREAD, SPREAD]) {
      body.solid(rod(v3(-11, this.high, z), v3(3, this.high, z), 1.7), m.steel);
    }
    return body;
  },

  link(m, i) {
    const link = new Part();
    const drop = this.low - this.high;
    if (i) {
      link.solid(
        sculpt(this.links[1], [-19, drop - 6, -6, 4, 6, 6], 0.7),
        m.black,
      );
      return link;
    }
    const shape = lowered(CAMPAGNOLO.link, this.high);
    link.solid(sculpt(this.links[0], bounds(shape, -4, 5), 0.75), m.crank);
    return link;
  },

  cage: campagnoloCage(carbon),
});

const LOOKS: Partial<Record<RearModel, FrontLook>> = {
  sram: sram(false),
  red: sram(true),
  "record-12": campagnolo(true),
  "record-13": campagnolo(false),
};

/** The cage follows the ring: longer in angle around a smaller one */
function bend(part: Part, radius: number, toward: number): void {
  part.updateMatrixWorld(true);
  part.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    const geometry = child.geometry as THREE.BufferGeometry;
    geometry.applyMatrix4(child.matrixWorld);
    const { position } = geometry.attributes;
    for (let i = 0; i < position.count; i++) {
      const [x, y] = [position.getX(i), position.getY(i)];
      const a = toward + ((Math.atan2(y, x) - toward) * RADIUS) / radius;
      const r = Math.hypot(x, y) + radius - RADIUS;
      position.setXY(i, r * Math.cos(a), r * Math.sin(a));
    }
  });
  part.traverse((child) => {
    child.position.set(0, 0, 0);
    child.quaternion.identity();
    child.scale.set(1, 1, 1);
  });
}

/** Wireless front derailleur, relative to the bottom bracket */
export class WirelessFront extends Part {
  /** Where the body is held */
  readonly mount: Point;
  private readonly cage = new Part();
  private readonly links: Part[];
  private readonly length: number;
  private readonly middle: number;

  /** radius: of the cage around the big ring; middle: z of the body */
  constructor(
    m: Materials,
    model: RearModel,
    radius: number,
    width: number,
    middle: number,
  ) {
    super();
    this.middle = middle;
    const look = LOOKS[model] ?? sram(false);
    const { toward, lean, high } = look;
    const away = radius - RADIUS;
    const shift = v3(away * Math.cos(toward), away * Math.sin(toward), middle);
    const same = (name: string, create: () => Part) =>
      keep(`front ${model} ${name}`, create);
    this.rotation.z = lean;
    const body = same("body", () => look.body(m));
    body.position.copy(shift);
    this.add(body);
    this.links = [SPREAD, -SPREAD].map((z, i) => {
      const link = same(`link ${i}`, () => look.link(m, i));
      link.position.copy(shift).add(v3(0, high, z));
      this.add(link);
      return link;
    });
    this.length = high - look.low;
    this.cage.add(
      same(`cage ${radius} ${width}`, () => {
        const cage = look.cage(m, FRONT_CAGE + width / 2);
        bend(cage, radius, toward);
        return cage;
      }),
    );
    this.add(this.cage);
    this.mount = rotated(
      { x: look.mount.x + shift.x, y: look.mount.y + shift.y },
      lean,
    );
  }

  /** z: lateral position of the cage */
  move(z: number): void {
    this.cage.position.z = z;
    const swing = Math.asin((z + INWARDS - this.middle) / this.length);
    for (const link of this.links) link.rotation.x = -swing;
  }
}
