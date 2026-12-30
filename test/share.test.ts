import assert from "node:assert/strict";
import { test } from "node:test";
import {
  changeKind,
  cockpitLimits,
  cockpitRules,
  type CockpitSize,
} from "../src/cockpit.ts";
import { createFinderState } from "../src/finder/wishes.ts";
import {
  GROUPSETS,
  cassettesOf,
  familyOf,
  fitsDerailleur,
  roadParts,
} from "../src/groupsets.ts";
import {
  CATALOGUE,
  misfit,
  mountPart,
  mountedParts,
  partsFor,
  type PartSlot,
} from "../src/parts.ts";
import {
  PRESETS,
  defaultState,
  putPreset,
  startState,
} from "../src/presets.ts";
import { HANDS } from "../src/rider.ts";
import { fromText, toText } from "../src/share/code.ts";
import { decode, encode, MODELS, type Shared } from "../src/share/share.ts";
import { createState } from "../src/state.ts";

const shared = (changes: Partial<Shared> = {}): Shared => ({
  state: defaultState(),
  view: "bike",
  finder: createFinderState(),
  ...changes,
});

const withPreset = (name: string) => {
  const preset = PRESETS.find((p) => p.name === name)!;
  const state = defaultState(preset.style);
  putPreset(state, preset);
  return state;
};

/** The custom track bike; the road bike is the default one */
const customTrack = () => ({
  ...createState(),
  bikes: { ...defaultState().bikes, track: createState().bikes.track },
  road: defaultState().road,
});

/** Always the same numbers, from 0 to 1 */
function generator(seed: number): () => number {
  let x = seed;
  return () => {
    x = (Math.imul(x, 1103515245) + 12345) >>> 0;
    return (x >>> 8) / 2 ** 24;
  };
}

