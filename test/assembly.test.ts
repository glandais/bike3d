import assert from "node:assert/strict";
import { test } from "node:test";
import type { Bike, BikeSpec, PartName } from "../src/bike/bike.ts";
import type { Skins } from "../src/bike/skins.ts";
import { computeGeometry } from "../src/geometry.ts";
import { createState } from "../src/state.ts";
import { Assembly } from "../src/view/assembly.ts";

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Its answers are given by the test */
class FakeWorker {
  static all: FakeWorker[] = [];
  onmessage: ((event: { data: Skins }) => void) | null = null;
  jobs = 0;
  terminated = false;
  constructor() {
    FakeWorker.all.push(this);
  }
  postMessage(): void {
    this.jobs++;
  }
  terminate(): void {
    this.terminated = true;
  }
}

Object.assign(globalThis, {
  Worker: FakeWorker,
  requestAnimationFrame: (run: () => void) => setTimeout(run, 1),
});

const state = createState("road");

const specOf = (
  stack: number,
  { paint = "#000000", model = "custom", crankLength = 170 } = {},
): BikeSpec => {
  const params = { ...state.bikes.road.params, stack, crankLength };
  return {
    style: "road",
    model,
    params,
    geometry: computeGeometry(params),
    paint,
  } as BikeSpec;
};

/** A bike with a slow frame and a fast crankset, and what was done with it */
function setup(shown: BikeSpec | null = specOf(500)) {
  FakeWorker.all = [];
  const built: string[] = [];
  const seen: BikeSpec[] = [];
  const ready = new Map<string, string>();
  const keys = (spec: BikeSpec): [PartName, string][] => [
    ["frame", `${spec.model} ${spec.params.stack}`],
    ["crankset", `${spec.params.crankLength}`],
  ];
  const bike = {
    shown,
    parts: (spec: BikeSpec) =>
      keys(spec).map(([name, key]) => ({
        name,
        missing: () => ready.get(name) !== key,
        prepare: () => {
          if (key === "fails 1") throw new Error("expected by the test");
          ready.set(name, key);
          built.push(`${name} ${key}`);
        },
      })),
  };
  if (shown) for (const [name, key] of keys(shown)) ready.set(name, key);
  const assembly = new Assembly(bike as unknown as Bike, async (spec) => {
    bike.shown = spec;
    seen.push(spec);
  });
  const answer = () =>
    FakeWorker.all.at(-1)!.onmessage!({ data: {} as unknown as Skins });
  const idle = async () => {
    while (assembly.busy) await sleep(5);
  };
  return { assembly, built, seen, answer, idle };
}

test("a slider which moves builds its last value only", async () => {
  const { assembly, built, seen, answer, idle } = setup();
  for (let stack = 510; stack <= 560; stack += 10) {
    assembly.request(specOf(stack));
    await sleep(20);
  }
  assert.deepEqual(built, []);
  await sleep(250);
  answer();
  await idle();
  assert.deepEqual(built, ["frame custom 560"]);
  assert.equal(seen.length, 1);
  assert.equal(FakeWorker.all.length, 1);
  assert.equal(FakeWorker.all[0].jobs, 1);
});

test("another bike stops the surfaces of the previous one", async () => {
  const { assembly, built, seen, answer, idle } = setup();
  assembly.request(specOf(510));
  await sleep(250);
  assert.equal(FakeWorker.all[0].jobs, 1);
  assembly.request(specOf(600, { model: "venge" }));
  await sleep(250);
  assert.equal(FakeWorker.all[0].terminated, true);
  assert.equal(FakeWorker.all.length, 2);
  answer();
  await idle();
  assert.deepEqual(built, ["frame venge 600"]);
  assert.equal(seen.length, 1);
});

test("the paint does not start the surfaces again", async () => {
  const { assembly, built, seen, answer, idle } = setup();
  assembly.request(specOf(510));
  await sleep(250);
  assembly.request(specOf(510, { paint: "#ffffff" }));
  await sleep(50);
  answer();
  await idle();
  assert.deepEqual(built, ["frame custom 510"]);
  assert.equal(FakeWorker.all.length, 1);
  assert.equal(FakeWorker.all[0].jobs, 1);
  assert.equal(seen.at(-1)!.paint, "#ffffff");
});

test("a light part follows the slider, and the first bike does not wait", async () => {
  const { assembly, seen, idle } = setup();
  for (let i = 0; i < 10; i++) {
    assembly.request(specOf(500, { crankLength: 160 + i }));
    await sleep(10);
  }
  assert.ok(seen.length > 1);
  await idle();
  assert.equal(seen.at(-1)!.params.crankLength, 169);

  const first = setup(null);
  first.assembly.request(specOf(500));
  assert.equal(FakeWorker.all[0].jobs, 1);
  await sleep(50);
  first.answer();
  await first.idle();
  assert.equal(first.seen.length, 1);
});

test("a bike which fails does not prevent the next one", async (context) => {
  const errors = context.mock.method(console, "error", () => {});
  const { assembly, seen, answer, idle } = setup();
  assembly.request(specOf(1, { model: "fails" }));
  await sleep(250);
  answer();
  await idle();
  assert.equal(errors.mock.callCount(), 1);
  assembly.request(specOf(520));
  await sleep(250);
  answer();
  await idle();
  assert.equal(seen.at(-1)!.params.stack, 520);
});
