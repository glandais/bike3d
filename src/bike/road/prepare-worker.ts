import { usualCockpit } from "../../cockpit.ts";
import { computeGeometry } from "../../geometry.ts";
import { GROUPSETS, roadParts } from "../../groupsets.ts";
import { PRESETS } from "../../presets.ts";
import { usualSaddleHeight } from "../../saddle.ts";
import { RoadDrive } from "../../sim/road/drive.ts";
import type { RoadParts } from "../../sim/road/parts.ts";
import { createState } from "../../state.ts";
import { Bike, type BikeSpec, skinRequest } from "../bike.ts";
import { moulds } from "../sculpt.ts";
import { type Skins, skinsOf } from "../skins.ts";
import type { Prepared } from "./prepare.ts";

/* Builds the carbon bikes once, only to keep their slow shapes */

// The labels are drawn on canvases, which are not kept
Object.assign(self, {
  document: { createElement: () => new OffscreenCanvas(1, 1) },
});

const state = createState("road");
const { params, paint } = state.bikes.road;
const geometry = computeGeometry(params);
const bike = new Bike();

function specOf(parts: RoadParts): BikeSpec {
  const drive = new RoadDrive();
  drive.configure(geometry, parts, state.road.ring, state.road.cog);
  return {
    style: "road",
    model: "custom",
    params,
    geometry,
    cockpit: state.bikes.road.cockpit,
    saddleHeight: state.bikes.road.saddleHeight,
    chainring: state.chainring,
    slot: state.slot,
    sprocket: state.sprocket,
    parts,
    mechanism: drive.mechanism,
    paint,
  };
}

/** Already useful when the bike is wanted before the end */
function sendSkins(spec: BikeSpec): Skins {
  const request = skinRequest(spec)!;
  const skins = skinsOf(request);
  self.postMessage({ request, skins, moulds: new Map() } satisfies Prepared);
  return skins;
}

// Each shape as soon as it is done, for a page which does not wait for the end
const keep = moulds.set.bind(moulds);
moulds.set = (key, mould) => {
  self.postMessage({ moulds: new Map([[key, mould]]) } satisfies Prepared);
  return keep(key, mould);
};

const first = roadParts(state.road);
const road = specOf(first);
const skins = sendSkins(road);
bike.update({ ...road, skins });

// The real bikes
for (const preset of PRESETS) {
  const { style, model, slot = state.slot } = preset;
  if (!model) continue;
  const spec: BikeSpec = {
    ...road,
    style,
    model,
    slot,
    params: { ...preset.params },
    geometry: computeGeometry(preset.params),
    cockpit: usualCockpit(style, model),
    saddleHeight: usualSaddleHeight(style, model),
  };
  bike.update({ ...spec, skins: sendSkins(spec) });
}

// Then the other derailleurs, for when another groupset is chosen
const kind = ({ derailleur, control }: RoadParts) => derailleur + control;
const done = new Set([kind(first)]);
for (const { id, usual } of GROUPSETS) {
  const parts = roadParts({ groupset: id, ...usual });
  if (done.has(kind(parts))) continue;
  done.add(kind(parts));
  bike.update({ ...specOf(parts), skins });
}
self.postMessage("done");