/** Everything is changed with this probability, on the grid of the sliders */
function randomState(seed: number, probability: number): Shared {
  const random = generator(seed);
  const slide = (min: number, max: number, step = 1) => {
    const count = Math.round((max - min) / step) + 1;
    return Math.round((min + Math.floor(random() * count) * step) * 100) / 100;
  };
  const maybe = (change: () => void) => {
    if (random() < probability) change();
  };
  const style = random() < 0.5 ? "track" : "road";
  const presets = PRESETS.filter((p) => p.style === style);
  const preset = presets[slide(-3, presets.length - 1)];
  const state = startState(style, preset);
  for (const style of ["track", "road"] as const) {
    const bike = state.bikes[style];
    const { params } = bike;
    const geometry = (change: () => void) =>
      maybe(() => {
        change();
        bike.preset = "";
      });
    geometry(() => (params.stack = slide(450, 650)));
    geometry(() => (params.reach = slide(300, 450)));
    geometry(() => (params.bbDrop = slide(0, 100)));
    geometry(() => (params.seattubeCT = slide(350, 750)));
    geometry(() => (params.seattubeAngle = slide(65, 90, 0.1)));
    geometry(() => (params.headtubeAngle = slide(65, 90, 0.1)));
    geometry(() => (params.forkLength = slide(300, 500)));
    geometry(() => (params.forkOffset = slide(0, 70)));
    geometry(() => (params.lowerHeadset = slide(0, 20)));
    geometry(() => (params.tireWidth = slide(20, 40)));
    geometry(() => (params.crankLength = slide(155, 185, 2.5)));
    maybe(() => {
      const rgb = Math.floor(random() * 2 ** 24);
      bike.paint = `#${rgb.toString(16).padStart(6, "0")}`;
    });
  }
  for (const style of ["track", "road"] as const) {
    const bike = state.bikes[style];
    const { kinds } = cockpitRules(style, bike.model);
    maybe(() => {
      const kind = kinds[slide(0, kinds.length - 1)];
      bike.cockpit = changeKind(style, bike.model, bike.cockpit, kind);
      bike.preset = "";
    });
    const limits = cockpitLimits(style, bike.model, bike.cockpit);
    for (const key of Object.keys(limits) as CockpitSize[]) {
      const [min, max, step] = limits[key];
      if (min === max) continue;
      maybe(() => {
        bike.cockpit[key] = slide(min, max, step);
        bike.preset = "";
      });
    }
  }
  for (const bike of Object.values(state.bikes)) {
    maybe(() => {
      bike.saddleHeight = slide(500, 950);
      bike.preset = "";
    });
  }
  const { track, road } = state.bikes;
  maybe(() => {
    road.params.chainStay = slide(350, 450);
    road.preset = "";
  });
  maybe(() => {
    const min = slide(350, 448);
    state.slot = { min, max: slide(min + 2, 450) };
    track.params.chainStay = min;
    track.preset = "";
  });
  maybe(() => {
    const { min, max } = state.slot;
    track.params.chainStay = slide(min, max, 0.01);
  });
  maybe(() => (state.chainring = slide(28, 70)));
  maybe(() => (state.sprocket = slide(10, 25)));
  maybe(() => (state.links = slide(80, 130)));
  maybe(() => (state.wear = slide(0, 2, 0.05)));
  maybe(() => {
    const { id, chainrings, cassettes } =
      GROUPSETS[slide(0, GROUPSETS.length - 1)];
    const names = Object.keys(cassettes);
    const rings = slide(0, chainrings.length - 1);
    const cassette = names[slide(0, names.length - 1)];
    state.road = {
      groupset: id,
      rings,
      cassette,
      ring: slide(0, chainrings[rings].length - 1),
      cog: slide(0, cassettes[cassette].length - 1),
    };
  });
  for (const style of ["track", "road"] as const) {
    const bike = state.bikes[style];
    for (const slot of Object.keys(CATALOGUE) as PartSlot[]) {
      maybe(() => {
        const all = partsFor(slot, style, bike.model).filter(
          (name) => misfit(slot, name, style, bike.model) === null,
        );
        const { cockpit } = bike;
        mountPart(style, bike, slot, all[slide(0, all.length - 1)]);
        // The sizes were chosen above
        if (cockpit.kind === bike.cockpit.kind) bike.cockpit = cockpit;
        bike.preset = "";
      });
    }
  }
  maybe(() => {
    const { groupset } = state.road;
    const family = familyOf(groupset);
    const crankset = family[slide(0, family.length - 1)];
    const derailleur = family[slide(0, family.length - 1)];
    const cassettes = cassettesOf(groupset).filter(([, teeth]) =>
      fitsDerailleur({ groupset, derailleur: derailleur.id }, teeth),
    );
    const [cassette, teeth] = cassettes[slide(0, cassettes.length - 1)];
    const rings = slide(0, crankset.chainrings.length - 1);
    state.road = {
      groupset,
      ...(crankset.id !== groupset && { crankset: crankset.id }),
      ...(derailleur.id !== groupset && { derailleur: derailleur.id }),
      rings,
      cassette,
      ring: slide(0, crankset.chainrings[rings].length - 1),
      cog: slide(0, teeth.length - 1),
    };
  });
  maybe(() => (state.rpm = slide(-120, 120)));
  maybe(() => (state.timeScale = slide(0, 200, 2)));
  for (const key of ["paused", "frame", "wheels", "debug"] as const) {
    maybe(() => (state[key] = !state[key]));
  }
  maybe(() => (state.byPower = true));
  maybe(() => (state.power = slide(0, 1000, 10)));
  maybe(() => (state.grade = slide(-15, 20, 0.5)));
  maybe(() => (state.autoShift = true));
  maybe(() => (state.rider.shown = true));
  maybe(() => (state.rider.hands = HANDS[slide(0, HANDS.length - 1)]));
  maybe(() => (state.rider.lean = slide(10, 75)));
  maybe(() => (state.rider.height = slide(150, 205)));
  const finder = createFinderState();
  const { wishes } = finder;
  maybe(() => (wishes.ratio = [slide(1.5, 5, 0.1), slide(1.5, 5, 0.1)]));
  maybe(() => (wishes.cog[0] = slide(10, 25)));
  maybe(() => (wishes.chainring[1] = slide(28, 70)));
  maybe(() => (wishes.chainLinks[0] = slide(80, 130)));
  maybe(() => (wishes.wear = slide(0, 2, 0.05)));
  maybe(() => (wishes.count = slide(1, 3)));
  maybe(() => (wishes.halfLink = true));
  maybe(() => (wishes.order = "skids"));
  maybe(() => (finder.open = true));
  const view = random() < probability ? "drivetrain" : "bike";
  return { state, view, finder };
}

