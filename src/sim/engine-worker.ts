import { Engine } from "./engine.ts";
import type { Answer, Request } from "./simulation.ts";

/* Moves the chains away from the page, which has the images to draw */

const engine = new Engine();

self.onmessage = ({ data: { order, epoch } }: MessageEvent<Request>) => {
  const report = engine.run(order);
  const step = order.do === "step";
  self.postMessage({ report, epoch, step } satisfies Answer);
};
