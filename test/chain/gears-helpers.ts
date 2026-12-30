import assert from "node:assert/strict";
import { test } from "node:test";
import { SLOW } from "./dynamics-helpers.ts";
import { RIDDEN, createDrive, geometry, ride, settle } from "./ride-helpers.ts";

/** In two files, which run at the same time: these tests are the longest ones */
export function testGears(of: (groupset: string) => boolean): void {
  for (const { id } of RIDDEN.filter(({ id }) => of(id))) {
    test(`goes through all the gears of ${id}`, () => {
      const { drive, parts } = createDrive(id, 0, 0);
      const top = parts.chainrings.length - 1;
      const last = parts.cassette.length - 1;
      for (const [ring, cog] of [
        [0, last],
        [top, last],
        [top, 0],
        [top, Math.floor(last / 2)],
        [0, Math.floor(last / 2)],
      ]) {
        drive.configure(geometry, parts, ring, cog);
        settle(drive, 6);
        assert.equal(drive.shifting, false, `${id} ${ring} ${cog}`);
        assert.equal(drive.slack, 0, `${id} ${ring} ${cog}: ${drive.slack}`);
      }
    });

    test(`sweeps the whole cassette of ${id} without breaking the chain`, () => {
      for (const start of SLOW ? [0.1, 0.2, 0.3] : [0.2]) {
        const { drive, parts } = createDrive(id, 0, 0);
        const last = parts.cassette.length - 1;
        ride(drive, start, 90);
        for (const cog of [last, 0]) {
          drive.configure(geometry, parts, 0, cog);
          settle(drive, 8, 90);
          assert.equal(drive.shifting, false, `${id} ${cog}`);
          assert.equal(drive.slack, 0, `${id} ${cog}`);
        }
      }
    });
  }
}
