import { along, type BikeGeometry } from "../../geometry.ts";
import type { Materials } from "../materials.ts";
import { type PostShape, clampPosition } from "../metal/seat.ts";
import {
  type Solid,
  barrel,
  box,
  carve,
  corner,
  melt,
  polygonField,
  sculpt,
  slab,
} from "../sculpt.ts";
import { Part, addSocketHead, at, rod, splined, v3 } from "../shapes.ts";

/** Plate tight on the rails from above */
interface PlateClamp {
  /** Cylinder across the head, which holds the rails */
  barrel: { radius: number; y: number; half: number };
  /** Bolts, forwards from the middle */
  bolts: number[];
}

/** Seatpost whose section follows its edges, up to its clamp */
export interface AeroPost extends Pick<PostShape, "setback"> {
  /**
   * Distance along the seat tube above the rails, then behind its axis, in
   * front of it, and half width
   */
  edges: [d: number, rear: number, front: number, width: number][];
  exponent: number;
  /** Side view of its head when it goes backwards, from the clamp */
  head?: { outline: [x: number, y: number][]; half: number };
  /** Height of its top, from the rails */
  top: number;
  clamp: PlateClamp | "sides";
  material: keyof Materials;
}

const RAIL = 3.5;
/** Half distance between the rails on the clamp */
const RAILS = 22;

const railBars = () =>
  [1, -1].map((s) =>
    barrel([-90, 0, s * RAILS], [90, 0, s * RAILS], RAIL, 0.1),
  );

/** Clamp of Specialized: height of its bolt, across, and drum around it */
const AXLE = -14;
const DRUM = 12.6;

/**
 * Two jaws on each side, tight on the rail by a single bolt across the post:
 * the outer one has two fingers over the rail, and a round skirt
 */
function sideClamp(part: Part, m: Materials): void {
  const rails = railBars();
  const fingers = polygonField(
    [
      [-18, 5.6],
      [-7.5, 5.6],
      [-6, -2.5],
      [6, -2.5],
      [7.5, 5.6],
      [18, 5.6],
      [17, -6],
      [14, -14],
      [12.4, -20.5],
      [7.6, -25.4],
      [0, -27.4],
      [-7.6, -25.4],
      [-12.4, -20.5],
      [-14, -14],
      [-17, -6],
    ],
    1.6,
  );
  for (const side of [1, -1]) {
    const inner = carve(
      0.6,
      melt(
        4,
        barrel([0, AXLE, 0], [0, AXLE, side * 21.6], DRUM - 0.1, 0.4),
        box([0, -3, side * 18], [17.5, 5, 3.6], 1.4),
      ),
      ...rails,
    );
    const outer = carve(
      0.6,
      melt(
        5,
        slab(fingers, side * 24.7 - 2.3, side * 24.7 + 2.3, 1.4),
        barrel([0, AXLE, side * 23], [0, AXLE, side * 29], 8, 1),
      ),
      ...rails,
      // Seat of the head of the bolt
      barrel([0, AXLE, side * 27.6], [0, AXLE, side * 40], 6, 0.1),
    );
    const [z0, z1] = side > 0 ? [-2, 32] : [-32, 2];
    part.solid(sculpt(inner, [-20, -30, z0, 20, 6, z1], 0.8), m.anodized);
    part.solid(sculpt(outer, [-21, -30, z0, 21, 9, z1], 0.8), m.anodized);
    addSocketHead(
      part,
      v3(0, AXLE, side * 27.6),
      v3(0, 0, side),
      [5.6, 2.8],
      [m.black, m.black],
    );
  }
}

/** Half cylinder in the head, below the rails, and plate above them */
function plateClamp(
  part: Part,
  m: Materials,
  { barrel: { radius, y: height, half: wide }, bolts }: PlateClamp,
  top: number,
): void {
  const rails = railBars();
  part.solid(
    sculpt(
      carve(
        0.6,
        barrel([0, height, -wide], [0, height, wide], radius, 1),
        ...rails,
        box([0, 20, 0], [60, 20.2, 60], 0.1),
      ),
      [-radius - 3, height - radius - 3, -wide - 3, radius + 3, 4, wide + 3],
      0.8,
    ),
    m.anodized,
  );
  const [u0, u1] = [Math.min(...bolts) - 7, Math.max(...bolts) + 7];
  part.solid(
    sculpt(
      carve(
        0.6,
        melt(
          4,
          ...[1, -1].map((s) =>
            barrel([-18, 1.4, s * RAILS], [18, 1.4, s * RAILS], 5, 1.2),
          ),
          box([0, 5, 0], [18, 2.4, RAILS], 1.4),
          box([(u0 + u1) / 2, 5.6, 0], [(u1 - u0) / 2, 2.6, 8.5], 1.8),
        ),
        ...rails,
        box([0, -20.2, 0], [90, 20.6, 60], 0.1),
      ),
      [Math.min(u0, -18) - 4, -2, -30, Math.max(u1, 18) + 4, 12, 30],
      0.9,
    ),
    m.anodized,
  );
  for (const x of bolts) {
    part.solid(rod(v3(x, top - 8), v3(x, 11), 2.4), m.steel);
    addSocketHead(part, v3(x, 8), v3(0, 1), [4, 3.4], [m.steel, m.black]);
  }
}

export function createAeroPost(
  m: Materials,
  railHeight: number,
  g: BikeGeometry,
  shape: AeroPost,
): Part {
  const part = new Part();
  const { setback, exponent: n, edges, head } = shape;
  const material = m[shape.material];
  const [rear, front, half] = [1, 2, 3].map((k) =>
    splined(...edges.map((e): [number, number] => [e[0], e[k]])),
  );
  const clamp = at(clampPosition(railHeight, g, shape));
  const { x: ax, y: ay } = g.seatAxis;
  const bottom = at(along(g.j, g.seatAxis, -40)).sub(clamp);
  const start = (bottom.x - setback) * ax + bottom.y * ay;

  const post: Solid = (x, y, z) => {
    const u = x - setback;
    const d = u * ax + y * ay;
    const out = u * ay - y * ax;
    const [a, b, w] = [front(d), rear(d), half(d)];
    const tall = (a + b) / 2;
    const r =
      (Math.abs((out - (a - b) / 2) / tall) ** n + Math.abs(z / w) ** n) **
      (1 / n);
    return corner(
      corner((r - 1) * w + 1.5, y - shape.top + 2.5) - 1.5,
      start - d,
    );
  };
  const body = head
    ? melt(
        7,
        post,
        slab(polygonField(head.outline, 3), -head.half, head.half, 5),
      )
    : post;
  const across =
    shape.clamp === "sides" ? { radius: DRUM, y: AXLE } : shape.clamp.barrel;
  part.solid(
    sculpt(
      carve(
        0.8,
        body,
        barrel([0, across.y, -60], [0, across.y, 60], across.radius),
      ),
      [
        Math.floor(
          Math.min(setback - rear(0), ...(head?.outline ?? []).map(([x]) => x)),
        ) - 8,
        Math.floor(bottom.y) - 14,
        -24,
        Math.ceil(bottom.x + front(start)) + 8,
        4,
        24,
      ],
      1,
    ),
    material,
  );
  if (shape.clamp === "sides") sideClamp(part, m);
  else plateClamp(part, m, shape.clamp, shape.top);
  part.position.copy(clamp);
  return part;
}
