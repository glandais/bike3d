import assert from "node:assert/strict";
import { test } from "node:test";
import { filmType } from "../src/view/film.ts";
import {
  FORMATS,
  around,
  frameIn,
  imageSize,
  type Format,
} from "../src/view/frame.ts";

const formats = Object.keys(FORMATS) as Format[];

test("the frame has its format, between what is over the scene", () => {
  const insets = { left: 0, right: 0, top: 52, bottom: 120 };
  for (const page of [
    { width: 1600, height: 900 },
    { width: 390, height: 844 },
  ]) {
    for (const format of formats) {
      const frame = frameIn(page, insets, format);
      const [w, h] = FORMATS[format];
      assert.ok(Math.abs(frame.width / frame.height - w / h) < 1e-9);
      const free = around(page, frame);
      assert.ok(free.left > 0 && free.top > insets.top, format);
      assert.ok(free.right > 0 && free.bottom > insets.bottom, format);
      assert.ok(Math.abs(free.left - free.right) < 1e-9);
    }
  }
});

test("a page without any room still has a frame", () => {
  const insets = { left: 0, right: 0, top: 90, bottom: 90 };
  const { width, height } = frameIn({ width: 300, height: 150 }, insets, "1:1");
  assert.ok(width > 0 && height > 0);
});

test("the files have the usual sizes, with even sides", () => {
  assert.deepEqual(imageSize("16:9", 2160), { width: 3840, height: 2160 });
  assert.deepEqual(imageSize("9:16", 1080), { width: 1080, height: 1920 });
  assert.deepEqual(imageSize("4:5", 1080), { width: 1080, height: 1350 });
  for (const format of formats) {
    for (const short of [720, 1080, 1440, 2160]) {
      const { width, height } = imageSize(format, short);
      assert.equal(Math.min(width, height), short);
      assert.ok(width % 2 === 0 && height % 2 === 0);
    }
  }
});

test("films in mp4 when the browser can", () => {
  assert.match(filmType(() => true)!, /^video\/mp4/);
  assert.match(filmType((type) => type.includes("webm"))!, /^video\/webm/);
  assert.equal(
    filmType(() => false),
    null,
  );
});
