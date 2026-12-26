import * as THREE from "three";
import { PITCH } from "../sim/chain.ts";
import type { DrivetrainPose } from "../sim/pose.ts";
import { decal } from "./decals.ts";
import type { Materials } from "./materials.ts";
import { v3 } from "./shapes.ts";
import { lathe, plate } from "./tubes.ts";

const MAX_LINKS = 256;
/** Width over the pins of the drawn chain, mm */
export const CHAIN_WIDTH = 10;
const PLATE = 1.1;
const INNER_Z = 2.6;
const OUTER_Z = 3.9;
const LATERAL = v3(0, 0, 1);
const WHITE = new THREE.Color("#fff");
// Brighter than white, as it is multiplied by the color of the steel
const HIGHLIGHT = new THREE.Color(5, 0.8, 0);

/** Side plate of a link; flat: the edge away from the sprockets is straight */
function plateShape(flat: boolean): THREE.Shape {
  const r = 4.6;
  const waist = 3.5;
  const p = PITCH;
  const s = new THREE.Shape();
  s.absarc(0, 0, r, Math.PI / 2, (3 * Math.PI) / 2, false);
  s.bezierCurveTo(p / 8, -r, p / 4, -waist, p / 2, -waist);
  s.bezierCurveTo((3 * p) / 4, -waist, (7 * p) / 8, -r, p, -r);
  if (flat) {
    s.absarc(p, 0, r, -Math.PI / 2, 0.2, false);
    s.lineTo(p + r - 0.6, 3.6);
    s.lineTo(-r + 0.6, 3.6);
    return s;
  }
  s.absarc(p, 0, r, -Math.PI / 2, Math.PI / 2, false);
  s.bezierCurveTo((7 * p) / 8, r, (3 * p) / 4, waist, p / 2, waist);
  s.bezierCurveTo(p / 4, waist, p / 8, r, 0, r);
  return s;
}

function plateAt(z: number, flat: boolean): THREE.BufferGeometry {
  return plate(plateShape(flat), z - PLATE / 2, z + PLATE / 2, 0.25, 12);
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
  private rollers: THREE.InstancedMesh;
  private pins: THREE.InstancedMesh;
  private brands: THREE.InstancedMesh;
  private matrix: THREE.Matrix4 = new THREE.Matrix4();
  private color: THREE.Color = new THREE.Color();
  private pin = new THREE.Vector3();
  private x = new THREE.Vector3();
  private y = new THREE.Vector3();
  private z = new THREE.Vector3();

  constructor(materials: Materials, flat = false) {
    const { chainOuter, chainInner, steel } = materials;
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
    this.outer = [OUTER_Z, -OUTER_Z].map((z) =>
      instanced(plateAt(z, flat), chainOuter),
    );
    this.inner = [INNER_Z, -INNER_Z].map((z) =>
      instanced(plateAt(z, flat), chainInner),
    );
    this.half = [cranked, crankedLeft].map((g) => instanced(g, chainOuter));
    this.rollers = instanced(
      lathe(
        [
          [2, -1.9],
          [3.65, -1.9],
          [3.65, 1.9],
          [2, 1.9],
        ],
        20,
      ),
      steel,
    );
    this.pins = instanced(
      lathe(
        [
          [0, -5],
          [1.6, -5],
          [1.9, -4.6],
          [1.9, 4.6],
          [1.6, 5],
          [0, 5],
        ],
        16,
      ),
      steel,
    );
    const brand = decal(
      "GLA",
      (x, y) => v3(PITCH / 2 + x, y, OUTER_Z + PLATE / 2 + 0.05),
      { height: 3.4, color: "#222", font: "bold $px serif" },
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
      this.rollers,
      this.pins,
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
      const plates = isHalfLink ? this.half : i % 2 ? this.outer : this.inner;
      for (const mesh of plates) this.push(mesh, color);
      if (i % 10 === 1 && !isHalfLink) this.push(this.brands, WHITE);

      this.matrix.makeScale(1, 1, narrow).setPosition(this.pin);
      this.push(this.pins, marked && i === 0 ? HIGHLIGHT : WHITE);
      this.push(this.rollers, WHITE);
    }
    for (const mesh of all) {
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
