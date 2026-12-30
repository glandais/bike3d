import {
  cockpitLimits,
  cockpitRules,
  usualCockpit,
  type CockpitKind,
  type CockpitSize,
} from "../cockpit.ts";
import { calculateChainstay } from "../finder/finder.ts";
import {
  createFinderState,
  type FinderState,
  type Range,
} from "../finder/wishes.ts";
import type { BikeStyle, GeometryParams } from "../geometry.ts";
import {
  GROUPSETS,
  familyOf,
  findGroupset,
  fitsDerailleur,
} from "../groupsets.ts";
import {
  CATALOGUE,
  barKind,
  misfit,
  mountedParts,
  otherParts,
  ownParts,
  partsFor,
  type Parts,
  type PartSlot,
} from "../parts.ts";
import { PRESETS, defaultState, startState } from "../presets.ts";
import { HANDS, usualRider } from "../rider.ts";
import { usualSaddleHeight } from "../saddle.ts";
import {
  createState,
  type BikeModel,
  type RoadState,
  type State,
} from "../state.ts";
import type { FreeView, SharedView, ViewName } from "../view/camera.ts";
import { Reader, Writer, fromText, toText, type Coder } from "./code.ts";

/*
 * The state of the site in the shortest text. Only what differs from the
 * closest known bike is written, see code.ts for the packing.
 *
 * The links which were already shared have to stay valid:
 * - presets, groupsets, and the chainrings of a groupset are only added at the
 *   end of their lists; the cassettes of a groupset and the catalogue of the
 *   parts too
 * - the numbers and the order of the fields below do not change. Another format
 *   would start with a character which is not a letter or a digit
 *
 * The bike of the other style is written unless it is its default one. An empty
 * text is the default state; the custom track bike, which would be empty too,
 * is written with its road bike.
 */

/** What a link gives back */
export interface Shared {
  state: State;
  view: SharedView;
  finder: FinderState;
}

/** A value which is written only when it is not the expected one */
interface Field {
  changed: () => boolean;
  /** Puts the expected value */
  expect: () => void;
  code: (io: Coder) => void;
}

const round = (v: number) => Math.round(v * 100) / 100;

/** A value of a slider */
function codeNumber(
  io: Coder,
  value: number,
  min: number,
  max: number,
  step = 1,
): number {
  const last = Math.round((max - min) / step);
  const index = Math.min(Math.max(Math.round((value - min) / step), 0), last);
  const coded = round(min + io.digit(index, last + 1) * step);
  if (coded !== value) io.miss();
  return coded;
}

/** The expected value may depend on the fields which are before */
function field<T extends object, K extends keyof T>(
  target: T,
  key: K,
  expected: () => T[K],
  code: (io: Coder, value: T[K]) => T[K],
): Field {
  return {
    changed: () => target[key] !== expected(),
    expect: () => (target[key] = expected()),
    code: (io) => (target[key] = code(io, target[key])),
  };
}

const numeric =
  (min: number, max: number, step?: number) => (io: Coder, value: number) =>
    codeNumber(io, value, min, max, step);

/** It changed, so it is the other one */
const flip = (target: object, key: string, expected: boolean): Field => {
  const flags = target as Record<string, boolean>;
  return field(
    flags,
    key,
    () => expected,
    () => !expected,
  );
};

/** How many fields changed, then which ones: often none, rarely all of them */
function codeFields(io: Coder, fields: Field[]): void {
  const changed = fields.map((f) => f.changed());
  const weights = Array.from({ length: fields.length + 1 }, (_, k) =>
    Math.round(1000 / (k + 1) ** 2),
  );
  let left = io.pick(changed.filter(Boolean).length, weights);
  fields.forEach((f, i) => {
    const same = fields.length - i - left;
    if (io.pick(changed[i] ? 1 : 0, [same, left])) {
      left--;
      f.code(io);
    } else f.expect();
  });
}

/** Index in a list which had this length when the format was made */
function codeIndex(io: Coder, index: number, weights: number[]): number {
  const known = weights.length;
  const picked = io.pick(Math.min(index, known), [...weights, 1]);
  return picked < known ? picked : known + io.digit(index - known, 64);
}

