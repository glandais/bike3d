import { computeGeometry } from "../../geometry.ts";
import { GROUPSETS, roadParts } from "../../groupsets.ts";
import { RoadDrive } from "../../sim/road/drive.ts";
import type { RoadParts } from "../../sim/road/parts.ts";
import { createState } from "../../state.ts";
import { Bike } from "../bike.ts";
import { moulds } from "../sculpt.ts";
import type { Prepared } from "./prepare.ts";
import { computeSkins } from "./skins.ts";

/* Builds the road bikes once, only to keep their slow shapes */

// The labels are drawn on canvases, which are not kept
Object.assign(self, {
  document: { createElement: () => new OffscreenCanvas(1, 1) },
});

const state = createState("road");
const { params, paint } = state.bikes.road;
const geometry = computeGeometry(params);
const skins = computeSkins(geometry);
// Already useful when the road bike is wanted before the end
self.postMessage({ geometry, skins, moulds: new Map() } satisfies Prepared);
const bike = new Bike();

function build(parts: RoadParts): void {
  const drive = new RoadDrive();
  drive.configure(geometry, parts, state.road.ring, state.road.cog);
  bike.update({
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
}

// Each shape as soon as it is done, for a page which does not wait for the end
const keep = moulds.set.bind(moulds);
moulds.set = (key, mould) => {
  self.postMessage({ moulds: new Map([[key, mould]]) } satisfies Prepared);
  return keep(key, mould);
};

const first = roadParts(state.road);
build(first);

// Then the other derailleurs, for when another groupset is chosen
const kind = ({ derailleur, control }: RoadParts) => derailleur + control;
const done = new Set([kind(first)]);
for (const { id, usual } of GROUPSETS) {
  const parts = roadParts({ groupset: id, ...usual });
  if (done.has(kind(parts))) continue;
  done.add(kind(parts));
  build(parts);
}
self.postMessage("done");
