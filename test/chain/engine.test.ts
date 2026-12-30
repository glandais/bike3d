import assert from "node:assert/strict";
import { test } from "node:test";
import { ROAD_PARAMS, computeGeometry } from "../../src/geometry.ts";
import { GROUPSETS, roadParts } from "../../src/groupsets.ts";
import { Engine } from "../../src/sim/engine.ts";
import { RoadDrive } from "../../src/sim/road/drive.ts";

const geometry = computeGeometry(ROAD_PARAMS);
const { id: groupset, usual } = GROUPSETS[0];
const parts = roadParts({ groupset, ...usual });

test("the orders move the bike like the simulation itself", () => {
  // The first drive of all also warms the code up, which leaves a trace
  new RoadDrive().configure(geometry, parts, 1, 5);
  const drive = new RoadDrive();
  drive.configure(geometry, parts, 1, 5);
  drive.reset();
  drive.launch(80);
  const engine = new Engine();
  engine.run({ do: "road", geometry, parts, ring: 1, cog: 5 });
  engine.run({ do: "reset", effort: 80 });
  const from = drive.pose.wheel;
  let turned = 0;
  for (let i = 0; i < 30; i++) {
    drive.step(1 / 60, 80);
    const { road, turn } = engine.run({
      do: "step",
      style: "road",
      dt: 1 / 60,
      effort: 80,
      debug: null,
    });
    turned += turn;
    // It goes through a message
    const { pose, cog, ratio } = structuredClone(road!);
    assert.deepEqual(pose, drive.pose);
    assert.equal(cog, drive.cassette.newest);
    assert.equal(ratio, drive.ratio);
  }
  assert.ok(turned > 1);
  assert.ok(Math.abs(turned - (from - drive.pose.wheel)) < 1e-9);
});

test("a drive which is only sized has the same derailleur", () => {
  const [sized, moved] = [new RoadDrive(), new RoadDrive()];
  assert.equal(sized.setup(geometry, parts, 1, 5), true);
  moved.configure(geometry, parts, 1, 5);
  assert.deepEqual(sized.mechanism, moved.mechanism);
  assert.equal(sized.links, moved.links);
  // Another gear on the same bike
  assert.equal(sized.setup(geometry, parts, 0, 2), false);
  assert.equal(sized.ring, 0);
});