function check(valid: unknown): asserts valid {
  if (!valid) throw new Error("Invalid link");
}

const presetsOf = (style: BikeStyle) =>
  PRESETS.filter((p) => p.style === style);

/** New ones are added at the end; each style has its own numbers, up to 8 */
export const MODELS: Record<BikeStyle, BikeModel[]> = {
  track: [
    "custom",
    "look-875",
    "langster",
    "tipo-pista",
    "big-block",
    "steamroller",
  ],
  road: ["custom", "tarmac-sl8", "venge", "scultura", "teammachine", "pacer"],
};

/** Limits of the geometry, as wide as the sliders and the presets */
const DIMENSIONS: [
  key: keyof GeometryParams,
  min: number,
  max: number,
  step: number,
][] = [
  ["stack", 450, 650, 1],
  ["reach", 300, 450, 1],
  ["bbDrop", 0, 100, 1],
  ["seattubeCT", 350, 750, 1],
  ["seattubeAngle", 65, 90, 0.1],
  ["headtubeAngle", 65, 90, 0.1],
  ["forkLength", 300, 500, 1],
  ["forkOffset", 0, 70, 1],
  ["lowerHeadset", 0, 20, 1],
  ["tireWidth", 20, 40, 1],
  ["crankLength", 155, 185, 2.5],
];

function codeTrack(io: Coder, state: State, start: State): void {
  const { slot } = state;
  codeFields(io, [
    field(state, "chainring", () => start.chainring, numeric(28, 70)),
    field(state, "sprocket", () => start.sprocket, numeric(10, 25)),
    field(state, "links", () => start.links, numeric(80, 130)),
    field(state, "wear", () => start.wear, numeric(0, 2, 0.05)),
    field(slot, "min", () => start.slot.min, numeric(340, 460)),
    field(slot, "max", () => start.slot.max, numeric(340, 460)),
  ]);
  check(slot.min < slot.max);
  // The wheel is where the chain is tight, most of the time
  const { params } = state.bikes.track;
  const { chainring, sprocket, links, wear } = state;
  const tight = calculateChainstay(chainring, sprocket, links, wear / 100);
  const places = [start.bikes.track.params.chainStay, tight && round(tight)];
  const known = places.indexOf(params.chainStay);
  const place = io.pick(known < 0 ? 2 : known, [6, 3, 1]);
  const chainStay =
    place < 2
      ? places[place]
      : codeNumber(io, params.chainStay, slot.min, slot.max, 0.01);
  check(chainStay);
  params.chainStay = chainStay;
}

function codeRoad(io: Coder, state: State, start: State): void {
  const { road } = state;
  const groupset = () => findGroupset(road.groupset);
  const kept = () => road.groupset === start.road.groupset;
  const cassettes = () => Object.keys(groupset().cassettes);
  codeFields(io, [
    field(
      road,
      "groupset",
      () => start.road.groupset,
      (io, id) => {
        const index = GROUPSETS.findIndex((g) => g.id === id);
        const found = GROUPSETS[codeIndex(io, index, Array(15).fill(4))];
        check(found);
        return found.id;
      },
    ),
    field(
      road,
      "rings",
      () => (kept() ? start.road.rings : groupset().usual.rings),
      (io, rings) => {
        const index = io.digit(rings, 8);
        check(groupset().chainrings[index]);
        return index;
      },
    ),
    field(
      road,
      "cassette",
      () => (kept() ? start.road.cassette : groupset().usual.cassette),
      (io, cassette) => {
        const name = cassettes()[io.digit(cassettes().indexOf(cassette), 8)];
        check(name);
        return name;
      },
    ),
    field(
      road,
      "ring",
      () => Math.min(start.road.ring, ringCount() - 1),
      (io, ring) => io.digit(ring, ringCount()),
    ),
    field(
      road,
      "cog",
      () => Math.min(start.road.cog, cogCount() - 1),
      (io, cog) => io.digit(cog, cogCount()),
    ),
  ]);
  function ringCount(): number {
    return groupset().chainrings[road.rings].length;
  }
  function cogCount(): number {
    return groupset().cassettes[road.cassette].length;
  }
}

