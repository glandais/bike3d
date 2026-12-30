import * as THREE from "three";
import {
  Bike,
  type BikeSpec,
  type Derailleurs,
  type Display,
} from "../bike/bike.ts";
import type { Posture } from "../bike/rider/rider.ts";
import { v3 } from "../bike/shapes.ts";
import type { Solid } from "../cad/outlines.ts";
import { TRACK_CHAIN_LINE } from "../sim/chain.ts";
import type { DrivetrainPose } from "../sim/pose.ts";
import type { RideValues } from "../sim/road/ride.ts";
import type { Insets } from "../ui/panel.ts";
import { type Progress, painted } from "../ui/progress.ts";
import { Assembly } from "./assembly.ts";
import { BikeCamera, type SharedView, type ViewName } from "./camera.ts";
import { PHONE } from "./device.ts";
import { Exposure } from "./exposure.ts";
import { startFilm } from "./film.ts";
import type { Rect, Size } from "./frame.ts";
import { Occlusion } from "./occlusion.ts";
import { Lighter } from "./lighter.ts";
import { Resolution } from "./resolution.ts";
import { Studio } from "./studio.ts";

/** How far from a thin part a double click still catches it, pixels */
const NEAR = 5;

/** Nothing has to move for this long before a long exposure, ms */
const STILL = 200;

/** Draws the bike in the studio, in mm */
export class Viewer {
  private readonly container: HTMLElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly studio: Studio;
  private readonly camera: BikeCamera;
  private readonly bike = new Bike();
  private readonly exposure: Exposure;
  private readonly occlusion: Occlusion;
  private readonly lighter: Lighter;
  private readonly resolution = new Resolution(PHONE ? 1 : 0);
  private images = 0;
  /** The previous image was also drawn */
  private drawing = false;
  /** Parts were built since their shade was asked for */
  private built = false;
  /** Since something moved, ms */
  private still = 0;
  private focus = v3();
  /** In the last image, which was blurred */
  private moving = false;
  private dirty = true;
  /** The part of the page which a photo or a video shows */
  private frame: Rect | null = null;
  /** Of the photo or of the video which is made: the canvas only draws it */
  private shot: Size | null = null;
  /** A photo is made of what was shown: nothing moves */
  private held = false;
  /** A whole turn around the bike, ms */
  private turn: { duration: number; time: number; end: () => void } | null =
    null;
  private readonly assembly: Assembly;
  /** The new bike is not ready to be drawn */
  private compiling = false;
  /** Of a link: it depends on the bike, so it waits for it */
  private pendingView: SharedView | null = null;
  drawDuration = 0;
  /** Called when a double click on the bike moves the target of the camera */
  onTarget: () => void = () => {};

  constructor(container: HTMLElement, progress?: Progress) {
    this.container = container;
    this.assembly = new Assembly(
      this.bike,
      (spec, other) => this.show(spec, other),
      progress,
    );
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    container.append(this.renderer.domElement);
    this.exposure = new Exposure(this.renderer);
    this.occlusion = new Occlusion(this.renderer, PHONE ? 8e5 : 2.5e6);
    this.studio = new Studio(this.scene, this.renderer);
    this.lighter = new Lighter(this.studio.shadowPixel);
    this.camera = new BikeCamera(this.renderer.domElement);
    this.scene.add(this.bike);
    this.renderer.domElement.addEventListener("dblclick", (e) =>
      this.target(e),
    );
    // A phone may take the graphics card back for a while
    this.renderer.domElement.addEventListener("webglcontextrestored", () => {
      this.studio.reflect(this.renderer);
      this.exposure.restart();
      this.invalidate();
    });
    new ResizeObserver(() => this.resize()).observe(container);
    this.resize();
  }

  private resize(): void {
    const { clientWidth, clientHeight } = this.container;
    if (!this.shot) {
      this.setScale(this.resolution.level.scale);
      this.renderer.setSize(clientWidth, clientHeight);
    }
    this.camera.resize(clientWidth, clientHeight);
    this.reframe();
  }

  /** A photo starts again: it would show the bike at both places */
  private reframe(): void {
    if (this.held) this.exposure.restart();
    this.invalidate();
  }

