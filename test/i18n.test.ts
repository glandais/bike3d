import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { afterEach, test } from "node:test";
import {
  computeGeometry,
  geometryWarnings,
  ROAD_PARAMS,
} from "../src/geometry.ts";
import {
  decimal,
  isLanguage,
  onLanguage,
  preferredLanguage,
  setLanguage,
  t,
} from "../src/i18n/i18n.ts";
import { textAt } from "../src/ui/texts.ts";

afterEach(() => setLanguage("en"));

test("takes the first known language of the browser", () => {
  assert.equal(preferredLanguage(["fr-CA", "en"]), "fr");
  assert.equal(preferredLanguage(["FR"]), "fr");
  assert.equal(preferredLanguage(["de-DE", "fr", "en"]), "fr");
  assert.equal(preferredLanguage(["en-GB", "fr"]), "en");
  assert.equal(preferredLanguage(["de"]), "en");
  assert.equal(preferredLanguage([]), "en");
});

test("refuses what is not a language", () => {
  for (const code of [null, "", "de", "toString"]) {
    assert.equal(isLanguage(code), false);
  }
});

test("the texts and the numbers follow the language", () => {
  const seen: string[] = [];
  onLanguage(() => seen.push(t.road));
  assert.equal(decimal(2.5, 2), "2.50");
  setLanguage("fr");
  assert.equal(decimal(2.5, 2), "2,50");
  assert.equal(decimal(401.37), "401,37");
  assert.deepEqual(seen, ["Road", "Route"]);
  const params = { ...ROAD_PARAMS, forkLength: 300 };
  const warnings = geometryWarnings(params, computeGeometry(params));
  assert.match(warnings.join(), /Fourche trop courte/);
});

test("the texts of the page exist, and are in English before the script", () => {
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  const tags = [
    ...html.matchAll(/<\w+([^>]*\sdata-(?:text|title|label)=[^>]*)>([^<]*)/g),
  ];
  assert.ok(tags.length > 20);
  for (const [, attributes, content] of tags) {
    const read = (name: string) =>
      attributes.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1];
    for (const [path, shown] of [
      [read("data-text"), content.trim()],
      [read("data-title"), read("title")],
      [read("data-label"), read("aria-label")],
    ]) {
      if (path) assert.equal(textAt(path), shown, path);
    }
  }
});
