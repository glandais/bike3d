import { trace, type TraceJob } from "./outlines.ts";

/* Finds the visible lines of the bike, away from the animation */

// The name of each view when it starts, then the lines of all of them
self.onmessage = ({ data }: MessageEvent<TraceJob>) =>
  self.postMessage(trace(data, (view) => self.postMessage(view)));
