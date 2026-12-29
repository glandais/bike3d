import * as THREE from "three";
import {
  mergeGeometries,
  toCreasedNormals,
} from "three/addons/utils/BufferGeometryUtils.js";
import { PITCH } from "../sim/chain.ts";
import type { DrivetrainPose } from "../sim/pose.ts";
import { decal } from "./decals.ts";
import type { Materials } from "./materials.ts";
import { v3 } from "./shapes.ts";
import { lathe, polygon, stamped } from "./tubes.ts";

const MAX_LINKS = 256;
/**
 * track: thick chain without derailleur; flatTop: SRAM; road: the other
 * derailleur chains, like the Shimano HG901
 */
export type ChainKind = "track" | "flatTop" | "road";
/** Width over the pins of the drawn chains, mm */
const WIDTH: Record<ChainKind, number> = { track: 10, flatTop: 10, road: 5.66 };
const PLATE = 1.3;
const INNER_Z = 2.7;
const OUTER_Z = 4.05;
const ROLLER = 3.85;
/** Half height of the plates around the pins, then between them */
const HEAD = 4.35;
const WAIST = 2.9;
const LATERAL = v3(0, 0, 1);
const WHITE = new THREE.Color("#fff");
// Brighter than white, as it is multiplied by the color of the steel
const HIGHLIGHT = new THREE.Color(5, 0.8, 0);

/** Points of an arc around a pin, angles in degrees */
const arc = (x: number, r: number, from: number, to: number, n: number) =>
  Array.from({ length: n + 1 }, (_, i): [number, number] => {
    const a = THREE.MathUtils.degToRad(from + ((to - from) * i) / n);
    return [x + r * Math.cos(a), r * Math.sin(a)];
  });

/** Side plate of a link; flat: the edge away from the sprockets is straight */
function plateShape(flat: boolean): THREE.Shape {
  // Between the heads, the edge is hollow
  const hollow: [number, number][] = [0.27, 0.39, 0.5, 0.61, 0.73].map((t) => [
    t * PITCH,
    -WAIST - (HEAD - WAIST) * (2 * Math.abs(2 * t - 1)) ** 2 * 0.7,
  ]);
  const top: [number, number][] = flat
    ? []
    : hollow.map(([x, y]): [number, number] => [PITCH - x, -y]);
  return polygon([
    ...arc(0, HEAD, 90, 290, 7),
    ...hollow,
    ...arc(PITCH, HEAD, 250, 450, 7),
    ...top,
  ]);
}

/** Openings of the light flat top chains, above the middle of the pins */
function flatTopHole(outer: boolean): THREE.Path {
  const half = PITCH / 2;
  const [y, top, bottom] = outer ? [-0.4, 3.5, 2.6] : [1.3, 3.9, 3.9];
  return new THREE.Path([
    new THREE.Vector2(half - top, 2.6),
    new THREE.Vector2(half + top, 2.6),
    new THREE.Vector2(half + bottom, y),
    new THREE.Vector2(half - bottom, y),
  ]);
}

/** Lock of the quick link: the pin slides in this slot */
function lockSlot(): THREE.Path {
  const path = new THREE.Path();
  path.absarc(3.4, 0, 1.5, Math.PI / 2, -Math.PI / 2, true);
  path.absarc(0, 0, 2.2, -0.7, 0.7, true);
  path.closePath();
  return path;
}

function plateAt(z: number, flat: boolean, hole?: THREE.Path) {
  const shape = plateShape(flat);
  if (hole) shape.holes.push(hole);
  return stamped(shape, z - PLATE / 2, z + PLATE / 2, {
    chamfer: 0.35,
    side: Math.sign(z),
    curveSegments: 4,
  });
}

/** Plate of the road chain, on the side of positive z; sizes of the HG901 */
interface RoadPlate {
  /** Radius around the pins, then of the hollows between them */
  head: number;
  hollow: number;
  /** Faces towards the middle of the chain, and away from it */
  z: [number, number];
}
const ROAD_INNER: RoadPlate = { head: 4, hollow: 9.985, z: [1.11, 1.81] };
const ROAD_OUTER: RoadPlate = { head: 4.215, hollow: 8.495, z: [2, 2.79] };
/** Radius of the pins of the road chain */
const PIN = 2;
/** Chamfers of the road plates: along the plate, then across it */
const CHAMFER = [0.55, 0.38];
/** The ends of the plates have no chamfer up to this angle, degrees */
const BARE_END = 25;

