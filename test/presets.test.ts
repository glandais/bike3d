import assert from "node:assert/strict";
import { test } from "node:test";
import { computeGeometry } from "../src/geometry.ts";
import { GROUPSETS } from "../src/groupsets.ts";
import { PRESETS, fitChain } from "../src/presets.ts";

/** Published wheelbase and head tube, in mm */
const PUBLISHED: Record<string, [number, number]> = {
  "Look 875 Madison RS": [972.6, 126],
  "Specialized Langster": [971, 130],
  "Cinelli Tipo Pista": [969, 150],
  "All-City Big Block": [974, 150],
  "Surly Steamroller": [978.6, 136],
  "Specialized Tarmac SL8": [978, 137],
  "Specialized Venge": [978, 133],
  "Merida Scultura Endurance": [1001, 177],
  "BMC Teammachine SLR": [989, 145],
  "Surly Pacer": [999, 136],
};

test("the presets have the dimensions of the real bikes", () => {
  for (const { name, params } of PRESETS) {
    const g = computeGeometry(params);
    const [wheelbase, headTube] = PUBLISHED[name];
    assert.ok(Math.abs(g.wheelbase - wheelbase) < 1, `${name} ${g.wheelbase}`);
    assert.ok(
      Math.abs(g.headTubeLength - headTube) < 1.5,
      `${name} ${g.headTubeLength}`,
    );
  }
});

test("the chain of the track presets fits their track ends", () => {
  for (const { name, params, chainring, sprocket } of PRESETS) {
    if (!chainring || !sprocket) continue;
    const { links, chainstay } = fitChain(
      chainring,
      sprocket,
      params.chainStay,
    );
    assert.equal(links % 2, 0);
    assert.ok(
      Math.abs(chainstay - params.chainStay) < 7,
      `${name} ${chainstay}`,
    );
  }
});

test("the chain puts the wheel inside of the known track ends", () => {
  for (const { name, chainring, sprocket, slot } of PRESETS) {
    if (!slot) continue;
    const middle = (slot.min + slot.max) / 2;
    const { chainstay } = fitChain(chainring!, sprocket!, middle);
    assert.ok(chainstay >= slot.min && chainstay <= slot.max, name);
  }
});

test("the drivetrains of the road presets exist", () => {
  for (const { name, style, drivetrain } of PRESETS) {
    if (style !== "road") continue;
    const groupset = GROUPSETS.find((g) => g.id === drivetrain?.groupset);
    assert.ok(groupset?.chainrings[drivetrain!.rings], name);
    assert.ok(groupset?.cassettes[drivetrain!.cassette], name);
  }
});
