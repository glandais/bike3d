import { type Mould, moulds } from "../sculpt.ts";
import { type SkinRequest, type Skins, sameSkins } from "../skins.ts";

/** Slow shapes of a carbon bike; the frame comes with the first ones only */
export interface Prepared {
  request?: SkinRequest;
  skins?: Skins;
  moulds: Map<string, Mould>;
}

const prepared: { request: SkinRequest; skins: Skins }[] = [];

/**
 * Computes the carbon bikes in a worker while the first bike is shown. When
 * one is wanted earlier, the page computes it by itself.
 */
export function prepareCarbon(): void {
  const worker = new Worker(new URL("./prepare-worker.ts", import.meta.url), {
    type: "module",
  });
  worker.onmessage = ({ data }: MessageEvent<Prepared | "done">) => {
    if (data === "done") return worker.terminate();
    const { request, skins } = data;
    if (request && skins) prepared.push({ request, skins });
    for (const [key, mould] of data.moulds) moulds.set(key, mould);
  };
}

export const preparedSkins = (request: SkinRequest): Skins | null =>
  prepared.find((p) => sameSkins(p.request, request))?.skins ?? null;
