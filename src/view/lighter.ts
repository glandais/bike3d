import * as THREE from "three";
import {
  Caster,
  Merged,
  REPLACED,
  type Rigid,
  SHADOWS,
  canMerge,
  castAlone,
  isThin,
  merge,
  mergeable,
  simplify,
} from "../bike/stand-ins.ts";
import { painted } from "../ui/progress.ts";

/** Nothing has to be built for this long, ms */
const SETTLED = 250;
/** Spent at most per frame, unless a single stage takes longer, ms */
const SLICE = 4;
/** The same while nothing is drawn, ms */
const LONG_SLICE = 40;
/** Of the cells of the rough shapes, in pixels of the shadow map */
const ROUGH = 2;
/** The same at least, mm: the shadows on the floor are softer than this */
const ROUGHEST = 2;

/** Whether the camera sees the mesh, or what replaces it */
function show(mesh: THREE.Mesh, itself: boolean): void {
  if (itself) mesh.layers.enable(0);
  else mesh.layers.disable(0);
  if (itself) mesh.layers.disable(REPLACED);
  else mesh.layers.enable(REPLACED);
}

/**
 * Makes the bike lighter to draw, once it is built:
 * - the key light sees a rough shape of each part, as what is about as small as
 *   a pixel of the shadow map is not seen in the shadows;
 * - the camera sees the meshes of the same material as a single one, without
 *   the details which are too far to be seen.
 * The meshes stay as they were built, for everything else.
 */
export class Lighter {
  /** Of the cells of the rough shapes, mm: of the thin parts, and of the others */
  private readonly fine: number;
  private readonly size: number;
  private parts: readonly Rigid[] = [];
  private work: Generator<void, void> | null = null;
  private wait = 0;

  /** shadowPixel: of the shadow map, mm */
  constructor(shadowPixel: number) {
    this.fine = ROUGH * shadowPixel;
    this.size = Math.max(this.fine, ROUGHEST);
  }

  get busy(): boolean {
    return this.work !== null;
  }

  /** To call when parts were built: what did not change is kept */
  update(parts: readonly Rigid[]): void {
    this.parts = parts;
    this.wait = 0;
    this.work = this.replace();
    for (const { node, meshes } of parts) {
      const cast = node.children.some((o) => o instanceof Caster);
      const drawn = node.children.some((o) => o instanceof Merged);
      for (const mesh of meshes) {
        if (mesh.castShadow && !(cast && canMerge(mesh))) castAlone(mesh);
        // The same part may have been in another one
        if (!drawn) show(mesh, true);
      }
    }
  }

  /** To call before each image; height: of the image, pixels */
  aim(camera: THREE.PerspectiveCamera, height: number): void {
    const fov = THREE.MathUtils.degToRad(camera.fov);
    const angle = (2 * Math.tan(fov / 2)) / height;
    for (const { node } of this.parts) {
      for (const o of node.children) {
        if (o instanceof Merged) o.choose(camera.position, angle);
      }
    }
  }

  /** A little at each frame; dt: ms since the last call. True at the end */
  step(dt: number): boolean {
    if (!this.work) return false;
    this.wait += dt;
    if (this.wait > SETTLED) this.run(SLICE);
    return !this.work;
  }

  /** All at once, for a bike which is not shown yet; the page still answers */
  async finish(): Promise<void> {
    while (this.work) {
      this.run(LONG_SLICE);
      await painted();
    }
  }

  private run(duration: number): void {
    const start = performance.now();
    while (this.work && performance.now() - start < duration) {
      if (this.work.next().done) this.work = null;
    }
  }

  private *replace(): Generator<void, void> {
    for (const part of this.parts) {
      const { node, meshes } = part;
      const casting = meshes.filter(
        (mesh) => mesh.castShadow && canMerge(mesh),
      );
      if (casting.length && !node.children.some((o) => o instanceof Caster)) {
        const thin: THREE.Mesh[] = [];
        const thick: THREE.Mesh[] = [];
        for (const mesh of casting) {
          (isThin(mesh, this.size) ? thin : thick).push(mesh);
          yield;
        }
        const casters: Caster[] = [];
        for (const [list, size] of [
          [thin, this.fine],
          [thick, this.size],
        ] as const) {
          if (!list.length) continue;
          const rigid = { node, meshes: list };
          casters.push(new Caster(yield* simplify(rigid, size)));
        }
        // At once: the others are not seen by the light any more
        node.add(...casters);
        for (const mesh of casting) mesh.layers.disable(SHADOWS);
      }
      if (node.children.some((o) => o instanceof Merged)) continue;
      const groups = mergeable(part);
      const merged: Merged[] = [];
      for (const group of groups) merged.push(yield* merge(group));
      if (merged.length) node.add(...merged);
      for (const mesh of groups.flatMap((group) => group.meshes)) {
        show(mesh, false);
        // Only from the memory of the graphics card
        if (!mesh.layers.isEnabled(SHADOWS)) mesh.geometry.dispose();
      }
    }
  }
}
