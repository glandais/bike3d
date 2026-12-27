import { computeGeometry } from "../../geometry.ts";
import { GROUPSETS, roadParts } from "../../groupsets.ts";
import { RoadDrive } from "../../sim/road/drive.ts";
import type { RoadParts } from "../../sim/road/parts.ts";
import { createState } from "../../state.ts";
import { Bike } from "../bike.ts";
import { type Mould, moulds } from "../sculpt.ts";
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

const sent = new Set<string>();

/** The shapes which the page does not have yet */
function added(): Map<string, Mould> {
  const fresh = new Map([...moulds].filter(([key]) => !sent.has(key)));
  for (const key of fresh.keys()) sent.add(key);
  return fresh;
}

const first = roadParts(state.road);
build(first);
self.postMessage({ geometry, skins, moulds: added() } satisfies Prepared);

// Then the other derailleurs, for when another groupset is chosen
const done = new Set([first.derailleur]);
for (const { id, usual } of GROUPSETS) {
  const parts = roadParts({ groupset: id, ...usual });
  if (done.has(parts.derailleur)) continue;
  done.add(parts.derailleur);
  build(parts);
  self.postMessage({ moulds: added() } satisfies Prepared);
}
self.postMessage("done");