/** A bike and its drivetrain; origin: 0 for the default bike, or its preset */
function codeBike(
  io: Coder,
  state: State,
  style: BikeStyle,
  origin: number,
): void {
  const bike = state.bikes[style];
  const index = codeIndex(io, origin, [5, 3, 3, 3, 3, 3]);
  const preset = presetsOf(style)[index - 1];
  check(preset || index === 0);
  const start = startState(style, preset);
  const expected = start.bikes[style];

  const named =
    !preset || !io.pick(bike.preset === preset.name ? 0 : 1, [3, 1]);
  bike.preset = named && preset ? preset.name : "";
  if (style === "track") codeTrack(io, state, start);
  else codeRoad(io, state, start);
  if (preset && named) {
    const { chainStay } = style === "track" ? bike.params : expected.params;
    bike.params = { ...expected.params, chainStay };
  } else {
    const dimensions = DIMENSIONS.map(([key, min, max, step]) =>
      field(
        bike.params,
        key,
        () => expected.params[key],
        numeric(min, max, step),
      ),
    );
    if (style === "road") {
      const { chainStay } = expected.params;
      dimensions.push(
        field(bike.params, "chainStay", () => chainStay, numeric(350, 450)),
      );
    }
    codeFields(io, dimensions);
  }
  if (io.pick(bike.paint === expected.paint ? 0 : 1, [7, 1])) {
    const rgb = io.digit(parseInt(bike.paint.slice(1), 16), 0x1000000);
    bike.paint = `#${rgb.toString(16).padStart(6, "0")}`;
  } else bike.paint = expected.paint;
  if (io.pick(bike.model === expected.model ? 0 : 1, [31, 1])) {
    const models = MODELS[style];
    const model = models[io.digit(models.indexOf(bike.model), 8)];
    check(model);
    bike.model = model;
  } else bike.model = expected.model;
}

/** New ones are added at the end, up to 8 */
const KINDS: CockpitKind[] = ["drop", "flat", "integrated"];

/** Wider than the sliders, which may change */
const COCKPIT: [key: CockpitSize, min: number, max: number, step: number][] = [
  ["spacers", 0, 100, 1],
  ["stemLength", 40, 180, 1],
  ["stemAngle", -45, 45, 0.1],
  ["barWidth", 300, 900, 1],
  ["barReach", 0, 150, 1],
  ["barFlare", 0, 45, 1],
];

/** What differs from the cockpit of the bike, or from its other kinds */
function codeCockpit(io: Coder, state: State, style: BikeStyle): void {
  const bike = state.bikes[style];
  const usual = () => usualCockpit(style, bike.model, bike.cockpit.kind);
  codeFields(io, [
    field(
      bike.cockpit,
      "kind",
      () => usualCockpit(style, bike.model).kind,
      (io, kind) => {
        const found = KINDS[io.digit(KINDS.indexOf(kind), 8)];
        check(cockpitRules(style, bike.model).kinds.includes(found));
        return found;
      },
    ),
    ...COCKPIT.map(([key, min, max, step]) =>
      field(bike.cockpit, key, () => usual()[key], numeric(min, max, step)),
    ),
  ]);
  const limits = cockpitLimits(style, bike.model, bike.cockpit);
  for (const [key] of COCKPIT) {
    const value = bike.cockpit[key];
    const [min, max] = limits[key];
    check(value === usual()[key] || (value >= min && value <= max));
  }
}

/** What differs from the saddle height of the bike */
function codeSaddle(io: Coder, state: State, style: BikeStyle): void {
  const bike = state.bikes[style];
  const usual = () => usualSaddleHeight(style, bike.model);
  // Wider than the slider, which may change
  codeFields(io, [field(bike, "saddleHeight", usual, numeric(300, 1100))]);
}

const SLOTS: PartSlot[] = [
  "stem",
  "bar",
  "seatpost",
  "saddle",
  "wheels",
  "crankset",
  "pedals",
];

