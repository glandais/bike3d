import { moulds } from "../sculpt.ts";
import { type SkinRequest, skinsOf } from "../skins.ts";

/* Computes the painted surfaces of the carbon bikes, away from the animation */

self.onmessage = ({ data }: MessageEvent<SkinRequest>) => {
  const skins = skinsOf(data);
  // Asked again only after a change
  moulds.clear();
  const buffers = Object.values(skins).flatMap(
    ({ positions, normals, index }) => [
      positions.buffer,
      normals.buffer,
      index.buffer,
    ],
  );
  self.postMessage(skins, { transfer: buffers });
};
