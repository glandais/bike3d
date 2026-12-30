import assert from "node:assert/strict";
import { ROAD_PARAMS, computeGeometry } from "../../src/geometry.ts";
import { GROUPSETS, roadParts } from "../../src/groupsets.ts";
import { PITCH } from "../../src/sim/chain.ts";
import { RoadDrive } from "../../src/sim/road/drive.ts";
import { SLOW } from "./dynamics-helpers.ts";

export const geometry = computeGeometry(ROAD_PARAMS);
export const FRAME = 1 / 240;
/** All of them take minutes; the others have no other kind of sprockets */
export const RIDDEN = SLOW
  ? GROUPSETS
  : GROUPSETS.filter(({ id }) =>
      ["shimano-105", "shimano-claris", "sram-xplr", "campagnolo-13"].includes(
        id,
      ),
    );

export function createDrive(groupset = "shimano-105", ring = 1, cog = 5) {
  const { usual } = GROUPSETS.find((g) => g.id === groupset)!;
  const parts = roadParts({ groupset, ...usual });
  const drive = new RoadDrive();
  drive.configure(geometry, parts, ring, cog);
  drive.launch(80);
  return { drive, parts };
}

/** Longest and shortest links, seen from the side and with their width */
function linkLengths(drive: RoadDrive): [number, number] {
  const { pins } = drive.pose;
  let [min, max] = [Infinity, 0];
  for (let i = 0; i < drive.links; i++) {
    const j = (i + 1) % drive.links;
    const d = [0, 1, 2].map((k) => pins[3 * i + k] - pins[3 * j + k]);
    min = Math.min(min, Math.hypot(...d));
    max = Math.max(max, Math.hypot(...d));
  }
  return [min, max];
}

/** Rides, and checks that the chain has no jump and that no link stretches */
export function ride(drive: RoadDrive, seconds: number, rpm = 80): void {
  let previous = drive.pose.pins.slice();
  for (let t = 0; t < seconds; t += FRAME) {
    drive.step(FRAME, rpm);
    const [min, max] = linkLengths(drive);
    assert.ok(min > PITCH - 0.9 && max < PITCH + 1.5, `links: ${min} ${max}`);
    const { pins } = drive.pose;
    for (let i = 0; i < pins.length; i += 3) {
      const d = Math.hypot(
        pins[i] - previous[i],
        pins[i + 1] - previous[i + 1],
      );
      // The links which leave a sprocket fall like a whip, at some m/s
      assert.ok(d < 25, `a pin jumps by ${d} mm`);
    }
    previous = pins.slice();
  }
}

/** Rides until a shift is over for 1 s, but not for longer than the limit */
export function settle(drive: RoadDrive, limit: number, rpm = 80): void {
  const STEP = 0.25;
  let calm = 0;
  for (let t = 0; t < limit && (calm < 1 || SLOW); t += STEP) {
    ride(drive, STEP, rpm);
    calm = drive.shifting || drive.slack !== 0 ? 0 : calm + STEP;
  }
}
