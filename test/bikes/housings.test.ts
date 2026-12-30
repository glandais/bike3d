import assert from "node:assert/strict";
import { test } from "node:test";
import { Bike, type BikeSpec, type Part } from "../../src/bike/bike.ts";
import { Loom } from "../../src/bike/housings.ts";
import { cockpitRules, usualCockpit } from "../../src/cockpit.ts";
import { computeGeometry } from "../../src/geometry.ts";
import { findGroupset, roadParts } from "../../src/groupsets.ts";
import { PRESETS, startState } from "../../src/presets.ts";
import { RoadDrive } from "../../src/sim/road/drive.ts";
import { canvases } from "../canvas.ts";

canvases();
let count = 0;
const { draw } = Loom.prototype;
Loom.prototype.draw = function (...args) {
  count++;
  draw.apply(this, args);
};

/** Two brakes, then the derailleurs with a cable */
const WANTED = { "shimano-tiagra": 4, "shimano-grx-1": 3, "shimano-105": 2 };

/** The parts of a bike are private */
const cables = (bike: Bike, spec: BikeSpec): Part =>
  (bike as any).parts(spec).find(({ name }: Part) => name === "cables");

const bikes = PRESETS.filter(({ style }) => style === "road");

for (const preset of [undefined, ...bikes]) {
  const model = preset?.model ?? "custom";
  // The same bike all along, as on the page. The custom one is wholly built with
  // each groupset, only the housings of the others are: see calipers-helpers.ts
  const bike = new Bike();
  const drive = new RoadDrive();
  const { kinds } = cockpitRules("road", model);
  for (const kind of kinds) {
    test(`every lever of ${model} has its housing, ${kind} bar`, () => {
      const state = startState("road", preset);
      const { params, paint, saddleHeight } = state.bikes.road;
      const geometry = computeGeometry(params);
      for (const [groupset, wanted] of Object.entries(WANTED)) {
        const { usual } = findGroupset(groupset);
        const parts = roadParts({ ...state.road, groupset, ...usual });
        drive.configure(geometry, parts, 0, 3);
        count = 0;
        const spec = {
          ...state,
          rider: null,
          style: "road" as const,
          model,
          params,
          geometry,
          cockpit: usualCockpit("road", model, kind),
          parts,
          mechanism: drive.mechanism,
          paint,
          saddleHeight,
        };
        if (model === "custom" && kind === kinds[0]) bike.update(spec);
        else cables(bike, spec).build();
        // The one of the rear brake of the Pacer is cut along the top tube;
        // a one-piece cockpit hides them all, like the Venge
        const cut = model === "pacer" ? 1 : 0;
        const hidden = kind === "integrated" || model === "venge";
        assert.equal(count, hidden ? 0 : wanted + cut, groupset);
      }
    });
  }
}
