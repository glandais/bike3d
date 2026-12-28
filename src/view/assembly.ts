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

/** Another bike and not another size of it: it cannot move like the old one */
const isOther = (a: BikeSpec, b: BikeSpec | null): boolean =>
  a.style !== b?.style ||
  a.model !== b.model ||
  (a.style === "road" && JSON.stringify(a.parts) !== JSON.stringify(b.parts));

/**
 * Builds the wanted bike part after part, so that the page still answers and
 * tells what it computes. Until the end, the previous bike is shown.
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
    this.wanted = spec;
    if (!this.running) void this.run();
  }

  private get title(): string {
    if (!this.bike.shown) return t.progress.firstBike;
    return this.replacing ? t.progress.bike : t.progress.size;
  }

  private async run(): Promise<void> {
    this.running = true;
    let task: Task | undefined;
    const start = () => (task ??= this.progress?.start(this.title));
    try {
      while (this.wanted) {
        const spec = this.wanted;
        if (await this.assemble(spec, start)) {
          if (this.wanted === spec) this.wanted = null;
          // The next one is another size of this bike, with its own card
          task?.end();
          task = undefined;
        }
      }
    } finally {
      // After an error, the next change tries again
      this.wanted = null;
      this.running = false;
      task?.end();
    }
  }

  /** False when another bike was asked for before the end */
  private async assemble(
    wanted: BikeSpec,
    start: () => Task | undefined,
  ): Promise<boolean> {
    const spec = { ...wanted };
    const other = isOther(spec, this.bike.shown);
    const missing = this.bike.parts(spec).filter((part) => part.missing());
    // The other parts are built while the worker computes its surfaces
    const isFrame = (part: Part) => part.name === "frame";
    const frame = missing.find(isFrame);
    const parts = missing.filter((part) => !isFrame(part));
    const job = frame ? skinRequest(spec) : null;
    const skins = job && !preparedSkins(job) ? this.skinsOf(job) : null;

    const time = (list: Part[]) =>
      list.reduce((sum, { name }) => sum + DURATIONS[name], 0);
    // The worker started with the first part
    const waiting = skins ? Math.max(SURFACES - time(parts), SHORT) : 0;
    const total = time(missing) + waiting + (other ? SHADERS : 0);
    let done = 0;
    const announce = async (label: string, duration: number) => {
      done += duration;
      if (duration < SHORT) return;
      start()?.step(label, done / total, duration);
      await painted();
    };
    const dropped = () =>
      this.wanted !== wanted && isOther(this.wanted!, wanted);

    for (const { name, prepare } of parts) {
      await announce(t.progress.parts[name], DURATIONS[name]);
      if (dropped()) return false;
      prepare();
    }
    if (skins) {
      await announce(t.progress.surfaces, waiting);
      spec.skins = await skins;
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
