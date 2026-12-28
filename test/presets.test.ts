import assert from "node:assert/strict";
import { test } from "node:test";
import { computeGeometry } from "../src/geometry.ts";
import { GROUPSETS, roadParts } from "../src/groupsets.ts";
import {
  PRESETS,
  fitChain,
  startState,
  tightChainstay,
  tightenChain,
} from "../src/presets.ts";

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

test("the Tarmac SL8 and the Venge are shown in 54 × 12", () => {
  const expected = {
    "Specialized Tarmac SL8": ["sram-red", [41, 54], "10-28"],
    "Specialized Venge": ["shimano-dura-ace", [40, 54], "11-28"],
  };
  for (const [name, drivetrain] of Object.entries(expected)) {
    const preset = PRESETS.find((p) => p.name === name);
    const { road } = startState("road", preset);
    const { chainrings, cassette } = roadParts(road);
    const rings = chainrings.map(({ teeth }) => teeth);
    assert.deepEqual([road.groupset, rings, road.cassette], drivetrain);
    assert.equal(rings[road.ring], 54);
    assert.equal(cassette[road.cog].teeth, 12);
  }
});

const GEAR = { chainring: 48, sprocket: 17, links: 98, wear: 0 };
const tightAt = (links: number, wear = 0) =>
  tightChainstay(GEAR.chainring, GEAR.sprocket, links, wear)!;

test("a chain which can be tight is kept", () => {
  const chainstay = tightAt(98);
  // Another chain would be tight right where the wheel is
  const slot = { min: tightAt(96) - 1, max: chainstay + 1 };
  assert.deepEqual(tightenChain(GEAR, slot, tightAt(96)), {
    links: 98,
    chainstay,
  });
  const odd = { ...GEAR, links: 97 };
  assert.equal(tightenChain(odd, slot, slot.min)?.links, 97);
});

test("a chain which cannot be tight gets other links", () => {
  const slot = { min: tightAt(96) - 1, max: tightAt(98) + 1 };
  for (const links of [80, 90, 101, 130]) {
    const gear = { ...GEAR, links };
    assert.equal(tightenChain(gear, slot, slot.min)?.links, 96);
    assert.equal(tightenChain(gear, slot, slot.max)?.links, 98);
  }
});

test("a worn chain is tightened at its own length", () => {
  const chainstay = tightAt(96, 0.01);
  assert.ok(chainstay > tightAt(96) + 1);
  const slot = { min: chainstay - 1, max: chainstay + 1 };
  const worn = { ...GEAR, links: 110, wear: 0.01 };
  assert.deepEqual(tightenChain(worn, slot, slot.min), {
    links: 96,
    chainstay,
  });
});

test("a half link is only for track ends too short for an even chain", () => {
  const middle = tightAt(97);
  const short = { min: middle - 2, max: middle + 2 };
  assert.equal(tightenChain(GEAR, short, middle)?.links, 97);
  const none = { min: middle + 2, max: middle + 4 };
  assert.equal(tightenChain(GEAR, none, middle + 3), null);
});
