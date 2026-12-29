import assert from "node:assert/strict";
import { test } from "node:test";
import { ROAD_PARAMS, computeGeometry } from "../src/geometry.ts";
import { GROUPSETS, roadParts } from "../src/groupsets.ts";
import {
  SHAPES,
  knuckleSize,
  type Outline,
} from "../src/bike/road/derailleur-shapes.ts";
import { PITCH, pitchRadius } from "../src/sim/chain.ts";
import { RoadDrive } from "../src/sim/road/drive.ts";
import { turn } from "../src/sim/road/mechanism.ts";
import type { RearModel } from "../src/sim/road/parts.ts";
import { SLOW } from "./dynamics-helpers.ts";

const geometry = computeGeometry(ROAD_PARAMS);
const FRAME = 1 / 240;
/** All of them take minutes; the others have no other kind of sprockets */
const RIDDEN = SLOW
  ? GROUPSETS
  : GROUPSETS.filter(({ id }) =>
      ["shimano-105", "shimano-claris", "sram-xplr", "campagnolo-13"].includes(
        id,
      ),
    );

function createDrive(groupset = "shimano-105", ring = 1, cog = 5) {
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
function ride(drive: RoadDrive, seconds: number, rpm = 80): void {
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

test("does not skip teeth on the smallest cogs under the strongest push", () => {
  for (const { id, usual, chainrings, cassettes } of RIDDEN) {
    if (cassettes[usual.cassette][0] > 10) continue;
    const top = chainrings[usual.rings].length - 1;
    const parts = roadParts({ groupset: id, ...usual });
    // From a stop: the legs push as hard as they can
    const drive = new RoadDrive();
    drive.configure(geometry, parts, top, 0);
    const [ring, cog] = [parts.chainrings[top].teeth, parts.cassette[0].teeth];
    // Teeth which passed on the chainring, but not on the cog
    const lead = () =>
      (drive.pose.crank * ring - drive.pose.sprocket * cog) / (2 * Math.PI);
    let last = lead();
    let skipped = 0;
    for (let t = 0; t < 3; t += FRAME) {
      drive.step(FRAME, 60);
      const now = lead();
      // The angles are wrapped by whole turns
      if (Math.abs(now - last) < 5) skipped += now - last;
      last = now;
    }
    assert.ok(Math.abs(skipped) < 0.6, `${id}: ${skipped} teeth`);
  }
});

test("goes through all the gears of every groupset", () => {
  for (const { id } of RIDDEN) {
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
      ride(drive, 6);
      assert.equal(drive.shifting, false, `${id} ${ring} ${cog}`);
      assert.equal(drive.slack, 0, `${id} ${ring} ${cog}: ${drive.slack}`);
    }
  }
});

test("the chain stays tight when a tooth catches it next to the pulley", () => {
  const parts = roadParts({
    groupset: "campagnolo-ekar",
    rings: 1,
    cassette: "10-44",
  });
  const drive = new RoadDrive();
  const last = parts.cassette.length - 1;
  drive.configure(geometry, parts, 0, last - 1);
  drive.launch(80);
  drive.configure(geometry, parts, 0, last);
  for (let t = 0; t < 4; t += FRAME) {
    ride(drive, FRAME / 2);
    assert.ok(Math.abs(drive.slack) < 0.1, `${t}: ${drive.slack}`);
  }
});

test("the rear derailleur stays below the chainstay", () => {
  const { bb } = geometry;
  const length = Math.hypot(bb.x, bb.y);
  const outlines: Partial<Record<RearModel, Outline>> = {
    shimano: SHAPES.shimano.knuckle as Outline,
    classic: SHAPES.dura.knuckle as Outline,
    sram: SHAPES.sram.knuckle as Outline,
    red: SHAPES.sram.knuckle as Outline,
    xplr: SHAPES.xplr.knuckle as Outline,
    "record-12": SHAPES.record12.knuckle as Outline,
    "record-13": SHAPES.record13.knuckle as Outline,
    ekar: SHAPES.ekar.knuckle as Outline,
  };
  for (const { id, usual, cassettes } of GROUPSETS) {
    const model = roadParts({ groupset: id, ...usual }).derailleur;
    const outline = outlines[model];
    if (!outline) continue;
    for (const cassette of Object.keys(cassettes)) {
      const parts = roadParts({ groupset: id, rings: usual.rings, cassette });
      const drive = new RoadDrive();
      // On the smallest cog, its moving body is the highest
      drive.configure(geometry, parts, 0, 0);
      const { tilt, scale } = drive.mechanism;
      const { axle } = drive.rear;
      const size = knuckleSize(model, scale);
      for (const [x, y] of outline) {
        const p = turn({ x: x * size, y: y * size }, tilt);
        const [px, py] = [axle.x + p.x, axle.y + p.y];
        const below = (bb.y * px - bb.x * py) / length;
        // 18 mm: the deepest chainstay, of the carbon frames
        assert.ok(below > 18, `${id} ${cassette}: ${below}`);
      }
    }
  }
});

test("the guide pulley follows the cassette", () => {
  for (const { id, usual, cassettes } of GROUPSETS) {
    for (const cassette of Object.keys(cassettes)) {
      const parts = roadParts({ groupset: id, rings: usual.rings, cassette });
      const last = parts.cassette.length - 1;
      parts.chainrings.forEach((_, ring) =>
        parts.cassette.forEach(({ teeth }, cog) => {
          const drive = new RoadDrive();
          drive.configure(geometry, parts, ring, cog);
          const { x, y } = drive.rear.guide;
          const radii = pitchRadius(teeth) + pitchRadius(parts.pulleyTeeth[0]);
          // 3.6 mm: height of a tooth above the pins
          const gap = Math.hypot(x, y) - radii - 2 * 3.6;
          const name = `${id} ${cassette}, ${ring} ${teeth}: ${gap}`;
          assert.ok(gap > 0.5 && gap < 43, name);
          // The B screw is set on the smallest chainring and the biggest cog
          if (!ring && cog === last) {
            assert.ok(gap > parts.cogGap - 1, name);
            // Further from a small cassette, when the chainstay stops the screw:
            // the gap of SRAM is published
            const more =
              teeth === parts.maxCog ? 1 : parts.style === "sram" ? 3 : 11;
            assert.ok(gap < parts.cogGap + more, name);
          }
        }),
      );
    }
  }
});

test("the rollers stay on the teeth", () => {
  const { drive, parts } = createDrive();
  ride(drive, 1);
  const radius = PITCH / (2 * Math.sin(Math.PI / 17));
  const { pins, sprocket } = drive.pose;
  const cog = drive.cassette.sprockets[5];
  assert.equal(cog.teeth, 17);
  let seated = 0;
  for (let i = 0; i < pins.length; i += 3) {
    if (Math.abs(pins[i + 2] - parts.cassette[5].z) > 0.1) continue;
    if (Math.abs(Math.hypot(pins[i], pins[i + 1]) - radius) > 0.2) continue;
    const angle = Math.atan2(pins[i + 1], pins[i]) - sprocket - cog.offset;
    const tooth = (angle * 17) / (2 * Math.PI);
    // The roller has some play between two teeth
    assert.ok(Math.abs(tooth - Math.round(tooth)) < 0.04, String(tooth));
    seated++;
  }
  assert.ok(seated >= 6, String(seated));
});

test("the chain is on two cogs during a shift, and waits for the pedals", () => {
  const { drive, parts } = createDrive();
  for (let i = 0; i < 100; i++) drive.step(0.02, 0);
  drive.configure(geometry, parts, 1, 6);
  // Without pedaling, the derailleur pushes the chain but it does not climb
  for (let i = 0; i < 100; i++) drive.step(0.01, 0);
  assert.equal(drive.cassette.newest, 5);
  let both = 0;
  for (let i = 0; i < 480; i++) {
    drive.step(FRAME, 80);
    if (drive.cassette.shifting) both++;
  }
  assert.ok(both > 10, String(both));
  assert.equal(drive.cassette.newest, 6);
});

test("the rear derailleur shifts several cogs in a row", () => {
  for (const [from, to, most] of [
    [3, 6, 1.2],
    [6, 3, 1.6],
    [2, 7, 1.6],
    [7, 2, 2.4],
  ]) {
    const { drive, parts } = createDrive("shimano-105", 1, from);
    ride(drive, 0.5, 90);
    drive.configure(geometry, parts, 1, to);
    const seen = new Set<number>();
    let time = 0;
    while (drive.cassette.newest !== to && time < 5) {
      ride(drive, FRAME / 2, 90);
      seen.add(drive.cassette.newest);
      time += FRAME;
    }
    assert.ok(time < most, `${from} to ${to}: ${time} s`);
    // It cannot skip a cog without going through its teeth
    assert.equal(seen.size, Math.abs(to - from) + 1, [...seen].join());
    ride(drive, 1, 90);
    assert.equal(drive.shifting, false);
    assert.equal(drive.slack, 0);
  }
});

test("sweeps the whole cassette without breaking the chain", () => {
  for (const { id } of RIDDEN) {
    for (const start of SLOW ? [0.1, 0.2, 0.3] : [0.2]) {
      const { drive, parts } = createDrive(id, 0, 0);
      const last = parts.cassette.length - 1;
      ride(drive, start, 90);
      for (const cog of [last, 0]) {
        drive.configure(geometry, parts, 0, cog);
        ride(drive, 8, 90);
        assert.equal(drive.shifting, false, `${id} ${cog}`);
        assert.equal(drive.slack, 0, `${id} ${cog}`);
      }
    }
  }
});

test("coasts, and pedals backwards without turning the wheel", () => {
  const { drive } = createDrive();
  const speed = drive.pose.wheelSpeed;
  ride(drive, 1, -40);
  assert.ok(drive.crankSpeed < 0);
  assert.ok(drive.pose.wheelSpeed > 0.9 * speed);
});

test("a shift does not shake the wheel, nor throws the chain sideways", () => {
  const { drive, parts } = createDrive();
  const dt = 1 / 2000;
  for (const [ring, cog] of [
    [1, 6],
    [1, 5],
    [0, 5],
    [1, 5],
  ]) {
    drive.configure(geometry, parts, ring, cog);
    for (let t = 0; t < 2; t += dt) {
      const { pose } = drive;
      const wheel = pose.wheel;
      const pins = pose.pins.slice();
      drive.step(dt, 80);
      const turned = (wheel - pose.wheel) / dt / pose.wheelSpeed;
      // A frame may be a third of a substep off, when one was cut in two
      assert.ok(turned > 0.6 && turned < 1.4, String(turned));
      for (let i = 2; i < pins.length; i += 3) {
        const d = Math.abs(pose.pins[i] - pins[i]);
        // The free links whip sideways, at some m/s
        assert.ok(d < 2, `a pin goes ${d} mm sideways`);
      }
    }
    assert.equal(drive.shifting, false);
  }
});

test("the chain does not go through the big chainring", () => {
  const { drive, parts } = createDrive("shimano-105", 0, 0);
  const [, big] = parts.chainrings;
  assert.ok(drive.rubbing);
  const { pins } = drive.pose;
  const { bb } = geometry;
  for (let i = 0; i < pins.length; i += 3) {
    if (Math.hypot(pins[i] - bb.x, pins[i + 1] - bb.y) > 98) continue;
    assert.ok(pins[i + 2] + parts.chain.width / 2 < big.z - 0.7);
  }
});
