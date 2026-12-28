import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { v3 } from "../bike/shapes.ts";
import type { Insets } from "../ui/panel.ts";
import type { Sample } from "./samples.ts";

export type ViewName =
  | "bike"
  | "side"
  | "front"
  | "rear"
  | "drivetrain"
  | "sprocket"
  | "derailleur";

/** A camera moved by the user */
export interface FreeView {
  /** Horizontal angle, in degrees: 0 is facing the drive side */
  yaw: number;
  pitch: number;
  /**
   * How many times closer than the whole bike, as a power of 2: it does not
   * depend on the size of the screen
   */
  zoom: number;
  /** The one of a view, or a point of the scene, mm */
  target: ViewName | [x: number, y: number, z: number];
}

export type SharedView = ViewName | FreeView;

/** What the views are centred on, in the axes of the scene */
export interface Landmarks {
  /** Of the rear wheel */
  hub: THREE.Vector3;
  /** Middle of the wheelbase */
  middle: number;
  wheelbase: number;
  /** Lateral position of the chain at the rear */
  chain: number;
}

interface Framing {
  target: THREE.Vector3;
  /** Horizontal angle, 0 is facing the drive side */
  yaw: number;
  pitch: number;
  width: number;
  height: number;
}

interface Placement {
  target: THREE.Vector3;
  yaw: number;
  pitch: number;
  distance: number;
}

function getFraming(view: ViewName, landmarks: Landmarks): Framing {
  const { hub, middle, wheelbase, chain } = landmarks;
  switch (view) {
    case "side":
      return {
        target: v3(middle, 490),
        yaw: 0,
        pitch: 0.02,
        width: wheelbase + 800,
        height: 1080,
      };
    case "drivetrain":
      return {
        target: v3(hub.x / 2 + 15, hub.y - 32, chain),
        yaw: 0.32,
        pitch: 0.12,
        width: 640,
        height: 330,
      };
    case "sprocket":
      return {
        target: hub.clone().setZ(chain),
        yaw: 0.6,
        pitch: 0.2,
        width: 210,
        height: 150,
      };
    case "derailleur":
      return {
        target: v3(hub.x + 20, hub.y - 62, chain),
        yaw: -1.12,
        pitch: 0.03,
        width: 380,
        height: 330,
      };
    case "rear":
      return {
        target: v3(middle - 80, 470),
        yaw: -0.95,
        pitch: 0.16,
        width: 1600,
        height: 1330,
      };
    case "front":
      return {
        target: v3(middle, 500),
        yaw: 1.35,
        pitch: 0.1,
        width: 900,
        height: 1480,
      };
    case "bike":
      return {
        target: v3(middle, 480),
        yaw: 0.5,
        pitch: 0.13,
        width: wheelbase + 900,
        height: 1180,
      };
  }
}

const VIEWS: ViewName[] = [
  "bike",
  "side",
  "front",
  "rear",
  "drivetrain",
  "sprocket",
  "derailleur",
];

/** Width and height which are seen with a zoom of 0, mm */
const WHOLE = [1880, 1180] as const;

const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

/** Radius of the hole of the lens, mm: small, for most of the bike to stay sharp */
const APERTURE = 3;

/** Duration of the move between two views, in ms */
const TRANSITION = 700;

/** Orbiting camera, with named views and the tracking of a rivet */
export class BikeCamera {
  camera: THREE.PerspectiveCamera = new THREE.PerspectiveCamera(
    26,
    1,
    10,
    14000,
  );
  controls: OrbitControls;

  /** Current or next named view, null once the user moved the camera */
  private view: ViewName | null = "bike";
  private landmarks: Landmarks = {
    hub: v3(-400, 334),
    middle: 90,
    wheelbase: 980,
    chain: 42,
  };
  private width: number = 1;
  private height: number = 1;
  /** Hidden by the panels */
  private insets: Insets = { left: 0, right: 0, top: 0, bottom: 0 };
  private transition: { from: Placement; to: Placement; time: number } | null =
    null;
  private followed: THREE.Vector3 | null = null;
  /** Since the last update; the controls also move the camera by themselves */
  private moved = false;

