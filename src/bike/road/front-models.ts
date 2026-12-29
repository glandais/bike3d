import * as THREE from "three";
import { FRONT_CAGE } from "../../sim/road/drive.ts";
import { turn as rotated } from "../../sim/road/mechanism.ts";
import type { RearModel, RoadParts } from "../../sim/road/parts.ts";
import type { Materials } from "../materials.ts";
import { barrel, box, carve, melt, pill, sculpt, slab } from "../sculpt.ts";
import {
  Part,
  addSocketHead,
  disc,
  keep,
  rod,
  rodMatrix,
  v3,
} from "../shapes.ts";
import { addBolt, common, inlay, outerFace } from "./forging.ts";
import {
  type FrontLook,
  INWARDS,
  RADIUS,
  SPREAD,
  type Span,
  addPin,
  along,
  bounds,
  facet,
  flared,
  hanger,
  lowered,
  outline,
  rooms,
  sheet,
  text,
} from "./front-parts.ts";
import { DI2_FRONT } from "./front-di2.ts";
import { DURA_FRONT } from "./front-shimano.ts";
import { TIAGRA_FRONT } from "./front-tiagra.ts";
import { CAMPAGNOLO, SRAM } from "./front-shapes.ts";

const { smoothstep } = THREE.MathUtils;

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
      carbon ? m.forgedCarbon : m.crank,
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
    // Spacer behind, below the chain even on 39 teeth beside 55
    const p = { x: -68, y: 86.7 };
    cage.solid(
      disc(2.4, -side - 5.6, side + 2, { chamfer: 0.3 }).translate(p.x, p.y, 0),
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
    body.solid(
      sculpt(open, bounds(shape, -13, 11), 0.9),
      carbon ? m.forgedCarbon : m.crank,
    );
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
  classic: DURA_FRONT,
  sram: sram(false),
  red: sram(true),
  "record-12": campagnolo(true),
  "record-13": campagnolo(false),
};

const frontLook = ({ derailleur, control }: RoadParts): FrontLook =>
  derailleur === "shimano"
    ? control === "cable"
      ? TIAGRA_FRONT
      : DI2_FRONT
    : (LOOKS[derailleur] ?? sram(false));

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

/** Front derailleur with its own shapes, relative to the bottom bracket */
export class ModelFront extends Part {
  /** Where the body is held */
  readonly mount: THREE.Vector3;
  /** Half height of the plate behind the body */
  readonly plate: number;
  private readonly cage = new Part();
  private readonly links: Part[];
  private readonly length: number;
  private readonly middle: number;
  private readonly clamp?: THREE.Vector3;
  /** Where the cable comes from */
  readonly exit?: THREE.Vector3;

  /** radius: of the cage around the big ring; middle: z of the body */
  constructor(m: Materials, parts: RoadParts, radius: number, middle: number) {
    super();
    this.middle = middle;
    const look = frontLook(parts);
    const { toward, lean, high, spread = SPREAD } = look;
    const { width } = parts.chain;
    const away = radius - RADIUS;
    const shift = v3(away * Math.cos(toward), away * Math.sin(toward), middle);
    const same = (name: string, create: () => Part) =>
      keep(`front ${parts.derailleur} ${parts.control} ${name}`, create);
    this.rotation.z = lean;
    const body = same("body", () => look.body(m));
    body.position.copy(shift);
    this.add(body);
    this.links = [spread, -spread].map((z, i) => {
      const link = new Part();
      link.add(same(`link ${i}`, () => look.link(m, i)));
      link.position
        .copy(shift)
        .add(v3(0, high - (i ? (look.drop ?? 0) : 0), z));
      this.add(link);
      return link;
    });
    if (look.clamp) this.clamp = v3(...look.clamp);
    if (look.exit) this.exit = v3(...look.exit);
    this.length = high - look.low;
    this.cage.add(
      same(`cage ${radius} ${width}`, () => {
        const cage = look.cage(m, FRONT_CAGE + width / 2);
        bend(cage, radius, toward);
        return cage;
      }),
    );
    this.add(this.cage);
    const { mount, plate = 8.5 } = look;
    this.plate = plate;
    const { x, y } = mount
      ? rotated({ x: mount.x + shift.x, y: mount.y + shift.y }, lean)
      : hanger(radius);
    this.mount = v3(x, y, middle - (mount ? 11 : 6));
  }

  /** What move() moves */
  get joints(): THREE.Object3D[] {
    return [this.cage, ...this.links];
  }

  /** z: lateral position of the cage */
  move(z: number): void {
    this.cage.position.z = z;
    const swing = Math.asin((z + INWARDS - this.middle) / this.length);
    for (const link of this.links) link.rotation.x = -swing;
  }

  /** wire: held by the outer link, and stretched from this point */
  stretch(wire: THREE.Mesh, start: THREE.Vector3): void {
    const end = this.cableEnd();
    if (!end) return;
    const [link] = this.links;
    if (wire.parent !== link) link.add(wire);
    wire.matrix
      .multiplyMatrices(this.matrix, link.matrix)
      .invert()
      .multiply(rodMatrix(start, end, 0.7));
  }

  /** End of the cable, which moves with the outer link */
  cableEnd(): THREE.Vector3 | undefined {
    const [link] = this.links;
    link.updateMatrix();
    this.updateMatrix();
    return this.clamp
      ?.clone()
      .applyMatrix4(link.matrix)
      .applyMatrix4(this.matrix);
  }
}
