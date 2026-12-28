import type { SkinRequest, Skins } from "../skins.ts";

/** Asks a worker for the surfaces of a frame, one after the other */
export class SkinMaker {
  private readonly worker = new Worker(
    new URL("./skin-worker.ts", import.meta.url),
    { type: "module" },
  );
  private readonly waiting: ((skins: Skins | undefined) => void)[] = [];
  private broken = false;

  constructor() {
    this.worker.onmessage = ({ data }: MessageEvent<Skins>) =>
      this.waiting.shift()?.(data);
    this.worker.onerror = () => {
      this.broken = true;
      for (const resolve of this.waiting.splice(0)) resolve(undefined);
    };
  }

  /** Nothing when the worker fails: the page then computes them by itself */
  make(job: SkinRequest): Promise<Skins | undefined> {
    if (this.broken) return Promise.resolve(undefined);
    this.worker.postMessage(job);
    return new Promise((resolve) => this.waiting.push(resolve));
  }
}
