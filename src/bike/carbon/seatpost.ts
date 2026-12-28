import {
  along,
  type BikeGeometry,
  type GeometryParams,
} from "../../geometry.ts";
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

/** Seatpost whose section follows its edges, up to its clamp */
export interface AeroPost
  extends Pick<PostShape, "height" | "least" | "setback"> {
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
  /** Cylinder across the head, which holds the rails */
  barrel: { radius: number; y: number; half: number };
  /** Bolts of the clamp, forwards from its middle */
  bolts: number[];
  material: keyof Materials;
}

const RAIL = 3.5;
/** Half distance between the rails on the clamp */
const RAILS = 22;

export function createAeroPost(
  m: Materials,
  p: GeometryParams,
  g: BikeGeometry,
  shape: AeroPost,
): Part {
  const part = new Part();
  const { setback, exponent: n, edges, head } = shape;
  const material = m[shape.material];
  const [rear, front, half] = [1, 2, 3].map((k) =>
    splined(...edges.map((e): [number, number] => [e[0], e[k]])),
  );
  const clamp = at(clampPosition(p, g, shape));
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
    return corner(corner((r - 1) * w, y - shape.top + 1), start - d);
  };
  const body = head
    ? melt(
        7,
        post,
        slab(polygonField(head.outline, 3), -head.half, head.half, 5),
      )
    : post;
  const { radius, y: height, half: wide } = shape.barrel;
  const rails = [1, -1].map((s) =>
    barrel([-90, 0, s * RAILS], [90, 0, s * RAILS], RAIL, 0.1),
  );
  part.solid(
    sculpt(
      carve(0.8, body, barrel([0, height, -60], [0, height, 60], radius)),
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
  const [u0, u1] = [Math.min(...shape.bolts) - 7, Math.max(...shape.bolts) + 7];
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
  for (const x of shape.bolts) {
    part.solid(rod(v3(x, shape.top - 8), v3(x, 11), 2.4), m.steel);
    addSocketHead(part, v3(x, 8), v3(0, 1), [4, 3.4], [m.steel, m.black]);
  }
  part.position.copy(clamp);
  return part;
}
