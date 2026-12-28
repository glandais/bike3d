import assert from "node:assert/strict";
import { test } from "node:test";
import {
  computeGeometry,
  DEFAULT_PARAMS,
  type BikeGeometry,
  type GeometryParams,
} from "../src/geometry.ts";
import type { Explanation } from "../src/i18n/en.ts";
import { en } from "../src/i18n/en.ts";
import { fr } from "../src/i18n/fr.ts";

/** Change of a value when a dimension grows by the step */
function effect(
  key: keyof GeometryParams,
  step: number,
  value: (g: BikeGeometry) => number,
): number[] {
  return Object.values(DEFAULT_PARAMS).map(
    (params) =>
      value(computeGeometry({ ...params, [key]: params[key] + step })) -
      value(computeGeometry(params)),
  );
}

test("the bike does what the help of its dimensions tells", () => {
  const trail = (g: BikeGeometry) => g.trail;
  const wheelbase = (g: BikeGeometry) => g.wheelbase;
  const headTube = (g: BikeGeometry) => g.headTubeLength;
  for (const change of effect("headtubeAngle", 1, trail)) {
    assert.ok(Math.abs(change + 6) < 1, `${change}`);
  }
  for (const change of effect("forkOffset", 1, trail)) {
    assert.ok(Math.abs(change + 1) < 0.1, `${change}`);
  }
  const all = (changes: number[], sign: number) =>
    assert.ok(changes.every((v) => Math.sign(v) === sign));
  all(effect("headtubeAngle", 1, wheelbase), -1);
  all(effect("chainStay", 5, wheelbase), 1);
  all(effect("reach", 5, wheelbase), 1);
  all(effect("forkOffset", 5, wheelbase), 1);
  all(effect("tireWidth", 5, trail), 1);
  all(effect("forkLength", 5, headTube), -1);
  all(effect("lowerHeadset", 5, headTube), -1);
  // Neither the fork length nor the headset change the handling here
  for (const key of ["forkLength", "lowerHeadset"] as const) {
    assert.ok(effect(key, 5, trail).every((v) => Math.abs(v) < 1e-9));
    assert.ok(effect(key, 5, wheelbase).every((v) => Math.abs(v) < 1e-9));
  }
});

test("every explanation is translated", () => {
  const compare = (a: object, b: object, path: string): void => {
    assert.deepEqual(Object.keys(a), Object.keys(b), path);
    for (const [key, text] of Object.entries(a)) {
      const other = (b as Record<string, unknown>)[key];
      if (typeof text === "object") compare(text, other as object, key);
      // A range of numbers may be the same
      else if (key !== "usual") assert.notEqual(text, other, path);
    }
  };
  compare(en.about, fr.about, "about");
  const dimensions: Record<string, Explanation> = fr.about.dimensions;
  assert.ok(Object.values(dimensions).every(({ more, less }) => more && less));
});