/** The parts which are not the ones of the frame, once its cockpit is known */
function codeParts(io: Coder, state: State, style: BikeStyle): void {
  const bike = state.bikes[style];
  const { model, cockpit } = bike;
  const mounted = mountedParts(style, bike);
  const own = ownParts(style, model, cockpit.kind);
  const slot = <S extends PartSlot>(name: S): Field =>
    field<Parts, S>(
      mounted,
      name,
      () => own[name],
      (io, part) => {
        const all = CATALOGUE[name];
        const found = all[io.digit(all.indexOf(part), 64)];
        check(found && partsFor(name, style, model).includes(found));
        check(misfit(name, found, style, model) === null);
        return found;
      },
    );
  codeFields(io, SLOTS.map(slot));
  check(barKind(mounted.bar) === cockpit.kind);
  bike.parts = otherParts(style, model, cockpit.kind, mounted);
}

/** With parts of other groupsets of the same family */
const isMixed = ({ groupset, crankset, derailleur, cassette }: RoadState) =>
  crankset !== undefined ||
  derailleur !== undefined ||
  !(cassette in findGroupset(groupset).cassettes);

/** What the first links can tell of a drivetrain */
function plainRoad(road: RoadState): RoadState {
  if (!isMixed(road)) return road;
  const { groupset } = road;
  return { groupset, ...findGroupset(groupset).usual, ring: 0, cog: 0 };
}

/** mixed: the drivetrain to write, if some of its parts come from others */
function codeMix(io: Coder, state: State, mixed?: RoadState): void {
  if (!io.pick(mixed ? 1 : 0, [31, 1])) return;
  const { groupset } = state.road;
  const from = mixed ?? state.road;
  const family = familyOf(groupset);
  const member = (id: string) => {
    const index = GROUPSETS.findIndex((g) => g.id === id);
    const found = GROUPSETS[io.digit(index, 64)];
    check(found && family.includes(found));
    return found;
  };
  const crankset = member(from.crankset ?? groupset);
  const rings = io.digit(from.rings, 8);
  check(crankset.chainrings[rings]);
  const derailleur = member(from.derailleur ?? groupset);
  const maker = family.find(({ cassettes }) => from.cassette in cassettes);
  const { cassettes } = member(maker?.id ?? groupset);
  const names = Object.keys(cassettes);
  const cassette = names[io.digit(names.indexOf(from.cassette), 8)];
  check(cassette);
  const teeth = cassettes[cassette];
  check(fitsDerailleur({ groupset, derailleur: derailleur.id }, teeth));
  const ring = io.digit(from.ring, 4);
  const cog = io.digit(from.cog, 16);
  check(ring < crankset.chainrings[rings].length && cog < teeth.length);
  state.road = {
    groupset,
    ...(crankset.id !== groupset && { crankset: crankset.id }),
    ...(derailleur.id !== groupset && { derailleur: derailleur.id }),
    rings,
    cassette,
    ring,
    cog,
  };
}

interface Origin {
  index: number;
  misses: number;
  size: bigint;
}

/** The known bike from which this one is the shortest to write */
function findOrigin(state: State, style: BikeStyle): Origin {
  const presets = presetsOf(style);
  const { preset } = state.bikes[style];
  const origins = [undefined, ...presets].flatMap((p, index) => {
    // The name of a preset cannot come from another one
    if (preset && p?.name !== preset) return [];
    const io = new Writer();
    codeBike(io, structuredClone(state), style, index);
    return { index, misses: io.misses, size: io.finish() };
  });
  return origins.reduce((a, b) =>
    b.misses < a.misses || (b.misses === a.misses && b.size < a.size) ? b : a,
  );
}

const VIEWS: ViewName[] = [
  "bike",
  "side",
  "front",
  "rear",
  "drivetrain",
  "sprocket",
  "derailleur",
];
/** The last one is for a point which is not the target of a view */
const TARGET_WEIGHTS = [6, 1, 1, 1, 2, 1, 1, 8];
/** The last ones are for a free camera, and for other views */
const VIEW_WEIGHTS = [8, 1, 1, 1, 1, 1, 1, 6, 1];
const FREE = VIEWS.length;
/** Limits of the target of the camera, mm */
const TARGET_BOX = [
  [-1500, 1500],
  [-500, 1500],
  [-1000, 1000],
];

