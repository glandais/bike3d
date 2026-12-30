import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { v3 } from "../bike/shapes.ts";
import type { Insets } from "../ui/panel.ts";
import type { Rect } from "./frame.ts";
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
  /** Highest point of the bike */
  top: number;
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

/** The views of the whole bike suit the ones which are not higher, mm */
const USUAL_TOP = 1000;

/** A higher bike also has its saddle in the image */
export function getFraming(view: ViewName, landmarks: Landmarks): Framing {
  const framing = usualFraming(view, landmarks);
  const more = landmarks.top - USUAL_TOP;
  if (more > 0 && ["bike", "side", "front", "rear"].includes(view)) {
    framing.target.y += more / 2;
    framing.height += more;
  }
  return framing;
}

function usualFraming(view: ViewName, landmarks: Landmarks): Framing {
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

const UP = v3(0, 1, 0);

/** The camera does not go further, unless the bike would not fit, mm */
const FURTHEST = 7000;
/** What is closer is not drawn, mm; a share of the distance when it is far */
const NEAR = 10;
const NEAR_SHARE = 0.01;

/** Duration of the move between two views, in ms */
const TRANSITION = 700;

/** Orbiting camera, with named views and the tracking of a rivet */
export class BikeCamera {
  camera: THREE.PerspectiveCamera = new THREE.PerspectiveCamera(
    26,
    1,
    NEAR,
    2 * FURTHEST,
  );
  controls: OrbitControls;

  /** Current or next named view, null once the user moved the camera */
  private view: ViewName | null = "bike";
  private landmarks: Landmarks = {
    hub: v3(-400, 334),
    middle: 90,
    wheelbase: 980,
    chain: 42,
    top: USUAL_TOP,
  };
  private width: number = 1;
  private height: number = 1;
  /** Hidden by the panels */
  private insets: Insets = { left: 0, right: 0, top: 0, bottom: 0 };
  /** The image of a photo is as small as it is */
  private strict = false;
  /** The part of the page which is drawn, and its width in pixels; or all */
  private crop: { frame: Rect; pixels: number } | null = null;
  private transition: { from: Placement; to: Placement; time: number } | null =
    null;
  /** Where it went closer from, until it is moved in another way */
  private left: ViewName | null = null;
  /** Where a turn around the bike started from */
  private turned: ViewName | null = null;
  private followed: THREE.Vector3 | null = null;
  /** Since the last update; the controls also move the camera by themselves */
  private moved = false;

  constructor(canvas: HTMLCanvasElement) {
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.12;
    this.controls.zoomToCursor = true;
    this.controls.minDistance = 70;
    this.controls.maxDistance = FURTHEST;
    // Stay above the floor
    this.controls.maxPolarAngle = Math.PI / 2;
    this.controls.addEventListener("change", () => (this.moved = true));
    this.controls.addEventListener("start", () => {
      this.view = null;
      this.left = null;
      this.turned = null;
      this.transition = null;
    });
  }

  resize(width: number, height: number): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.camera.aspect = this.width / this.height;
    this.reframe();
  }

  /**
   * What the panels hide on each side; strict: even if little is left. False
   * when nothing changed.
   */
  setInsets(next: Insets, strict = false): boolean {
    const { insets } = this;
    const sides = ["left", "right", "top", "bottom"] as const;
    if (
      strict === this.strict &&
      sides.every((side) => insets[side] === next[side])
    ) {
      return false;
    }
    this.strict = strict;
    this.insets = { ...next };
    this.reframe();
    return true;
  }

  /** Draws only a part of the page, for a photo or a video; null for all */
  setCrop(frame: Rect | null, pixels = 1): void {
    this.crop = frame && { frame, pixels };
    this.reframe();
  }

  /** The insets, but for the ones which would leave too little to see */
  private get hidden(): Insets {
    const { left, right, top, bottom } = this.insets;
    const wide = this.strict || this.width - left - right > 240;
    const high = this.strict || this.height - top - bottom > 90;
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
    const drawn = this.crop?.frame ?? { left: 0, top: 0, width, height };
    this.camera.setViewOffset(
      width,
      height,
      x + drawn.left,
      y + drawn.top,
      drawn.width,
      drawn.height,
    );
    // The whole bike has to fit in a narrow image
    this.controls.maxDistance = Math.max(
      FURTHEST,
      1.2 * this.getDistance(...WHOLE),
    );
    if (!this.view) return;
    if (this.transition) this.transition.to = this.placementOf(this.view);
    else this.place(this.placementOf(this.view));
  }

  /** Follows the bike when its dimensions change */
  setLandmarks(landmarks: Landmarks): void {
    this.landmarks = landmarks;
    if (!this.view) return;
    if (this.transition) this.transition.to = this.placementOf(this.view);
    else if (!this.followed) this.place(this.placementOf(this.view));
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
    this.left = null;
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

  restore(shared: SharedView, animated = false): void {
    this.followed = null;
    if (typeof shared === "string") {
      this.setView(shared, animated);
      return;
    }
    const { yaw, pitch, zoom, target } = shared;
    this.view = null;
    this.left = null;
    const to = {
      target:
        typeof target === "string"
          ? getFraming(target, this.landmarks).target
          : v3(...target),
      yaw: THREE.MathUtils.degToRad(yaw),
      pitch: THREE.MathUtils.degToRad(pitch),
      distance: this.getDistance(...WHOLE) / 2 ** zoom,
    };
    if (animated && !reducedMotion.matches) {
      this.moveTo(to);
      return;
    }
    this.transition = null;
    this.place(to);
  }

  /** Goes closer to a part, from a named view or from another part */
  approach(shared: SharedView): void {
    const from = this.left ?? this.view;
    if (!from || this.followed) return;
    this.restore(shared, true);
    this.left = from;
  }

  /** Goes back to the view which approach left, unless it was moved since */
  retreat(): void {
    if (this.left) this.setView(this.left, true);
  }

  /** Whether it goes to a view */
  get travelling(): boolean {
    return this.transition !== null;
  }

  /** To call before the first orbit: the view is the one of the start */
  startTurn(): void {
    this.turned = this.view;
    this.view = null;
    this.left = null;
  }

  /** Goes back to the view of the start, unless another one was chosen */
  endTurn(): void {
    if (this.turned && !this.view) this.setView(this.turned, true);
    this.turned = null;
  }

  /** Turns around the target, angle in radians */
  orbit(angle: number): void {
    const { position } = this.camera;
    const { target } = this.controls;
    position.sub(target).applyAxisAngle(UP, angle).add(target);
  }

  /** Turns around another point, seen from the same direction */
  setTarget(target: THREE.Vector3): void {
    this.view = null;
    this.left = null;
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
    const { camera, height, crop } = this;
    const position = camera.position.clone();
    const view = { ...camera.view! };
    const [right, up, back] = [v3(), v3(), v3()];
    camera.matrixWorld.extractBasis(right, up, back);
    const depth = Math.max(position.clone().sub(focus).dot(back), camera.near);
    const [x, y] = lens.map((v) => v * APERTURE);
    camera.position.addScaledVector(right, x).addScaledVector(up, y);
    // Pixels for each mm, at the focus
    const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const scale = height / 2 / tan / depth;
    // The image may have more pixels than the page
    const dot = crop
      ? crop.frame.width / crop.pixels
      : 1 / Math.min(window.devicePixelRatio, 2);
    const shift = (dx: number, dy: number) =>
      camera.setViewOffset(
        view.fullWidth,
        view.fullHeight,
        view.offsetX + dx,
        view.offsetY + dy,
        view.width,
        view.height,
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

  /** From far away, the depths would not be precise enough for the decals */
  private fitDepth(): void {
    const { camera } = this;
    const distance = camera.position.distanceTo(this.controls.target);
    const near = distance > FURTHEST ? NEAR_SHARE * distance : NEAR;
    const far = Math.max(2 * FURTHEST, distance + FURTHEST);
    if (near === camera.near && far === camera.far) return;
    Object.assign(camera, { near, far });
    camera.updateProjectionMatrix();
  }

  private place({ target, yaw, pitch, distance }: Placement): void {
    this.controls.target.copy(target);
    this.camera.position
      .setFromSphericalCoords(distance, Math.PI / 2 - pitch, yaw)
      .add(target);
    this.controls.update();
    // Nothing updates the camera during a photo
    this.fitDepth();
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
    this.fitDepth();
    if (rivet) this.camera.rotateZ(linkAngle);
    const { moved } = this;
    this.moved = false;
    return moved;
  }
}
