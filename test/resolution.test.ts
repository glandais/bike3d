import assert from "node:assert/strict";
import { test } from "node:test";
import { Resolution } from "../src/view/resolution.ts";

const FRAME = 1000 / 60;

/** Draws for some time on a device which needs cost ms for the finest image */
function draw(resolution: Resolution, seconds: number, cost: number): number {
  let time = 0;
  let images = 0;
  while (time < seconds * 1000) {
    const needed = cost * resolution.level.scale ** 2;
    const dt = Math.max(1, Math.ceil(needed / FRAME)) * FRAME;
    resolution.add(dt);
    time += dt;
    images++;
  }
  return images / seconds;
}

test("a fast device draws all the pixels", () => {
  const resolution = new Resolution();
  assert.ok(draw(resolution, 20, 10) > 59);
  assert.equal(resolution.level.scale, 1);
});

test("a slow device draws fewer pixels, 60 times per second", () => {
  const resolution = new Resolution();
  draw(resolution, 5, 40);
  assert.ok(resolution.level.scale < 0.65);
  assert.ok(draw(resolution, 60, 40) > 57);
});

test("the finer image comes back, and is tried less and less", () => {
  const resolution = new Resolution();
  draw(resolution, 5, 60);
  assert.equal(resolution.level.scale, 0.5);
  draw(resolution, 60, 10);
  assert.equal(resolution.level.scale, 1);
  draw(resolution, 200, 20);
  assert.ok(draw(resolution, 60, 20) > 59);
});

test("a pause is not a slow image", () => {
  const resolution = new Resolution();
  for (let i = 0; i < 200; i++) resolution.add(i % 3 ? FRAME : 400);
  assert.equal(resolution.level.scale, 1);
});
