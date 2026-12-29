import * as THREE from "three";
import { type Surface, Tube, type TubeOptions } from "./road/blend.ts";
import { type Solid, sculpt } from "./sculpt.ts";
import { v3 } from "./shapes.ts";

/*
 * Track ends which the stays melt into, and the rest of the frame: they are
 * two meshes, as the ends need finer cells
 */

export interface TubeShape {
  curve: THREE.Curve<THREE.Vector3>;
  options: TubeOptions & {
    width: (t: number) => number;
    up: (t: number) => number;
  };
}

/** End of a curve */
class CurveEnd extends THREE.Curve<THREE.Vector3> {
  private readonly whole: THREE.Curve<THREE.Vector3>;
  private readonly from: number;

  constructor(whole: THREE.Curve<THREE.Vector3>, from: number) {
    super();
    this.whole = whole;
    this.from = from;
  }

  override getPoint(t: number, target = v3()): THREE.Vector3 {
    return this.whole.getPointAt(this.from + (1 - this.from) * t, target);
  }
}

/** The tube without its start, up to where a condition becomes true */
export function tubeFrom(
  { curve, options }: TubeShape,
  isAfter: (p: THREE.Vector3) => boolean,
): Tube {
  let [from, after] = [0, 1];
  for (let i = 0; i < 16; i++) {
    const middle = (from + after) / 2;
    if (isAfter(curve.getPointAt(middle))) after = middle;
    else from = middle;
  }
  const whole = (t: number) => from + (1 - from) * t;
  return new Tube(new CurveEnd(curve, from), {
    ...options,
    // Hidden in the track end
    open: [true, false],
    width: (t) => options.width(whole(t)),
    up: (t) => options.up(whole(t)),
  });
}

/** Track ends: from their front to the open end, behind the axle at the rear */
export const SLOT_BEHIND = 8;
/** Half heights of the slot, and of the steel plates around it */
export const SLOT = 5.2;
export const PLATE = 14.2;

/**
 * Slope of a distance, exactly as for the normals of blend.ts: its corners are
 * not symmetrical. side: -1 for what is then mirrored, as the tubes are not.
 */
function gradient(solid: Solid, { x, y, z }: THREE.Vector3, side: 1 | -1) {
  const e = 2;
  const f = side * e;
  const a = solid(x + e, y - e, z - f);
  const b = solid(x - e, y - e, z + f);
  const c = solid(x - e, y + e, z - f);
  const d = solid(x + e, y + e, z + f);
  return v3(a - b - c + d, d + c - a - b, side * (b + d - a - c)).normalize();
}

/** Attribute with the normals of the mirror image, before it is mirrored */
const MIRRORED = "mirroredNormal";

/** The track ends go on that far over the start of the tubes, and above them */
const OVERLAP = 8;
export const COVER = 0.05;

interface TrackEnd {
  solid: Solid;
  /** The tubes which start in it, thinner by COVER */
  stays: Solid;
  /** How far a point is beyond the place where the tubes go on alone */
  beyond: (x: number, y: number) => number;
  bounds: [number, number, number, number, number, number];
}

/** Right track end, which covers the start of the tubes */
export function mouldTrackEnd({
  solid,
  stays,
  beyond: beyondJoint,
  bounds,
}: TrackEnd): THREE.BufferGeometry {
  const geometry = sculpt(solid, bounds, 1);
  // The tubes go on alone, with the same surface and the same normals
  const position = geometry.getAttribute("position");
  const normal = geometry.getAttribute("normal");
  const mirrored = normal.clone();
  geometry.setAttribute(MIRRORED, mirrored);
  /** How far a vertex is beyond the start of the tubes */
  const beyond = Array.from({ length: position.count }, (_, i) =>
    beyondJoint(position.getX(i), position.getY(i)),
  );
  const [tight, place] = [v3(), v3()];
  beyond.forEach((d, i) => {
    const share = THREE.MathUtils.smoothstep(d, -14, OVERLAP - 3);
    if (share === 0 || d > OVERLAP + 2) return;
    place.fromBufferAttribute(position, i);
    for (const [normals, side] of [
      [normal, 1],
      [mirrored, -1],
    ] as const) {
      const wide = gradient(stays, place, side);
      tight.fromBufferAttribute(normals, i).lerp(wide, share).normalize();
      normals.setXYZ(i, tight.x, tight.y, tight.z);
    }
  });
  const index = Array.from(geometry.index!.array);
  geometry.setIndex(
    index.filter((_, i) => {
      const first = i - (i % 3);
      return index.slice(first, first + 3).every((v) => beyond[v] < OVERLAP);
    }),
  );
  return geometry;
}

/** Adds a mesh and the mirror image of another one, or its own, to a surface */
export function withBothSides(
  { positions, normals, index }: Surface,
  geometry: THREE.BufferGeometry,
  other = geometry,
): Surface {
  const count = positions.length / 3;
  const added = geometry.getAttribute("position").count;
  const mirrored = (name: string) =>
    Array.from(other.getAttribute(name).array, (v, i) =>
      i % 3 === 2 ? -v : v,
    );
  const join = (before: Float32Array, name: string, turned = name) =>
    Float32Array.from([
      ...before,
      ...geometry.getAttribute(name).array,
      ...mirrored(turned),
    ]);
  const right = Array.from(geometry.index!.array, (i) => count + i);
  const turned = other.index!.array;
  const left = Array.from(turned, (_, i) => {
    // The other way around
    const k = i % 3;
    return turned[k === 0 ? i : k === 1 ? i + 1 : i - 1] + count + added;
  });
  return {
    positions: join(positions, "position"),
    normals: join(normals, "normal", MIRRORED),
    index: Uint32Array.from([...index, ...right, ...left]),
  };
}
