import assert from "node:assert/strict";
import { test } from "node:test";
import { SLOW } from "./dynamics-helpers.ts";
import {
  FRAME,
  createCutFinder,
  createDrive,
  geometry,
} from "./road-helpers.ts";

test("the chain goes through no tooth, but beside the ones made for shifts", () => {
  for (const id of ["shimano-105", "shimano-claris", "campagnolo-ekar"]) {
    const { drive, parts, go } = createDrive(id, 0, 0);
    const top = parts.chainrings.length - 1;
    const big = parts.cassette.length - 1;
    const cuts = createCutFinder(drive, parts);
    let settled = 0;
    const steady = { frames: 0, cut: 0 };
    const shifts = { frames: 0, cut: 0 };
    let worst = "";
    for (const [ring, cog] of [
      [0, 3],
      [0, big],
      [top, big],
      [top, 2],
      [0, 2],
    ]) {
      drive.configure(geometry, parts, ring, cog);
      go(SLOW ? 6 : 4, 80, () => {
        settled = drive.shifting ? 0 : settled + 1;
        const [others, gate] = cuts();
        const isSteady = settled > 0.5 / FRAME;
        const at = isSteady ? steady : shifts;
        at.frames++;
        // During a shift, a link crosses the teeth which are lower for that
        const { depth, text } =
          isSteady && gate.depth > others.depth ? gate : others;
        if (depth <= 0.5) return;
        at.cut++;
        if (isSteady) worst = `${depth} ${text}`;
      });
      assert.equal(drive.shifting, false, `${id}: ${ring} ${cog}`);
    }
    assert.equal(drive.recoveries, 0, id);
    assert.ok(steady.frames > 2000, String(steady.frames));
    assert.ok(
      steady.cut <= 0.005 * steady.frames,
      `${id}: ${steady.cut}, ${worst}`,
    );
    assert.ok(
      shifts.cut < 0.1 * shifts.frames,
      `${id}: ${shifts.cut} / ${shifts.frames}`,
    );
  }
});