/**
 * Outline of a road plate, counterclockwise: the arcs of the heads and of the
 * hollows are tangent. waist: from 0 on the heads to 1 in the hollows;
 * end: angle from the end of the plate, 180 in the hollows
 */
function roadOutline({ head, hollow }: RoadPlate) {
  const { degToRad, radToDeg } = THREE.MathUtils;
  const half = PITCH / 2;
  const center = Math.sqrt((head + hollow) ** 2 - half ** 2);
  const tangent = 180 - radToDeg(Math.atan2(center, half));
  const angles = [0, BARE_END - 7, BARE_END, 41, 57, 73, 89, 105, tangent];
  const quarter = [
    ...angles.map((end) => {
      const a = degToRad(end);
      const [x, y] = [half + head * Math.cos(a), head * Math.sin(a)];
      return { x, y, end, waist: 0 };
    }),
    ...[0.75, 0.5, 0.25].map((t) => {
      const a = degToRad((tangent - 90) * t);
      const [x, y] = [hollow * Math.sin(a), center - hollow * Math.cos(a)];
      return { x, y, end: 180, waist: 1 };
    }),
  ];
  const middle = { x: 0, y: center - hollow, end: 180, waist: 1 };
  const left = quarter.map((p) => ({ ...p, x: -p.x })).reverse();
  const top = [...quarter, middle, ...left];
  // Without both ends, which are already there
  const bottom = top.slice(1, -1).map((p) => ({ ...p, x: -p.x, y: -p.y }));
  return [...top, ...bottom].map((p) => ({ ...p, x: p.x + half }));
}

/**
 * The inner plates are chamfered inside, where the teeth come in. The outer
 * ones are inside between the pins, and outside around them.
 */
function roadPlate(plate: RoadPlate, side: number): THREE.BufferGeometry {
  const points = roadOutline(plate);
  const n = points.length;
  const outer = plate === ROAD_OUTER;
  const [z0, z1] = plate.z;
  const across = points.map((_, i) => {
    const [a, b] = [points[(i + n - 1) % n], points[(i + 1) % n]];
    return new THREE.Vector2(a.y - b.y, b.x - a.x).normalize();
  });
  const ring = (z: number, amount: (p: (typeof points)[number]) => number) => {
    const inwards = z === z0 ? 1 : -1;
    const sizes = points.map(amount);
    const edge = points.map(({ x, y }, i) =>
      v3(x, y, z + inwards * sizes[i] * CHAMFER[1]),
    );
    const face = points.map(({ x, y }, i) => {
      const { x: dx, y: dy } = across[i];
      const d = sizes[i] * CHAMFER[0];
      return v3(x + dx * d, y + dy * d, z);
    });
    return { edge, face };
  };
  const back = ring(z0, ({ end, waist }) =>
    outer ? waist : Number(end >= BARE_END),
  );
  const front = ring(z1, ({ end, waist }) =>
    outer && end >= BARE_END ? 1 - waist : 0,
  );
  const positions: number[] = [];
  const add = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => {
    // Without the chamfer, both of its edges are the same
    if (a.equals(b) || b.equals(c) || c.equals(a)) return;
    for (const p of side > 0 ? [a, b, c] : [a, c, b])
      positions.push(p.x, p.y, side * p.z);
  };
  const rings = [back.face, back.edge, front.edge, front.face];
  for (let k = 0; k < 3; k++)
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      add(rings[k][i], rings[k][j], rings[k + 1][j]);
      add(rings[k][i], rings[k + 1][j], rings[k + 1][i]);
    }
  // The pins hide the walls of their holes, but one can see through them
  const holes = [0, PITCH].map((x) =>
    arc(x, PIN - 0.1, 0, -330, 11).map(([x, y]) => new THREE.Vector2(x, y)),
  );
  for (const { face } of [front, back]) {
    const flat = face.map(({ x, y }) => new THREE.Vector2(x, y));
    const all = [...flat, ...holes.flat()].map(({ x, y }) =>
      v3(x, y, face[0].z),
    );
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(flat, holes))
      if (face === front.face) add(all[a], all[b], all[c]);
      else add(all[a], all[c], all[b]);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(positions, 3),
  );
  return toCreasedNormals(geometry, 0.55);
}

