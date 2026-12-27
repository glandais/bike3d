import { computeGeometry } from "../../geometry.ts";
import { roadParts } from "../../groupsets.ts";
import { RoadDrive } from "../../sim/road/drive.ts";
import { createState } from "../../state.ts";
import { Bike } from "../bike.ts";
import { moulds } from "../sculpt.ts";
import type { Prepared } from "./prepare.ts";
import { computeSkins } from "./skins.ts";

/* Builds the default road bike once, only to keep its slow shapes */

// The labels are drawn on canvases, which are not kept
Object.assign(self, {
  document: { createElement: () => new OffscreenCanvas(1, 1) },
});

const state = createState("road");
const { params, paint } = state.bikes.road;
const geometry = computeGeometry(params);
const parts = roadParts(state.road);
const drive = new RoadDrive();
drive.configure(geometry, parts, state.road.ring, state.road.cog);
const skins = computeSkins(geometry);
new Bike().update({
  style: "road",
  params,
  geometry,
  chainring: state.chainring,
  slot: state.slot,
  sprocket: state.sprocket,
  parts,
  mechanism: drive.mechanism,
  paint,
  skins,
});
self.postMessage({ geometry, skins, moulds } satisfies Prepared);
