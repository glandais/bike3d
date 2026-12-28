import type { SkinRequest, Skins } from "../skins.ts";

/**
 * Asks a worker for the surfaces of a carbon bike. The sliders are faster than
 * it: only the newest geometry waits for its turn.
 */
export class SkinMaker<T extends { job: SkinRequest }> {
  private readonly worker = new Worker(
    new URL("./skin-worker.ts", import.meta.url),
    { type: "module" },
  );
  private readonly onDone: (request: T, skins: Skins) => void;
  private current: T | null = null;
  private next: T | null = null;
  private cancelled = false;

  constructor(onDone: (request: T, skins: Skins) => void) {
    this.onDone = onDone;
    this.worker.onmessage = ({ data }: MessageEvent<Skins>) => {
      const { current, next, cancelled } = this;
      this.current = this.next = null;
      if (next) this.request(next);
      if (current && !cancelled) this.onDone(current, data);
    };
  }

  get busy(): boolean {
    return this.current !== null;
  }

  request(request: T): void {
    if (this.current) {
      this.next = request;
      return;
    }
    this.current = request;
    this.cancelled = false;
    this.worker.postMessage(request.job);
  }

  /** What was asked is not wanted any more */
  cancel(): void {
    this.next = null;
    this.cancelled = true;
  }
}
