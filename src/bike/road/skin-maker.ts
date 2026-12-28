import type { SkinRequest, Skins } from "../skins.ts";

/** Asks a worker for the surfaces of a frame: only the newest ones matter */
export class SkinMaker {
  private worker = this.launch();
  private resolve: ((skins: Skins | undefined) => void) | null = null;
  private broken = false;

  private launch(): Worker {
    const worker = new Worker(new URL("./skin-worker.ts", import.meta.url), {
      type: "module",
    });
    worker.onmessage = ({ data }: MessageEvent<Skins>) => this.finish(data);
    worker.onerror = () => {
      this.broken = true;
      this.finish(undefined);
    };
    return worker;
  }

  private finish(skins: Skins | undefined): void {
    this.resolve?.(skins);
    this.resolve = null;
  }

  /**
   * Nothing when the worker fails: the page then computes them by itself.
   * Nothing either when other surfaces are asked for before the end.
   */
  make(job: SkinRequest): Promise<Skins | undefined> {
    if (this.broken) return Promise.resolve(undefined);
    if (this.resolve) {
      // A worker cannot leave its work: another one takes its place
      this.worker.terminate();
      this.worker = this.launch();
      this.finish(undefined);
    }
    this.worker.postMessage(job);
    return new Promise((resolve) => (this.resolve = resolve));
  }
}