/** Of the zoom, in 1/16: the camera cannot be farther */
const FARTHEST = -24;
/** There are as many zooms as from -120 to 40 in the first links */
const ZOOMS = 161;

/**
 * The first links stopped at 40, too far to see a link of the chain, and kept
 * room for zooms which do not exist: the closest ones took their place.
 */
function codeZoom(io: Coder, zoom: number): number {
  const steps = Math.round(zoom * 16);
  const last = FARTHEST + ZOOMS - 1;
  const kept = Math.min(Math.max(steps, FARTHEST), last);
  const coded = codeNumber(io, kept > 40 ? kept - ZOOMS : kept, -120, 40);
  return (coded < FARTHEST ? coded + ZOOMS : coded) / 16;
}

/** Within half a degree, 2% of the size, 1% of the image */
function codeFreeView(io: Coder, view: FreeView): FreeView {
  const turn = ((Math.round(view.yaw) % 360) + 360) % 360;
  const yaw = io.digit(turn, 360);
  const pitch = codeNumber(io, view.pitch, 0, 90);
  const zoom = codeZoom(io, view.zoom);
  const named =
    typeof view.target === "string" ? VIEWS.indexOf(view.target) : FREE;
  const picked = io.pick(named, TARGET_WEIGHTS);
  if (picked < FREE) return { yaw, pitch, zoom, target: VIEWS[picked] };
  const point = typeof view.target === "string" ? [0, 0, 0] : view.target;
  // The closer the camera, the finer the steps
  const step = zoom >= 4 ? 0.25 : Math.max(1, Math.round(20 / 2 ** zoom));
  const target = TARGET_BOX.map(([min, max], i) => {
    const count = Math.ceil((max - min) / step);
    const index = Math.round((point[i] - min) / step);
    return (
      min + step * io.digit(Math.min(Math.max(index, 0), count), count + 1)
    );
  });
  return { yaw, pitch, zoom, target: target as [number, number, number] };
}

function codeView(io: Coder, view: SharedView): SharedView {
  const named = typeof view === "string";
  const picked = io.pick(named ? VIEWS.indexOf(view) : FREE, VIEW_WEIGHTS);
  check(picked <= FREE);
  if (picked < FREE) return VIEWS[picked];
  const free = { yaw: 0, pitch: 0, zoom: 0, target: VIEWS[0] };
  return codeFreeView(io, named ? free : view);
}

function codeSettings(io: Coder, state: State): void {
  const start = createState();
  codeFields(io, [
    field(state, "rpm", () => start.rpm, numeric(-120, 120)),
    field(state, "timeScale", () => start.timeScale, numeric(0, 200, 2)),
    ...(["paused", "frame", "wheels", "debug", "followPin"] as const).map(
      (key) => flip(state, key, start[key]),
    ),
  ]);
}

/** Power and slope: wider than their sliders, which may change */
function codeEffort(io: Coder, state: State): void {
  const start = createState();
  codeFields(io, [
    flip(state, "byPower", start.byPower),
    field(state, "power", () => start.power, numeric(0, 2000, 10)),
    field(state, "grade", () => start.grade, numeric(-30, 30, 0.5)),
    flip(state, "autoShift", start.autoShift),
  ]);
}

/** The numbers of the hands do not change; heights: 0, then from 120 cm */
function codeRider(io: Coder, state: State): void {
  const start = usualRider();
  const { rider } = state;
  codeFields(io, [
    flip(rider, "shown", start.shown),
    field(
      rider,
      "hands",
      () => start.hands,
      (io, hands) => {
        const found = HANDS[io.digit(HANDS.indexOf(hands), 16)];
        check(found);
        return found;
      },
    ),
    field(rider, "lean", () => start.lean, numeric(0, 90)),
    field(
      rider,
      "height",
      () => start.height,
      (io, height) => 120 + io.digit(height - 120, 121),
    ),
  ]);
}

const ORDERS = ["best", "gears", "parts", "skids"] as const;