test("the default state needs nothing in the link", () => {
  assert.equal(encode(shared()), "");
  assert.deepEqual(decode(""), shared());
});

test("the default bikes are the Look 875 and the Tarmac SL8", () => {
  const { style, bikes } = decode("")!.state;
  assert.equal(style, "track");
  assert.equal(bikes.track.preset, "Look 875 Madison RS");
  assert.equal(bikes.road.preset, "Specialized Tarmac SL8");
});

test("the custom bikes are not taken for the default ones", () => {
  for (const state of [
    customTrack(),
    createState("track"),
    createState("road"),
  ]) {
    const text = encode(shared({ state }));
    assert.notEqual(text, "");
    assert.deepEqual(decode(text), shared({ state }), text);
  }
});

test("a link gives the same state back", () => {
  for (let seed = 1; seed <= 600; seed++) {
    const before = randomState(seed, (seed % 6) / 5);
    const text = encode(before);
    assert.match(text, /^[0-9A-Za-z]*$/);
    assert.deepEqual(decode(text), before, `seed ${seed}: ${text}`);
  }
});

test("the model of a changed preset is in its link", () => {
  for (const preset of PRESETS) {
    const state = startState(preset.style, preset);
    const bike = state.bikes[preset.style];
    assert.ok(MODELS[preset.style].includes(bike.model), preset.name);
    bike.preset = "";
    // Close to other bikes, and far from all of them
    for (const stack of [bike.params.stack + 1, 640]) {
      bike.params.stack = Math.round(stack);
      const link = decode(encode(shared({ state })))!;
      assert.equal(link.state.bikes[preset.style].model, bike.model);
    }
  }
  for (const models of Object.values(MODELS)) assert.ok(models.length <= 8);
});

test("the links are short", () => {
  for (const { name } of PRESETS) {
    const text = encode(shared({ state: withPreset(name) }));
    assert.ok(text.length <= 2, `${name}: ${text}`);
  }
  const longest = (probability: number) =>
    Math.max(
      ...Array.from(
        { length: 100 },
        (_, i) => encode(randomState(i + 1, probability)).length,
      ),
    );
  assert.ok(longest(1) <= 116, `${longest(1)}`);
  // A single part, on a known bike
  const state = withPreset("Surly Pacer");
  const bike = state.bikes.road;
  mountPart("road", bike, "saddle", "tarmac-sl8");
  bike.preset = "";
  const text = encode(shared({ state }));
  assert.ok(text.length <= 14, text);
});

test("the camera is given back, close to where it was", () => {
  const moved = {
    yaw: -200.4,
    pitch: 12.3,
    zoom: 2.51,
    target: [-405.2, 330.7, 42.1] as [number, number, number],
  };
  const { view } = decode(encode(shared({ view: moved })))!;
  assert.ok(typeof view === "object" && typeof view.target === "object");
  assert.equal(view.yaw, 160);
  assert.equal(view.pitch, 12);
  assert.equal(view.zoom, 2.5);
  view.target.forEach((v, i) =>
    assert.ok(Math.abs(v - moved.target[i]) <= 2, `${view.target}`),
  );
  // Written again, it does not move
  assert.deepEqual(decode(encode(shared({ view })))!.view, view);

  const turned = { yaw: 90, pitch: 5, zoom: 0, target: "side" as const };
  const text = encode(shared({ view: turned }));
  assert.deepEqual(decode(text)!.view, turned);
  assert.ok(text.length <= 6, text);
});

