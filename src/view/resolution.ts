/** What an image costs */
interface Level {
  /** Part of the pixels of the screen, across */
  scale: number;
  /** The shadows are drawn once for this many images */
  shadows: number;
  /** Size of the details which are left out, pixels */
  details: number;
}

/** From the finest: what is the least seen goes first */
const LEVELS: readonly Level[] = [
  { scale: 1, shadows: 1, details: 1 },
  { scale: 1, shadows: 2, details: 2 },
  { scale: 0.85, shadows: 2, details: 2 },
  { scale: 0.72, shadows: 2, details: 2 },
  { scale: 0.6, shadows: 3, details: 2 },
  { scale: 0.5, shadows: 3, details: 2 },
];
/** Images which are judged together */
const WINDOW = 30;
/** Mean time between two images, ms: too slow, much too slow, and fast enough */
const SLOW = 18.5;
const CRAWLING = 26;
const SMOOTH = 17.4;
/** A longer pause has another cause, ms */
const PAUSE = 250;
/** Smooth for this long, a finer image is tried, ms; longer if it was too much */
const PATIENCE = 5000;
const MOST_PATIENCE = 80000;

/**
 * Finest image which is drawn 60 times per second. It depends on the device, on
 * the view, and on how hot a phone is: it is measured all the time.
 */
export class Resolution {
  /** Finest level which is tried */
  private readonly finest: number;
  private index: number;
  private count = 0;
  private sum = 0;
  /** Since the last change of level, ms */
  private stable = 0;
  private patience = PATIENCE;
  private tried = false;

  constructor(finest = 0) {
    this.finest = this.index = finest;
  }

  get level(): Level {
    return LEVELS[this.index];
  }

  /** Images which are not drawn one after the other are not judged */
  pause(): void {
    this.count = this.sum = 0;
  }

  /** dt: since the previous image, ms */
  add(dt: number): void {
    if (dt > PAUSE) return this.pause();
    this.sum += dt;
    if (++this.count < WINDOW) return;
    const mean = this.sum / this.count;
    this.stable += this.sum;
    this.pause();
    if (mean > SLOW) this.coarser(mean > CRAWLING ? 2 : 1);
    else if (
      mean < SMOOTH &&
      this.stable > this.patience &&
      this.index > this.finest
    ) {
      this.index--;
      this.stable = 0;
      this.tried = true;
    }
  }

  private coarser(by: number): void {
    // The finer image which was just tried is too slow
    if (this.tried && this.stable < PATIENCE) {
      this.patience = Math.min(2 * this.patience, MOST_PATIENCE);
    }
    this.tried = false;
    this.stable = 0;
    this.index = Math.min(this.index + by, LEVELS.length - 1);
  }
}
