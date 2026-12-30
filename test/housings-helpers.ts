import assert from "node:assert/strict";
import { test } from "node:test";
import { Bike } from "../src/bike/bike.ts";
import { Loom } from "../src/bike/housings.ts";
import { cockpitRules, usualCockpit } from "../src/cockpit.ts";
import { computeGeometry } from "../src/geometry.ts";
import { findGroupset, roadParts } from "../src/groupsets.ts";
import { PRESETS, startState } from "../src/presets.ts";
import { RoadDrive } from "../src/sim/road/drive.ts";
import type { BikeModel } from "../src/state.ts";
import { canvases } from "./canvas.ts";

canvases();
let count = 0;
const { draw } = Loom.prototype;
Loom.prototype.draw = function (...args) {
  count++;
  draw.apply(this, args);
};

/** Two brakes, then the derailleurs with a cable */
const WANTED = { "shimano-tiagra": 4, "shimano-grx-1": 3, "shimano-105": 2 };

const bikes = PRESETS.filter(({ style }) => style === "road");

/** In two files, which run at the same time */
export function testHousings(of: (model: BikeModel) => boolean): void {
  for (const preset of [undefined, ...bikes]) {
    const model = preset?.model ?? "custom";
    if (!of(model)) continue;
    // The same bike all along, as on the page: the housings change each time, but
    // its frame and its wheels are only built once
    const bike = new Bike();
    const drive = new RoadDrive();
    for (const kind of cockpitRules("road", model).kinds) {
      test(`every lever of ${model} has its housing, ${kind} bar`, () => {
        const state = startState("road", preset);
        const { params, paint, saddleHeight } = state.bikes.road;
        const geometry = computeGeometry(params);
        for (const [groupset, wanted] of Object.entries(WANTED)) {
          const { usual } = findGroupset(groupset);
          const parts = roadParts({ ...state.road, groupset, ...usual });
          drive.configure(geometry, parts, 0, 3);
          count = 0;
          bike.update({
            ...state,
            style: "road",
            model,
            params,
            geometry,
            cockpit: usualCockpit("road", model, kind),
            parts,
            mechanism: drive.mechanism,
            paint,
            saddleHeight,
          });
          // The one of the rear brake of the Pacer is cut along the top tube;
          // a one-piece cockpit hides them all, like the Venge
          const cut = model === "pacer" ? 1 : 0;
          const hidden = kind === "integrated" || model === "venge";
          assert.equal(count, hidden ? 0 : wanted + cut, groupset);
        }
      });
    }
  }
}