  /** What a photo or a video would show; null when none can be made */
  setFrame(frame: Rect | null): void {
    this.frame = frame;
    if (this.shot) this.placeShot();
  }

  /** The canvas is only as large as the frame, with the pixels of the file */
  private startShot(size: Size): void {
    if (!this.frame) throw new Error("No frame");
    this.shot = size;
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(size.width, size.height, false);
    this.placeShot();
    const { drawingBufferWidth, drawingBufferHeight } =
      this.renderer.getContext();
    if (
      drawingBufferWidth !== size.width ||
      drawingBufferHeight !== size.height
    ) {
      throw new Error("Image too large for this device");
    }
  }

  private placeShot(): void {
    const { frame, shot } = this;
    if (!frame || !shot) return;
    const { style } = this.renderer.domElement;
    style.position = "absolute";
    for (const key of ["left", "top", "width", "height"] as const) {
      style[key] = `${frame[key]}px`;
    }
    this.camera.setCrop(frame, shot.width);
    this.reframe();
  }

  private endShot(): void {
    this.shot = null;
    const { style } = this.renderer.domElement;
    style.position = style.left = style.top = "";
    this.camera.setCrop(null);
    this.resize();
  }

  /** Once nothing is built or computed, and the camera is where it goes */
  private async settled(): Promise<void> {
    await this.ready();
    while (
      this.dirty ||
      this.assembly.busy ||
      this.occlusion.busy ||
      this.lighter.busy ||
      this.camera.travelling
    ) {
      await new Promise(requestAnimationFrame);
    }
  }

  /** A long exposure of what the frame shows; onStep: share which is done */
  async photo(
    size: Size,
    following: boolean,
    onStep: (share: number) => void,
  ): Promise<Blob> {
    await this.settled();
    const { controls } = this.camera;
    this.held = true;
    controls.enabled = false;
    try {
      this.startShot(size);
      this.exposure.restart();
      this.expose(following);
      while (!this.exposure.done) {
        onStep(this.exposure.share);
        await new Promise(requestAnimationFrame);
        this.expose(following);
      }
      // At once: the canvas does not keep its image
      const { domElement } = this.renderer;
      return await new Promise<Blob>((resolve, reject) =>
        domElement.toBlob(
          (blob) => (blob ? resolve(blob) : reject(new Error("No image"))),
          "image/png",
        ),
      );
    } finally {
      this.held = false;
      controls.enabled = true;
      this.exposure.restart();
      this.endShot();
    }
  }

  /**
   * Films what the frame shows until it is stopped, or for a whole turn around
   * the bike; turn: its duration, ms. Null when it was stopped before it began.
   */
  async film(
    size: Size,
    turn: number | null,
    stop: AbortSignal,
    onStart: () => void,
  ): Promise<Blob | null> {
    await this.settled();
    if (stop.aborted) return null;
    try {
      this.startShot(size);
      // The film starts with a whole image
      await this.ready();
      const film = startFilm(this.renderer.domElement, size);
      onStart();
      const ended = new Promise<void>((resolve) => {
        if (stop.aborted) resolve();
        stop.addEventListener("abort", () => resolve(), { once: true });
        if (turn === null) return;
        this.camera.startTurn();
        this.turn = { duration: turn, time: 0, end: resolve };
      });
      await Promise.race([ended, film.done]);
      this.turn = null;
      await painted();
      film.stop();
      return await film.done;
    } finally {
      this.turn = null;
      this.endShot();
      this.camera.endTurn();
    }
  }

  /** scale: part of the pixels of the screen; false when nothing changed */
  private setScale(scale: number): boolean {
    // Those of a photo or of a video are chosen
    if (this.shot) return false;
    const ratio = scale * Math.min(window.devicePixelRatio, 2);
    if (ratio === this.renderer.getPixelRatio()) return false;
    this.renderer.setPixelRatio(ratio);
    return true;
  }

