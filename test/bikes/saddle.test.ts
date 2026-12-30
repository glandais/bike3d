import assert from "node:assert/strict";
import { test } from "node:test";
import { Bike } from "../../src/bike/bike.ts";
import { trace } from "../../src/cad/outlines.ts";
import { solidsOf } from "../../src/cad/solids.ts";
import { computeGeometry } from "../../src/geometry.ts";
import { roadParts } from "../../src/groupsets.ts";
import { PRESETS, startState } from "../../src/presets.ts";
import { fitSaddle, saddleLimits } from "../../src/saddle.ts";
import { RoadDrive } from "../../src/sim/road/drive.ts";
import { canvases } from "../canvas.ts";

canvases();

const BIKES = [undefined, ...PRESETS].flatMap((preset) =>
  (preset ? [preset.style] : (["track", "road"] as const)).map((style) => ({
    name: preset?.name ?? `custom ${style}`,
    style,
    model: preset?.model ?? ("custom" as const),
    state: startState(style, preset),
  })),
);

/** The same bike for all its heights, as on the page; its slots are private */
const built = new Map(BIKES.map((bike) => [bike, new Bike() as any]));

/** Where the axis of the seat tube leaves the saddle, as it is drawn */
function drawnHeight(of: (typeof BIKES)[number], saddleHeight: number): number {
  const { style, model, state } = of;
  const { params, cockpit, paint } = state.bikes[style];
  const geometry = computeGeometry(params);
  const parts = roadParts(state.road);
  const drive = new RoadDrive();
  drive.configure(geometry, parts, 1, 5);
  const bike = built.get(of);
  const spec = {
    style,
    model,
    params,
    geometry,
    cockpit,
    saddleHeight,
    chainring: state.chainring,
    slot: state.slot,
    sprocket: state.sprocket,
    parts,
    mechanism: drive.mechanism,
    paint,
  };
  const slots = [bike.saddle, bike.seatpost];
  for (const part of bike.parts(spec)) {
    if (slots.includes(bike[part.name])) part.build();
  }
  if (style === "track") bike.placeTrack(spec);
  else bike.placeRoad(spec);
  const { bb, seatAxis } = geometry;
  return trace({
    solids: slots.flatMap((slot) => solidsOf("COCKPIT", slot)),
    views: [],
    axis: { ...bb, dx: seatAxis.x, dy: seatAxis.y },
  }).reach;
}

for (const bike of BIKES) {
  const { name, style, model, state } = bike;
  test(`the saddle of the ${name} has the asked height`, () => {
    const { params, saddleHeight } = state.bikes[style];
    const [min, max] = saddleLimits(style, model, params);
    assert.ok(min < saddleHeight && saddleHeight < max);
    for (const height of [min, saddleHeight, max]) {
      const drawn = drawnHeight(bike, height);
      // The seat tube of the Look is drawn a bit slacker than its angle
      assert.ok(Math.abs(drawn - height) < 1, `${height}: ${drawn}`);
    }
  });
}

test("a long seat tube keeps the saddle higher", () => {
  for (const { name, style, model, state } of BIKES) {
    const { params, saddleHeight } = state.bikes[style];
    assert.equal(fitSaddle(style, model, params, saddleHeight), saddleHeight);
    for (const seattubeAngle of [65, 90]) {
      const tall = { ...params, seattubeCT: 750, seattubeAngle };
      const [min, max] = saddleLimits(style, model, tall);
      assert.ok(min > 750 && min < max, name);
      assert.equal(fitSaddle(style, model, tall, saddleHeight), min, name);
    }
  }
});
