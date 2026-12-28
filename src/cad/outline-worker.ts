import { trace, type TraceJob } from "./outlines.ts";

/* Finds the visible lines of the bike, away from the animation */

self.onmessage = ({ data }: MessageEvent<TraceJob>) =>
  self.postMessage(trace(data));