  /** The camera turns around the point of the bike, which is not followed */
  private target({ offsetX, offsetY }: MouseEvent): void {
    const { clientWidth, clientHeight } = this.renderer.domElement;
    const pick = (dx: number, dy: number) =>
      this.bike.pick(
        new THREE.Vector2(
          (2 * (offsetX + dx)) / clientWidth - 1,
          1 - (2 * (offsetY + dy)) / clientHeight,
        ),
        this.camera.camera,
      );
    let point = pick(0, 0);
    // Spokes, cables and the chain are thin
    for (let i = 0; i < 8 && !point; i++) {
      const a = (i * Math.PI) / 4;
      point = pick(NEAR * Math.cos(a), NEAR * Math.sin(a));
    }
    if (!point) return;
    this.camera.setTarget(point);
    this.onTarget();
  }

  /** The bike is shown once its parts are built */
  update(spec: BikeSpec): void {
    this.assembly.request(spec);
  }

  private async show(spec: BikeSpec, other: boolean): Promise<void> {
    // Or the photo would show both bikes
    while (this.held) await new Promise(requestAnimationFrame);
    this.build(spec);
    this.invalidate();
    if (!other) return;
    // The browser does it beside the page when it can
    this.compiling = true;
    try {
      await this.lighter.finish();
      await this.renderer.compileAsync(this.scene, this.camera.camera);
    } finally {
      this.compiling = false;
    }
    // The first image also takes time
    this.invalidate();
    await painted();
  }

  /** On the GPS computer of the road bike */
  showRide(values: RideValues): void {
    if (this.bike.gps.show(values)) this.invalidate();
  }

  /** Angles of the rider who is shown */
  get posture(): Posture | null {
    return this.bike.posture;
  }

  get view(): SharedView {
    return this.pendingView ?? this.camera.shared;
  }

  /** To call after the update with the bike which is seen */
  restoreView(view: SharedView): void {
    this.pendingView = view;
  }

  setView(view: ViewName): void {
    this.pendingView = null;
    this.camera.setView(view, true);
  }

  /** Goes closer to a part; null: back where it was */
  lookAt(view: SharedView | null): void {
    if (this.pendingView) return;
    if (view) this.camera.approach(view);
    else this.camera.retreat();
  }

  /** The view which is shown, null when the user moved the camera */
  get named(): ViewName | null {
    const { pendingView } = this;
    if (!pendingView) return this.camera.named;
    return typeof pendingView === "string" ? pendingView : null;
  }

  /** What the panels hide on each side */
  setInsets(insets: Insets, strict = false): void {
    if (this.camera.setInsets(insets, strict)) this.reframe();
  }

  /** Asks for a new image, needed when nothing moves */
  invalidate(): void {
    this.dirty = true;
  }

  /** The parts which are shown, for a drawing, once they are up to date */
  async solids(): Promise<Solid[]> {
    await this.ready();
    return this.bike.solids();
  }

  /** A copy of what is shown, for a glTF file, once it is up to date */
  async model(name: () => string): Promise<THREE.Group> {
    await this.ready();
    return this.bike.model(name());
  }

  /** Once the bike which was asked for is shown */
  async ready(): Promise<void> {
    while (this.dirty || this.assembly.busy) {
      await new Promise(requestAnimationFrame);
    }
  }

  private build(spec: BikeSpec): void {
    const { geometry: g, params, style, parts } = spec;
    const cogs = parts.cassette;
    // Before its parts are freed
    this.occlusion.cancel();
    this.bike.update(spec);
    this.lighter.update(this.bike.rigid());
    this.built = true;
    const box = this.bike.box();
    this.camera.setLandmarks({
      hub: v3(-g.bb.x, g.wheelRadius),
      middle: g.wheelbase / 2 - g.bb.x,
      wheelbase: g.wheelbase,
      chain: style === "track" ? TRACK_CHAIN_LINE : cogs[cogs.length >> 1].z,
      top: box.max.y,
    });
    this.studio.stand(
      {
        rear: -g.bb.x,
        front: g.wheelbase - g.bb.x,
        wheelRadius: g.wheelRadius,
        tireWidth: params.tireWidth,
      },
      box,
    );
    if (this.pendingView) this.camera.restore(this.pendingView);
    this.pendingView = null;
  }