  constructor(canvas: HTMLCanvasElement) {
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.12;
    this.controls.zoomToCursor = true;
    this.controls.minDistance = 70;
    this.controls.maxDistance = 7000;
    // Stay above the floor
    this.controls.maxPolarAngle = Math.PI / 2;
    this.controls.addEventListener("change", () => (this.moved = true));
    this.controls.addEventListener("start", () => {
      this.view = null;
      this.transition = null;
    });
  }

  resize(width: number, height: number): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.camera.aspect = this.width / this.height;
    this.reframe();
  }

  /** What the panels hide on each side; false when nothing changed */
  setInsets(next: Insets): boolean {
    const { insets } = this;
    const sides = ["left", "right", "top", "bottom"] as const;
    if (sides.every((side) => insets[side] === next[side])) return false;
    this.insets = { ...next };
    this.reframe();
    return true;
  }

  /** The insets, but for the ones which would leave too little to see */
  private get hidden(): Insets {
    const { left, right, top, bottom } = this.insets;
    const wide = this.width - left - right > 240;
    const high = this.height - top - bottom > 120;
    return {
      left: wide ? left : 0,
      right: wide ? right : 0,
      top: high ? top : 0,
      bottom: high ? bottom : 0,
    };
  }

  private reframe(): void {
    const { width, height } = this;
    const { left, right, top, bottom } = this.hidden;
    const x = (right - left) / 2;
    const y = (bottom - top) / 2;
    this.camera.setViewOffset(width, height, x, y, width, height);
    if (!this.view) return;
    if (this.transition) this.transition.to = this.placementOf(this.view);
    else this.setView(this.view, false);
  }

  /** Follows the bike when its dimensions change */
  setLandmarks(landmarks: Landmarks): void {
    this.landmarks = landmarks;
    if (!this.view) return;
    if (this.transition) this.transition.to = this.placementOf(this.view);
    else if (!this.followed) this.setView(this.view, false);
  }

  private placementOf(view: ViewName): Placement {
    const { target, yaw, pitch, width, height } = getFraming(
      view,
      this.landmarks,
    );
    return { target, yaw, pitch, distance: this.getDistance(width, height) };
  }

  /** The view which is shown, null when the user moved the camera */
  get named(): ViewName | null {
    return this.view;
  }

  setView(view: ViewName, animated: boolean): void {
    this.view = view;
    const to = this.placementOf(view);
    if (animated && !reducedMotion.matches) this.moveTo(to);
    else {
      this.transition = null;
      this.place(to);
    }
  }

  /** What restore needs to show the same thing, maybe on another screen */
  get shared(): SharedView {
    if (this.view) return this.view;
    if (this.followed) return "bike";
    const { target, yaw, pitch, distance } =
      this.transition?.to ?? this.placement(0);
    const named = VIEWS.find(
      (view) =>
        getFraming(view, this.landmarks).target.distanceTo(target) < 0.5,
    );
    return {
      yaw: THREE.MathUtils.radToDeg(yaw),
      pitch: THREE.MathUtils.radToDeg(pitch),
      zoom: Math.log2(this.getDistance(...WHOLE) / distance),
      target: named ?? target.toArray(),
    };
  }

  restore(shared: SharedView): void {
    this.followed = null;
    if (typeof shared === "string") {
      this.setView(shared, false);
      return;
    }
    const { yaw, pitch, zoom, target } = shared;
    this.view = null;
    this.transition = null;
    this.place({
      target:
        typeof target === "string"
          ? getFraming(target, this.landmarks).target
          : v3(...target),
      yaw: THREE.MathUtils.degToRad(yaw),
      pitch: THREE.MathUtils.degToRad(pitch),
      distance: this.getDistance(...WHOLE) / 2 ** zoom,
    });
  }

  /** Turns around another point, seen from the same direction */
  setTarget(target: THREE.Vector3): void {
    this.view = null;
    this.moveTo({ ...this.placement(0), target });
  }

  /**
   * Draws from another point of the lens: what is as far as the focus does not
   * move in the image.
   */
  through(
    { lens, pixel }: Sample,
    focus: THREE.Vector3,
    draw: () => void,
  ): void {
    const { camera, width, height } = this;
    const position = camera.position.clone();
    const { offsetX, offsetY } = camera.view!;
    const [right, up, back] = [v3(), v3(), v3()];
    camera.matrixWorld.extractBasis(right, up, back);
    const depth = Math.max(position.clone().sub(focus).dot(back), camera.near);
    const [x, y] = lens.map((v) => v * APERTURE);
    camera.position.addScaledVector(right, x).addScaledVector(up, y);
    // Pixels for each mm, at the focus
    const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const scale = height / 2 / tan / depth;
    // The image may have more pixels than the page
    const dot = 1 / Math.min(window.devicePixelRatio, 2);
    const shift = (dx: number, dy: number) =>
      camera.setViewOffset(
        width,
        height,
        offsetX + dx,
        offsetY + dy,
        width,
        height,
      );
    shift(pixel[0] * dot - x * scale, pixel[1] * dot + y * scale);
    draw();
    camera.position.copy(position);
    shift(0, 0);
    camera.updateMatrixWorld();
  }

  private moveTo(to: Placement): void {
    this.transition = { from: this.placement(to.yaw), to, time: 0 };
  }

  /** The current one; its yaw is the closest to the given one */
  private placement(yaw: number): Placement {
    const offset = this.camera.position.clone().sub(this.controls.target);
    const distance = offset.length();
    const turn = Math.atan2(offset.x, offset.z) - yaw;
    return {
      target: this.controls.target.clone(),
      // Shortest way around
      yaw: yaw + Math.atan2(Math.sin(turn), Math.cos(turn)),
      pitch: Math.asin(THREE.MathUtils.clamp(offset.y / distance, -1, 1)),
      distance,
    };
  }

  private getDistance(width: number, height: number): number {
    const tan = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const { left, right, top, bottom } = this.hidden;
    // Size of a pixel, mm
    const scale = Math.max(
      height / (this.height - top - bottom),
      width / (this.width - left - right),
    );
    return (scale * this.height) / 2 / tan;
  }

  private place({ target, yaw, pitch, distance }: Placement): void {
    this.controls.target.copy(target);
    this.camera.position
      .setFromSphericalCoords(distance, Math.PI / 2 - pitch, yaw)
      .add(target);
    this.controls.update();
  }

  /** Keeps a rivet in the middle */
  private follow(rivet: THREE.Vector3): void {
    if (this.followed) {
      const move = rivet.clone().sub(this.followed);
      this.controls.target.add(move);
      this.camera.position.add(move);
      this.followed.copy(rivet);
    } else {
      this.view = null;
      this.transition = null;
      this.followed = rivet.clone();
      const distance = this.getDistance(190, 130);
      this.place({ target: rivet, yaw: 0.25, pitch: 0.15, distance });
    }
  }

  /**
   * Moves the camera, dt in ms. When a rivet is followed, its link is kept
   * horizontal. Returns true when the camera moved.
   */
  update(dt: number, rivet: THREE.Vector3 | null, linkAngle: number): boolean {
    if (rivet) {
      this.follow(rivet);
    } else if (this.followed) {
      this.followed = null;
      // A view or a point may have been chosen to stop following the rivet
      if (!this.view && !this.transition) this.setView("bike", true);
    }
    if (this.transition) {
      const { from, to } = this.transition;
      this.transition.time += dt;
      const time = this.transition.time / TRANSITION;
      const k = THREE.MathUtils.smootherstep(time, 0, 1);
      this.place({
        target: from.target.clone().lerp(to.target, k),
        yaw: THREE.MathUtils.lerp(from.yaw, to.yaw, k),
        pitch: THREE.MathUtils.lerp(from.pitch, to.pitch, k),
        distance: from.distance * (to.distance / from.distance) ** k,
      });
      if (k >= 1) this.transition = null;
    }
    this.controls.update();
    if (rivet) this.camera.rotateZ(linkAngle);
    const { moved } = this;
    this.moved = false;
    return moved;
  }
}