function codeFinder(io: Coder, finder: FinderState): void {
  const { wishes } = finder;
  const start = createFinderState().wishes;
  const range = (
    key: "ratio" | "cog" | "chainring" | "chainLinks",
    ...limits: [min: number, max: number, step?: number]
  ): Field[] =>
    ([0, 1] as const).map((end) =>
      field(
        wishes[key] as Range,
        end,
        () => start[key][end],
        numeric(...limits),
      ),
    );
  codeFields(io, [
    ...range("ratio", 1.5, 5, 0.1),
    ...range("cog", 10, 25),
    ...range("chainring", 28, 70),
    ...range("chainLinks", 80, 130),
    field(wishes, "wear", () => start.wear, numeric(0, 2, 0.05)),
    field(wishes, "count", () => start.count, numeric(1, 3)),
    flip(wishes, "halfLink", start.halfLink),
    field(
      wishes,
      "order",
      () => start.order,
      (io, order) => ORDERS[io.digit(ORDERS.indexOf(order), 4)],
    ),
  ]);
  finder.open = io.pick(finder.open ? 1 : 0, [15, 1]) === 1;
}

/**
 * Fills shared when reading. What is rarely changed comes last: it is free.
 * The hidden bike is the one of the other style: when it is not written, it
 * stays as it is in shared.
 */
function codeShared(
  io: Coder,
  shared: Shared,
  origins: Record<BikeStyle, Origin>,
  writeHidden: boolean,
  mixed?: RoadState,
): void {
  const { state, finder } = shared;
  state.style = io.pick(state.style === "track" ? 0 : 1, [1, 1])
    ? "road"
    : "track";
  codeBike(io, state, state.style, origins[state.style].index);
  // The camera which follows the chain moves by itself
  shared.view = codeView(io, state.followPin ? "bike" : shared.view);
  codeSettings(io, state);
  codeFinder(io, finder);
  const hidden = state.style === "track" ? "road" : "track";
  const { index } = origins[hidden];
  if (io.pick(writeHidden ? 1 : 0, [15, 1])) {
    codeBike(io, state, hidden, index);
  }
  // After the first links, which end there: these zeros are not written
  codeCockpit(io, state, state.style);
  codeCockpit(io, state, hidden);
  // Added later, in the same way
  codeSaddle(io, state, state.style);
  codeSaddle(io, state, hidden);
  codeEffort(io, state);
  codeParts(io, state, state.style);
  codeParts(io, state, hidden);
  codeMix(io, state, mixed);
  codeRider(io, state);
}

/** Letters and digits; empty for the default state */
export function encode(shared: Shared): string {
  const text = write(shared);
  return text === DEFAULT_TEXT ? "" : text;
}

function write(shared: Shared): string {
  const { road } = shared.state;
  const state = { ...shared.state, road: plainRoad(road) };
  const origins = {
    track: findOrigin(state, "track"),
    road: findOrigin(state, "road"),
  };
  const hidden = state.style === "track" ? "road" : "track";
  const usual = findOrigin(defaultState(), hidden);
  const { index, size, misses } = origins[hidden];
  const changed =
    index !== usual.index || size !== usual.size || misses !== usual.misses;
  const finish = (writeHidden: boolean) => {
    const io = new Writer();
    const mixed = isMixed(road) ? road : undefined;
    const plain = structuredClone({ ...shared, state });
    codeShared(io, plain, origins, writeHidden, mixed);
    return toText(io.finish());
  };
  return finish(changed) || finish(true);
}

const createShared = (): Shared => ({
  state: defaultState(),
  view: "bike",
  finder: createFinderState(),
});

/** What the default state would be, if it was not empty */
const DEFAULT_TEXT = write(createShared());

/** null when the text is not the one of a state */
export function decode(text: string): Shared | null {
  const shared = createShared();
  if (!text) return shared;
  const value = fromText(text);
  if (value === null) return null;
  const io = new Reader(value);
  const origin: Origin = { index: 0, misses: 0, size: 0n };
  try {
    codeShared(io, shared, { track: origin, road: origin }, false);
  } catch {
    return null;
  }
  return io.rest === 0n ? shared : null;
}