test("every zoom of the camera is given back", () => {
  // From 7 m, to 7 cm on a narrow screen
  for (let zoom = -1.45; zoom < 7; zoom += 0.05) {
    const target = [-405.2, 330.7, 42.1] as [number, number, number];
    const near = shared({ view: { yaw: 30, pitch: 7, zoom, target } });
    const { view } = decode(encode(near))!;
    assert.ok(typeof view === "object" && typeof view.target === "object");
    assert.ok(Math.abs(view.zoom - zoom) <= 1 / 32 + 1e-9, `${zoom}`);
    // Half a step when the camera is very close
    const error = Math.max((0.01 * 1180) / 2 ** zoom, 0.125);
    view.target.forEach((v, i) =>
      assert.ok(Math.abs(v - target[i]) <= error, `${zoom}: ${v}`),
    );
    assert.deepEqual(decode(encode(shared({ view })))!.view, view);
  }
});

test("the camera which follows the chain is not written", () => {
  const state = { ...createState(), followPin: true };
  const view = { yaw: 1, pitch: 2, zoom: 3, target: "side" as const };
  assert.equal(encode(shared({ state, view })), encode(shared({ state })));
});

test("a wrong link is refused, or gives a bike which exists", () => {
  for (const text of ["-", "é", "a b", "%20", "z".repeat(300)]) {
    assert.equal(decode(text), null, text);
  }
  const random = generator(7);
  for (let i = 0; i < 3000; i++) {
    const value = BigInt(Math.floor(random() * 2 ** 24)) ** BigInt(1 + (i % 9));
    const found = decode(toText(value));
    if (!found) continue;
    const { road, slot } = found.state;
    const { chainrings, cassette } = roadParts(road);
    assert.ok(chainrings[road.ring]);
    assert.ok(cassette[road.cog]);
    for (const style of ["track", "road"] as const) {
      const bike = found.state.bikes[style];
      const mounted = mountedParts(style, bike);
      for (const slot of Object.keys(CATALOGUE) as PartSlot[]) {
        assert.equal(misfit(slot, mounted[slot], style, bike.model), null);
      }
    }
    assert.ok(slot.min < slot.max);
  }
});

test("each number has its own text", () => {
  const texts = new Set<string>();
  for (let i = 0n; i < 5000n; i++) {
    texts.add(toText(i));
    assert.equal(fromText(toText(i)), i);
  }
  assert.equal(texts.size, 5000);
});

/**
 * Links which may be in use. When this fails, the format or a list it relies on
 * was changed: see share.ts, do not update the links.
 */
test("the links already shared stay valid", () => {
  const pacer = withPreset("Surly Pacer");
  Object.assign(pacer.bikes.road, { preset: "", paint: "#12ab34" });
  Object.assign(pacer.bikes.road.params, { stack: 570, headtubeAngle: 72.4 });
  const gravel = createState("road");
  gravel.road = {
    groupset: "campagnolo-ekar",
    rings: 2,
    cassette: "10-44",
    ring: 0,
    cog: 12,
  };
  Object.assign(gravel, { rpm: -30, timeScale: 10, wheels: false });
  gravel.bikes.track.params.chainStay = 401.37;
  const finder = createFinderState();
  finder.open = true;
  finder.wishes.ratio = [2.1, 3];
  finder.wishes.order = "parts";
  const view = { yaw: 40, pitch: 10, zoom: 1.25, target: "rear" as const };
  const LINKS: [text: string, expected: Shared][] = [
    ["9", shared({ state: withPreset("Look 875 Madison RS") })],
    ["F", shared({ state: withPreset("Specialized Langster") })],
    ["L", shared({ state: withPreset("Cinelli Tipo Pista") })],
    ["R", shared({ state: withPreset("All-City Big Block") })],
    ["X", shared({ state: withPreset("Surly Steamroller") })],
    ["A", shared({ state: withPreset("Specialized Tarmac SL8") })],
    ["G", shared({ state: withPreset("Specialized Venge") })],
    ["M", shared({ state: withPreset("Merida Scultura Endurance") })],
    ["S", shared({ state: withPreset("BMC Teammachine SLR") })],
    ["Y", shared({ state: withPreset("Surly Pacer") })],
    ["1pUltl9JfW", shared({ state: pacer })],
    ["xRlC5ls7GpCo", shared({ state: gravel })],
    ["B9MtV7B4FJ3", shared({ state: customTrack(), finder, view })],
  ];
  for (const [text, expected] of LINKS) {
    assert.deepEqual(decode(text), expected, text);
  }
});
