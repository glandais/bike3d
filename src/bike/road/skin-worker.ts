import type { BikeGeometry } from "../../geometry.ts";
import { computeSkins } from "./skins.ts";

/* Computes the painted surfaces of the road bike, away from the animation */

self.onmessage = ({ data }: MessageEvent<BikeGeometry>) => {
  const skins = computeSkins(data);
  const buffers = Object.values(skins).flatMap(
    ({ positions, normals, index }) => [
      positions.buffer,
      normals.buffer,
      index.buffer,
    ],
  );
  self.postMessage(skins, { transfer: buffers });
};
