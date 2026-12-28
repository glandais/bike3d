import * as THREE from "three";
import { type Drawing, artwork } from "../decals.ts";
import { type Projection, projector } from "../look/project.ts";
import type { Tube } from "../road/blend.ts";
import { v3 } from "../shapes.ts";

interface Fit {
  /** See projector */
  limit?: number;
  /** Of the height, for a distance from the centre along the drawing */
  scale?: (along: number) => number;
}

/** Prints flat drawings on the surfaces of a frame */
export class Printer {
  private readonly group: THREE.Group;
  private readonly surface: THREE.BufferGeometry;
  private readonly known = new Map<string, Projection>();

  constructor(group: THREE.Group, surface: THREE.BufferGeometry) {
    this.group = group;
    this.surface = surface;
  }

  /** Seen with u to the right and v upwards; limit: see projector */
  private on(u: THREE.Vector3, v: THREE.Vector3, limit?: number): Projection {
    const key = [...u, ...v, limit].join();
    let projection = this.known.get(key);
    if (!projection) {
      projection = projector(this.surface, u, v, limit);
      this.known.set(key, projection);
    }
    return projection;
  }

  /** Centred on a point, with the text along u */
  print(
    drawing: Drawing,
    center: THREE.Vector3,
    [u, v]: [u: THREE.Vector3, v: THREE.Vector3],
    [height, width]: [height: number, width?: number],
    { limit, scale = () => 1 }: Fit = {},
  ): void {
    const onSurface = this.on(u, v, limit);
    const [a, b] = [center.dot(u), center.dot(v)];
    this.group.add(
      artwork(
        drawing,
        (x, y) => onSurface(a + x, b + y * scale(x), [a + x, b]),
        height,
        width,
        height > 15
          ? { rows: 44, ...(width && width < height && { columns: 28 }) }
          : {},
      ),
    );
  }

  /**
   * Bent around a tube, at a distance from its start. angle: the one of its
   * middle, see Tube; up: 1 or -1, top of the drawing along the tube
   */
  around(
    drawing: Drawing,
    tube: Tube,
    d: number,
    angle: number,
    [height, width]: [height: number, width: number],
    up: number,
  ): void {
    const radius = tube.point(d / tube.length, angle).out.length();
    this.group.add(
      artwork(
        drawing,
        (x, y) => {
          const { axis, out } = tube.point(
            (d + up * y) / tube.length,
            angle - (up * x) / radius,
          );
          return axis.add(out.setLength(out.length() + 0.15));
        },
        height,
        width,
        { columns: 28, rows: 12 },
      ),
    );
  }

  /** On the front of the head tube, at a distance from its top */
  front(
    drawing: Drawing,
    head: Tube,
    d: number,
    size: [height: number, width?: number],
  ): void {
    const [a, b] = [0, 1].map((t) => head.point(t, 0).axis);
    const up = a.clone().sub(b).normalize();
    this.print(
      drawing,
      a.clone().addScaledVector(up, -d),
      [v3(0, 0, -1), up],
      size,
    );
  }

  /**
   * On both sides of a tube, between two distances from its start, or the other
   * way to read it backwards. On the left, the text goes the other way, or the
   * same way with its top on the other side.
   */
  sides(
    drawing: Drawing,
    tube: Tube,
    [from, to]: [from: number, to: number],
    height: number,
    {
      above = 0,
      left = "turned",
      other = drawing,
      ...fit
    }: Fit & {
      above?: number;
      left?: "turned" | "upside down";
      /** Drawing on the left, when it differs */
      other?: Drawing;
    } = {},
  ): void {
    const place = (d: number) => {
      const p = tube.point(d / tube.length, 0).axis;
      return v3(p.x, p.y);
    };
    const [a, b] = [place(from), place(to)];
    const dir = b.clone().sub(a).normalize();
    const up = v3(-dir.y, dir.x);
    const center = a.add(b).multiplyScalar(0.5).addScaledVector(up, above);
    this.both(drawing, center, dir, [height, Math.abs(to - from)], left, {
      ...fit,
      other,
    });
  }

  /** On both sides of the bike, see sides */
  both(
    drawing: Drawing,
    center: THREE.Vector3,
    dir: THREE.Vector3,
    size: [height: number, width?: number],
    left: "turned" | "upside down" = "turned",
    { limit, scale, other = drawing }: Fit & { other?: Drawing } = {},
  ): void {
    const up = v3(-dir.y, dir.x);
    this.print(drawing, center, [dir, up], size, { limit, scale });
    const [s, t] = left === "turned" ? [-1, 1] : [1, -1];
    this.print(
      other,
      center,
      [dir.clone().multiplyScalar(s), up.multiplyScalar(t)],
      size,
      { limit, scale: scale && ((x) => scale(s * x)) },
    );
  }
}
