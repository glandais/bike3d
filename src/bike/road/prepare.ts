import type { BikeGeometry } from "../../geometry.ts";
import { type Mould, moulds } from "../sculpt.ts";
import type { Skins } from "./skins.ts";

/** Slow shapes of a road bike; the frame comes with the first one only */
export interface Prepared {
  geometry?: BikeGeometry;
  skins?: Skins;
  moulds: Map<string, Mould>;
}

let prepared: Prepared | null = null;

/**
 * Computes the road bike in a worker while the track bike is shown. When the
 * road bike is wanted earlier, the page computes it by itself.
 */
export function prepareRoad(): void {
  const worker = new Worker(new URL("./prepare-worker.ts", import.meta.url), {
    type: "module",
  });
  worker.onmessage = ({ data }: MessageEvent<Prepared | "done">) => {
    if (data === "done") return worker.terminate();
    if (data.skins) prepared = data;
    for (const [key, mould] of data.moulds) moulds.set(key, mould);
  };
}

export function preparedSkins(geometry: BikeGeometry): Skins | null {
  const same =
    prepared && JSON.stringify(prepared.geometry) === JSON.stringify(geometry);
  return same ? prepared!.skins! : null;
}