  /** dt: ms since the last call; following: the camera tracks the first pin */
  render(
    dt: number,
    pose: DrivetrainPose,
    derailleurs: Derailleurs,
    display: Display,
    { moving, following }: { moving: boolean; following: boolean },
  ): void {
    if (this.held) return;
    const start = performance.now();
    // The previous bike does not move in the drivetrain of the next one
    const still = this.assembly.replacing;
    this.container.classList.toggle("replacing", still);
    if (!this.bike.shown || this.compiling || (still && following)) return;

    let followed: THREE.Vector3 | null = null;
    let linkAngle = 0;
    if (following && pose.pins.length >= 6) {
      const pin = v3().fromArray(pose.pins);
      const next = v3().fromArray(pose.pins, 3);
      linkAngle = Math.atan2(next.y - pin.y, next.x - pin.x) + Math.PI;
      followed = pin.add(this.bike.position);
    }
    if (this.lighter.step(dt)) this.dirty = true;
    if (this.occlusion.step(dt)) this.dirty = true;
    // A film needs all its images, even when they are the same
    if (this.shot) this.dirty = true;
    this.advanceTurn(dt);
    const viewMoved = this.camera.update(dt, followed, linkAngle);
    // The wheels are sharp again once they stop
    if (this.moving && !moving) this.dirty = true;
    this.moving = moving;
    if ((still || !moving) && !viewMoved && !this.dirty) {
      this.drawing = false;
      // The long exposure waits for the shade between the parts
      if (!this.occlusion.busy && !this.lighter.busy) this.still += dt;
      // The next bike needs the processor
      if (this.still > STILL && !still && !this.exposure.done) {
        // There is time for all the pixels
        if (this.setScale(1)) this.draw();
        else this.expose(following);
      }
      return;
    }
    // These other works also take time
    if (
      this.occlusion.busy ||
      this.lighter.busy ||
      this.shot ||
      !this.drawing
    ) {
      this.resolution.pause();
    } else this.resolution.add(dt);
    this.drawing = true;
    this.setScale(this.resolution.level.scale);
    this.still = 0;
    this.dirty = false;
    this.studio.showWheels(display.wheels);
    if (!still) {
      this.studio.roll(this.bike.move(pose, derailleurs, display, moving));
    }
    const { shadows, details } = this.resolution.level;
    // One image late, a shadow is still where it should be for the eye
    this.studio.castShadows(!moving || ++this.images % shadows === 0);
    this.draw(details);
    this.studio.castShadows(true);
    this.exposure.restart();
    this.container.classList.add("ready");
    // Once the parts are where they belong
    if (this.built && !this.lighter.busy) {
      this.occlusion.update(this.bike.shaded());
      this.built = false;
    }
    this.drawDuration = performance.now() - start;
  }

  private advanceTurn(dt: number): void {
    const { turn } = this;
    if (!turn || turn.time >= turn.duration) return;
    const step = Math.min(dt, turn.duration - turn.time);
    turn.time += step;
    this.camera.orbit((2 * Math.PI * step) / turn.duration);
    if (turn.time >= turn.duration) turn.end();
  }

  /** details: size of the ones which are left out, pixels */
  private draw(details = 1): void {
    const { camera } = this.camera;
    const { fullHeight, height } = camera.view!;
    // Of the whole page, if it had the pixels of the photo
    const pixels = (this.renderer.domElement.height * fullHeight) / height;
    this.lighter.aim(camera, pixels / details);
    this.renderer.render(this.scene, camera);
  }

  /** Adds an image to the long exposure */
  private expose(following: boolean): void {
    this.exposure.step((sample) => {
      this.studio.light(sample);
      if (sample) this.camera.through(sample, this.focus, () => this.draw());
      else {
        this.focus = this.findFocus(following);
        this.draw();
      }
    });
    // For the next plain image
    this.studio.light(null);
  }

  /** What is in the middle of the image, unless the view is about a part */
  private findFocus(following: boolean): THREE.Vector3 {
    const { camera, controls, named } = this.camera;
    const target = controls.target.clone();
    if (named || following) return target;
    const { x, y } = target.clone().project(camera);
    return this.bike.pick(new THREE.Vector2(x, y), camera) ?? target;
  }
}
