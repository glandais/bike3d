import assert from "node:assert/strict";
import { test } from "node:test";
import { cockpitLimits, usualCockpit } from "../src/cockpit.ts";
import {
  GROUPSETS,
  cassettesOf,
  familyOf,
  findGroupset,
  fitsDerailleur,
  maxCogOf,
  roadParts,
} from "../src/groupsets.ts";
import {
  CATALOGUE,
  FRAMES,
  barKind,
  misfit,
  mountFrame,
  mountPart,
  mountedParts,
  ownParts,
  partsFor,
  type Fitted,
  type PartSlot,
} from "../src/parts.ts";
import { MODELS } from "../src/share/share.ts";
import type { BikeStyle } from "../src/geometry.ts";
import type { BikeModel } from "../src/state.ts";

const STYLES: BikeStyle[] = ["track", "road"];
const SLOTS = Object.keys(CATALOGUE) as PartSlot[];
const FRAMESETS = STYLES.flatMap((style) =>
  MODELS[style].map((model) => ({ style, model })),
);

const bikeOf = (style: BikeStyle, model: BikeModel): Fitted => ({
  model,
  cockpit: usualCockpit(style, model),
  parts: {},
});

const fitting = <S extends PartSlot>(
  slot: S,
  style: BikeStyle,
  model: BikeModel,
) =>
  partsFor(slot, style, model).filter(
    (name) => misfit(slot, name, style, model) === null,
  );

test("the parts of a frame fit it, and come first", () => {
  for (const { style, model } of FRAMESETS) {
    const own = ownParts(style, model);
    for (const slot of SLOTS) {
      assert.equal(misfit(slot, own[slot], style, model), null, model);
      const all = partsFor(slot, style, model);
      assert.equal(all[0], own[slot]);
      assert.equal(new Set(all).size, all.length);
    }
  }
});

test("a bar never leaves a bike without its brakes or its shifters", () => {
  for (const { style, model } of FRAMESETS) {
    const { brakes } = FRAMES[model === "custom" ? style : model];
    const bars = fitting("bar", style, model);
    if (brakes !== "none") {
      for (const bare of ["track", "look-875", "langster"] as const) {
        assert.ok(!bars.includes(bare), `${bare} on ${model}`);
      }
    }
    if (style === "road") assert.ok(!bars.includes("big-block"));
    if (style === "track" && brakes === "rim") {
      assert.ok(!bars.includes("flat"));
    }
  }
  assert.equal(
    misfit("wheels", "carbon", "track", "big-block"),
    "noBrakeTrack",
  );
});

test("a part which is put is on the bike, and leaves the others", () => {
  for (const { style, model } of FRAMESETS) {
    for (const slot of SLOTS) {
      for (const name of fitting(slot, style, model)) {
        const bike = bikeOf(style, model);
        const before = mountedParts(style, bike);
        mountPart(style, bike, slot, name);
        const after = mountedParts(style, bike);
        assert.deepEqual(after, { ...before, [slot]: name });
        assert.equal(barKind(after.bar), bike.cockpit.kind);
        const limits = cockpitLimits(style, model, bike.cockpit);
        for (const key of ["barWidth", "barReach", "barFlare"] as const) {
          const [min, max] = limits[key];
          const size = bike.cockpit[key];
          assert.ok(size >= min && size <= max, `${model} ${name} ${key}`);
        }
        mountPart(style, bike, slot, before[slot]);
        assert.deepEqual(bike.parts, {});
      }
    }
  }
});

test("another frame keeps the parts which fit, and tells the others", () => {
  for (const from of FRAMESETS) {
    for (const { style, model } of FRAMESETS) {
      if (style !== from.style) continue;
      const bike = bikeOf(style, from.model);
      const before = mountedParts(style, bike);
      const replaced = mountFrame(style, bike, model);
      const after = mountedParts(style, bike);
      assert.equal(bike.model, model);
      for (const slot of SLOTS) {
        assert.equal(misfit(slot, after[slot], style, model), null);
        const same = after[slot] === before[slot];
        if (!replaced.includes(slot)) assert.ok(same, `${model} ${slot}`);
      }
      const limits = cockpitLimits(style, model, bike.cockpit);
      for (const key of Object.keys(limits) as (keyof typeof limits)[]) {
        const [min, max] = limits[key];
        const size = bike.cockpit[key];
        assert.ok(size >= min && size <= max, `${from.model} ${model} ${key}`);
      }
    }
  }
});

test("only the groupsets of a family share their parts", () => {
  for (const groupset of GROUPSETS) {
    const family = familyOf(groupset.id);
    assert.ok(family.includes(groupset));
    for (const other of family) {
      assert.equal(other.control, groupset.control);
      assert.equal(other.family, groupset.family);
    }
    // A cassette of the groupset always fits its own derailleur
    for (const teeth of Object.values(groupset.cassettes)) {
      assert.ok(fitsDerailleur({ groupset: groupset.id }, teeth));
    }
  }
  const [small, big] = familyOf("shimano-105")
    .toSorted((a, b) => maxCogOf(a) - maxCogOf(b))
    .filter((_, i, all) => i === 0 || i === all.length - 1);
  const widest = cassettesOf(small.id).at(-1)![1];
  const fits = fitsDerailleur(
    { groupset: big.id, derailleur: small.id },
    widest,
  );
  assert.equal(fits, widest.at(-1)! <= maxCogOf(small));
});

test("a mixed drivetrain takes each part where it comes from", () => {
  const id = "shimano-105";
  const other = familyOf(id).find((g) => g.id !== id)!;
  const { rings, cassette } = findGroupset(id).usual;
  const own = roadParts({ groupset: id, rings, cassette });
  const mixed = roadParts({
    groupset: id,
    rings: other.usual.rings,
    cassette,
    crankset: other.id,
  });
  assert.deepEqual(
    mixed.chainrings.map(({ teeth }) => teeth),
    other.chainrings[other.usual.rings],
  );
  assert.equal(mixed.cassette.length, own.cassette.length);
  assert.equal(mixed.control, own.control);
});
