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
import { controlsOf, hoodOf } from "./hoods.ts";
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
    rider: null,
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

/** What changes the derailleurs and the levers */
const kind = (parts: RoadParts) =>
  [parts.derailleur, parts.control, hoodOf(parts)].join();
const done = new Set([kind(first)]);

// The real bikes
for (const preset of PRESETS) {
  const { style, model, slot = state.slot, drivetrain } = preset;
  if (!model) continue;
  // The derailleurs and the levers of its groupset
  const parts = drivetrain ? roadParts(drivetrain) : first;
  done.add(kind(parts));
  const spec: BikeSpec = {
    ...specOf(parts),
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

// Then the other derailleurs and levers, for when another groupset is chosen
for (const { id, usual } of GROUPSETS) {
  const parts = roadParts({ groupset: id, ...usual });
  if (done.has(kind(parts))) continue;
  done.add(kind(parts));
  bike.update({ ...specOf(parts), skins });
}
// The shifters of a flat bar: with a cable, electric and wireless
const flat = new Set<string>();
for (const { id, usual } of GROUPSETS) {
  const parts = roadParts({ groupset: id, ...usual });
  const { kind } = controlsOf(parts).shifters;
  if (flat.has(kind)) continue;
  flat.add(kind);
  const cockpit = usualCockpit("road", "custom", "flat");
  bike.update({ ...specOf(parts), cockpit, skins });
}
self.postMessage("done");
