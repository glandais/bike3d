import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { PITCH } from "../sim/chain.ts";
import type { DrivetrainPose } from "../sim/pose.ts";
import { decal } from "./decals.ts";
import type { Materials } from "./materials.ts";
import { v3 } from "./shapes.ts";
import { lathe, polygon, stamped } from "./tubes.ts";

const MAX_LINKS = 256;
/** Width over the pins of the drawn chain, mm */
export const CHAIN_WIDTH = 10;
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

/** Cranked plate of the half link closing a chain with an odd length */
function crankedPlate(): THREE.BufferGeometry {
  const bar = new THREE.BoxGeometry(PITCH, 8.4, PLATE, 24, 1, 1);
  bar.translate(PITCH / 2, 0, 0);
  const position = bar.getAttribute("position");
  for (let i = 0; i < position.count; i++) {
    const t = THREE.MathUtils.smoothstep(position.getX(i) / PITCH, 0.35, 0.65);
    position.setZ(i, position.getZ(i) + INNER_Z + (OUTER_Z - INNER_Z) * t);
  }
  bar.computeVertexNormals();
  return bar;
}

/** Same colors as a gauge: green is idle, red is tight, blue is squeezed */
function loadColor(load: number, color: THREE.Color): THREE.Color {
  const hue = 120 - 120 * THREE.MathUtils.clamp(load, -1, 1);
  return color.setHSL(hue / 360, 1, 0.5);
}

/** The links of the chain, drawn between the pins of the simulation */
export class ChainView {
  group: THREE.Group = new THREE.Group();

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

  constructor(materials: Materials, flat = false) {
    const { chainOuter, chainInner, steel, pit } = materials;
    const instanced = (g: THREE.BufferGeometry, m: THREE.Material) => {
      const mesh = new THREE.InstancedMesh(g, m, MAX_LINKS);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      this.group.add(mesh);
      return mesh;
    };
    const cranked = crankedPlate();
    const crankedLeft = cranked.clone().rotateX(Math.PI);
    const pair = (z: number, m: THREE.Material, hole?: THREE.Path) =>
      [z, -z].map((side) => instanced(plateAt(side, flat, hole), m));
    this.outer = pair(
      OUTER_Z,
      chainOuter,
      flat ? flatTopHole(true) : undefined,
    );
    this.inner = pair(
      INNER_Z,
      chainInner,
      flat ? flatTopHole(false) : undefined,
    );
    this.quick = pair(OUTER_Z, chainOuter, lockSlot());
    this.half = [cranked, crankedLeft].map((g) => instanced(g, chainOuter));
    this.rollers = instanced(
      lathe(
        [
          [ROLLER, -1.95],
          [ROLLER, 1.95],
        ],
        16,
      ),
      steel,
    );
    // Hollow pins, only their ends are visible
    const end = OUTER_Z + PLATE / 2;
    this.pins = instanced(
      lathe(
        [-1, 1].flatMap((side) => {
          const profile: [number, number][] = [
            [0, side * (end - 0.7)],
            [0.9, side * 5],
            [1.6, side * 5],
            [1.8, side * (end - 0.1)],
          ];
          return side < 0 ? profile : profile.reverse();
        }),
        12,
      ),
      steel,
    );
    const bore = new THREE.CircleGeometry(0.9, 12).translate(0, 0, end + 0.22);
    this.bores = instanced(
      mergeGeometries([bore, bore.clone().rotateY(Math.PI)]),
      pit,
    );
    this.bores.castShadow = false;
    const brand = decal(
      "GLA",
      (x, y) =>
        v3(PITCH / 2 + x, y - (flat ? 1.6 : 0), OUTER_Z + PLATE / 2 + 0.05),
      { height: flat ? 2 : 3.4, color: "#222", font: "bold $px serif" },
    );
    this.brands = instanced(brand.geometry, brand.material as THREE.Material);
    this.brands.castShadow = false;
  }

  /**
   * narrow: scale of the width, as derailleur chains are thinner.
   * colored: shows the load of the links; marked: highlights the first pin.
   */
  update(
    { pins, load }: DrivetrainPose,
    { narrow = 1, colored = false, marked = false },
  ): void {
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