/** Quick link of the road chain: an outer plate with the slot of its lock */
function roadQuickPlate(side: number): THREE.BufferGeometry {
  const shape = polygon(roadOutline(ROAD_OUTER).map(({ x, y }) => [x, y]));
  const pin = new THREE.Path().absarc(
    PITCH,
    0,
    PIN - 0.1,
    0,
    2 * Math.PI,
    true,
  );
  shape.holes.push(lockSlot(), pin);
  const [z0, z1] = ROAD_OUTER.z;
  const [low, high] = side > 0 ? [z0, z1] : [-z1, -z0];
  return stamped(shape, low, high, { side, curveSegments: 6 });
}

/** Cranked plate of the half link closing a chain with an odd length */
function crankedPlate(
  height: number,
  thickness: number,
  inner: number,
  outer: number,
): THREE.BufferGeometry {
  const bar = new THREE.BoxGeometry(PITCH, height, thickness, 24, 1, 1);
  bar.translate(PITCH / 2, 0, 0);
  const position = bar.getAttribute("position");
  for (let i = 0; i < position.count; i++) {
    const t = THREE.MathUtils.smoothstep(position.getX(i) / PITCH, 0.35, 0.65);
    position.setZ(i, position.getZ(i) + inner + (outer - inner) * t);
  }
  bar.computeVertexNormals();
  return bar;
}

/** Geometries of a chain; the plates are pairs, right then left */
interface ChainShapes {
  outer: THREE.BufferGeometry[];
  inner: THREE.BufferGeometry[];
  quick: THREE.BufferGeometry[];
  cranked: THREE.BufferGeometry;
  roller: THREE.BufferGeometry;
  pin: THREE.BufferGeometry;
  /** Dark hole of the hollow pins */
  bore: THREE.BufferGeometry;
  brand: { y: number; z: number; height: number };
}

/** Surface of a pin, from the profile of its right end */
function pinShape(end: [number, number][], segments: number) {
  const left = end.map(([r, z]): [number, number] => [r, -z]);
  return lathe([...left, ...end.toReversed()], segments);
}

function thickShapes(flat: boolean): ChainShapes {
  const pair = (z: number, hole?: THREE.Path) =>
    [z, -z].map((side) => plateAt(side, flat, hole));
  // Only the ends of the pins are visible
  const end = OUTER_Z + PLATE / 2;
  const bore = new THREE.CircleGeometry(0.9, 12).translate(0, 0, end + 0.22);
  return {
    outer: pair(OUTER_Z, flat ? flatTopHole(true) : undefined),
    inner: pair(INNER_Z, flat ? flatTopHole(false) : undefined),
    quick: pair(OUTER_Z, lockSlot()),
    cranked: crankedPlate(8.4, PLATE, INNER_Z, OUTER_Z),
    roller: lathe(
      [
        [ROLLER, -1.95],
        [ROLLER, 1.95],
      ],
      16,
    ),
    pin: pinShape(
      [
        [0, end - 0.7],
        [0.9, 5],
        [1.6, 5],
        [1.8, end - 0.1],
      ],
      12,
    ),
    bore: mergeGeometries([bore, bore.clone().rotateY(Math.PI)]),
    brand: { y: flat ? -1.6 : 0, z: end + 0.05, height: flat ? 2 : 3.4 },
  };
}

function roadShapes(): ChainShapes {
  const pair = (make: (side: number) => THREE.BufferGeometry) =>
    [1, -1].map(make);
  const [inner, outer] = [ROAD_INNER, ROAD_OUTER].map(
    ({ z: [z0, z1] }) => (z0 + z1) / 2,
  );
  return {
    outer: pair((side) => roadPlate(ROAD_OUTER, side)),
    inner: pair((side) => roadPlate(ROAD_INNER, side)),
    quick: pair(roadQuickPlate),
    cranked: crankedPlate(8, 0.7, inner, outer),
    roller: lathe(
      [
        [3.7, -1],
        [ROLLER, -0.85],
        [ROLLER, 0.85],
        [3.7, 1],
      ],
      16,
    ),
    // One can see through them
    pin: pinShape(
      [
        [0.825, 2.31],
        [1.35, 2.83],
        [PIN - 0.08, 2.83],
        [PIN, 2.75],
      ],
      16,
    ),
    bore: lathe(
      [
        [0.825, 2.31],
        [0.825, -2.31],
      ],
      16,
    ),
    brand: { y: 0, z: ROAD_OUTER.z[1] + 0.03, height: 2.6 },
  };
}

/** Same colors as a gauge: green is idle, red is tight, blue is squeezed */
function loadColor(load: number, color: THREE.Color): THREE.Color {
  const hue = 120 - 120 * THREE.MathUtils.clamp(load, -1, 1);
  return color.setHSL(hue / 360, 1, 0.5);
}

