import {
  type Bike,
  type BikeSpec,
  type Part,
  type PartName,
  skinRequest,
} from "../bike/bike.ts";
import { preparedSkins } from "../bike/road/prepare.ts";
import { SkinMaker } from "../bike/road/skin-maker.ts";
import { type SkinRequest, type Skins, sameSkins } from "../bike/skins.ts";
import { t } from "../i18n/i18n.ts";
import { type Progress, type Task, painted } from "../ui/progress.ts";

/** Usual time to compute each part, ms; only for the progress bar */
const DURATIONS: Record<PartName, number> = {
  frame: 500,
  seatpost: 180,
  rearPads: 15,
  rearAxle: 10,
  cockpit: 450,
  cables: 60,
  saddle: 20,
  frontWheel: 250,
  rearWheel: 40,
  crankset: 150,
  sprocket: 25,
  pedals: 20,
  rearDerailleur: 900,
  frontDerailleur: 250,
};
/** Of the surfaces of a frame, in the worker, then of the first image */
const SURFACES = 1300;
const SHADERS = 300;
/** What takes less time is not announced, ms */
const SHORT = 30;
/** What takes less time follows a slider while it moves, ms */
const LIGHT = 200;
/** The rest waits until nothing has changed for this long, ms */
const SETTLE = 150;

/** Another bike and not another size of it: it cannot move like the old one */
const isOther = (a: BikeSpec, b: BikeSpec | null): boolean =>
  a.style !== b?.style ||
  a.model !== b.model ||
  (a.style === "road" && JSON.stringify(a.parts) !== JSON.stringify(b.parts));

/** What has to be built: the paint alone changes nothing there */
const shapeOf = (spec: BikeSpec): string =>
  JSON.stringify({ ...spec, paint: "" });

const usualTime = (parts: Part[]): number =>
  parts.reduce((sum, { name }) => sum + DURATIONS[name], 0);

/**
 * Builds the wanted bike part after part, so that the page still answers and
 * tells what it computes. Until the end, the previous bike is shown. A long
 * work starts once the sliders rest, and stops when it is out of date.
 */
export class Assembly {
  private readonly bike: Bike;
  private readonly progress: Progress | undefined;
  private readonly show: (spec: BikeSpec, other: boolean) => Promise<void>;
  private readonly skinMaker = new SkinMaker();
  private skins: {
    job: SkinRequest;
    done: Promise<Skins | undefined>;
  } | null = null;
  /** The sliders are faster than the page: only the newest bike waits */
  private wanted: BikeSpec | null = null;
  private shape = "";
  /** When the shape of the wanted bike changed, ms */
  private changed = -Infinity;
  /** Ends the wait for surfaces which are out of date */
  private interrupt: () => void = () => {};
  private running = false;

  constructor(
    bike: Bike,
    show: (spec: BikeSpec, other: boolean) => Promise<void>,
    progress?: Progress,
  ) {
    this.bike = bike;
    this.show = show;
    this.progress = progress;
  }

  get busy(): boolean {
    return this.running;
  }

  /** The bike which is shown is not the one which is ridden */
  get replacing(): boolean {
    return this.wanted !== null && isOther(this.wanted, this.bike.shown);
  }

  request(spec: BikeSpec): void {
    const shape = shapeOf(spec);
    this.wanted = spec;
    if (shape !== this.shape) {
      this.shape = shape;
      this.changed = performance.now();
      this.interrupt();
    }
    if (!this.running) void this.run();
  }

  private get title(): string {
    if (!this.bike.shown) return t.progress.firstBike;
    return this.replacing ? t.progress.bike : t.progress.size;
  }

  private async run(): Promise<void> {
    this.running = true;
    let task: Task | undefined;
    let title = "";
    const end = () => {
      task?.end();
      task = undefined;
    };
    const start = () => {
      // Another bike may be wanted instead of another size
      if (title !== this.title) end();
      title = this.title;
      return (task ??= this.progress?.start(title));
    };
    while (this.wanted) {
      const spec = this.wanted;
      try {
        if (!(await this.assemble(spec, start))) continue;
      } catch (error) {
        // The next change tries again
        console.error(error);
      }
      if (this.wanted === spec) this.wanted = null;
      end();
    }
    this.running = false;
  }

  /** Once nothing has changed for a while */
  private async settled(): Promise<void> {
    for (;;) {
      const left = this.changed + SETTLE - performance.now();
      if (left <= 0) return;
      await new Promise((resolve) => setTimeout(resolve, left));
    }
  }

  /** False when another bike was asked for before the end */
  private async assemble(
    wanted: BikeSpec,
    start: () => Task | undefined,
  ): Promise<boolean> {
    const spec = { ...wanted };
    const { shape } = this;
    const other = isOther(spec, this.bike.shown);
    const missing = this.bike.parts(spec).filter((part) => part.missing());
    const light = usualTime(missing) < LIGHT;
    // The first bike does not wait
    if (!light && this.bike.shown) {
      await this.settled();
      if (this.shape !== shape) return false;
    }
    // The other parts are built while the worker computes its surfaces
    const isFrame = (part: Part) => part.name === "frame";
    const frame = missing.find(isFrame);
    const parts = missing.filter((part) => !isFrame(part));
    const job = frame ? skinRequest(spec) : null;
    const skins = job && !preparedSkins(job) ? this.skinsOf(job) : null;

    // The worker started with the first part
    const waiting = skins ? Math.max(SURFACES - usualTime(parts), SHORT) : 0;
    const total = usualTime(missing) + waiting + (other ? SHADERS : 0);
    let done = 0;
    const announce = async (label: string, duration: number) => {
      done += duration;
      if (duration < SHORT) return;
      start()?.step(label, done / total, duration);
      await painted();
    };
    // A light work goes to its end, or nothing would follow a moving slider
    const dropped = () =>
      this.shape !== shape && (!light || isOther(this.wanted!, wanted));

    for (const { name, prepare } of parts) {
      await announce(t.progress.parts[name], DURATIONS[name]);
      if (dropped()) return false;
      prepare();
    }
    if (skins) {
      await announce(t.progress.surfaces, waiting);
      const interrupted = new Promise<undefined>((resolve) => {
        this.interrupt = () => resolve(undefined);
      });
      // It may have changed while the card was drawn
      if (dropped()) return false;
      spec.skins = await Promise.race([skins, interrupted]);
      if (dropped()) return false;
    }
    if (frame) {
      await announce(t.progress.parts.frame, DURATIONS.frame);
      if (dropped()) return false;
      frame.prepare();
    }
    if (other) await announce(t.progress.shaders, SHADERS);
    if (dropped()) return false;
    await this.show(spec, other);
    return true;
  }

  /** Not asked again when only the paint or another part changed meanwhile */
  private skinsOf(job: SkinRequest): Promise<Skins | undefined> {
    if (!this.skins || !sameSkins(this.skins.job, job)) {
      this.skins = { job, done: this.skinMaker.make(job) };
    }
    return this.skins.done;
  }
}