/** The links of the chain, drawn between the pins of the simulation */
export class ChainView {
  group: THREE.Group = new THREE.Group();

  /** Over the pins of the drawn chain, mm */
  private readonly width: number;
  private outer: THREE.InstancedMesh[];
  private inner: THREE.InstancedMesh[];
  private half: THREE.InstancedMesh[];
  private quick: THREE.InstancedMesh[];
  private rollers: THREE.InstancedMesh;
  private pins: THREE.InstancedMesh;
  private bores: THREE.InstancedMesh;
  private brands: THREE.InstancedMesh;
  private matrix: THREE.Matrix4 = new THREE.Matrix4();
  private color: THREE.Color = new THREE.Color();
  private pin = new THREE.Vector3();
  private x = new THREE.Vector3();
  private y = new THREE.Vector3();
  private z = new THREE.Vector3();

  constructor(materials: Materials, kind: ChainKind) {
    this.width = WIDTH[kind];
    const { chainOuter, chainInner, steel, pit } = materials;
    const instanced = (g: THREE.BufferGeometry, m: THREE.Material) => {
      const mesh = new THREE.InstancedMesh(g, m, MAX_LINKS);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      this.group.add(mesh);
      return mesh;
    };
    const shapes =
      kind === "road" ? roadShapes() : thickShapes(kind !== "track");
    const { cranked, brand: at } = shapes;
    const crankedLeft = cranked.clone().rotateX(Math.PI);
    this.outer = shapes.outer.map((g) => instanced(g, chainOuter));
    this.inner = shapes.inner.map((g) => instanced(g, chainInner));
    this.quick = shapes.quick.map((g) => instanced(g, chainOuter));
    this.half = [cranked, crankedLeft].map((g) => instanced(g, chainOuter));
    this.rollers = instanced(shapes.roller, steel);
    this.pins = instanced(shapes.pin, steel);
    this.bores = instanced(shapes.bore, pit);
    this.bores.castShadow = false;
    const brand = decal("GLA", (x, y) => v3(PITCH / 2 + x, y + at.y, at.z), {
      height: at.height,
      color: "#222",
      font: "bold $px serif",
    });
    this.brands = instanced(brand.geometry, brand.material as THREE.Material);
    this.brands.castShadow = false;
  }

  /**
   * width: over the pins, mm; the one of the drawn chain by default.
   * colored: shows the load of the links; marked: highlights the first pin.
   */
  update(
    { pins, load }: DrivetrainPose,
    { width = this.width, colored = false, marked = false },
  ): void {
    const narrow = width / this.width;
    const all = [
      ...this.outer,
      ...this.inner,
      ...this.half,
      ...this.quick,
      this.rollers,
      this.pins,
      this.bores,
      this.brands,
    ];
    for (const mesh of all) mesh.count = 0;

    const n = Math.min(load.length, MAX_LINKS);
    const { x, y, z } = this;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      this.pin.fromArray(pins, 3 * i);
      x.fromArray(pins, 3 * j).sub(this.pin);
      if (x.lengthSq() === 0) continue;
      y.crossVectors(LATERAL, x).normalize();
      z.crossVectors(x, y).setLength(narrow);
      x.divideScalar(PITCH);
      this.matrix.makeBasis(x, y, z).setPosition(this.pin);
      const color = colored ? loadColor(load[i], this.color) : WHITE;
      const isHalfLink = n % 2 === 1 && i === n - 1;
      const isQuickLink = i === 1 && n > 2;
      const outer = isQuickLink ? this.quick : this.outer;
      const plates = isHalfLink ? this.half : i % 2 ? outer : this.inner;
      for (const mesh of plates) this.push(mesh, color);
      if (i % 10 === 5 && !isHalfLink) this.push(this.brands, WHITE);

      this.matrix.makeScale(1, 1, narrow).setPosition(this.pin);
      this.push(this.pins, marked && i === 0 ? HIGHLIGHT : WHITE);
      this.push(this.bores, WHITE);
      this.push(this.rollers, WHITE);
    }
    for (const mesh of all) {
      mesh.visible = mesh.count > 0;
      if (!mesh.visible) continue;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }

  private push(mesh: THREE.InstancedMesh, color: THREE.Color): void {
    mesh.setMatrixAt(mesh.count, this.matrix);
    mesh.setColorAt(mesh.count, color);
    mesh.count++;
  }
}
