import { cockpitLimits, cockpitRules, type CockpitSize } from "./cockpit.ts";
import { FinderUi } from "./finder/ui.ts";
import {
  DEFAULT_PARAMS,
  along,
  computeGeometry,
  geometryWarnings,
  type BikeGeometry,
  type BikeStyle,
  type GeometryParams,
} from "./geometry.ts";
import {
  LANGUAGES,
  chooseLanguage,
  currentLanguage,
  decimal,
  onLanguage,
  startLanguage,
  t,
  type Language,
} from "./i18n/i18n.ts";
import { type RiderModel, loadRider } from "./bike/rider/mhr/model.ts";
import type { Posture, RiderSpec } from "./bike/rider/rider.ts";
import { prepareCarbon } from "./bike/road/prepare.ts";
import { findGroupset, roadParts } from "./groupsets.ts";
import {
  mountFrame,
  mountPart,
  mountedParts,
  type Parts,
  type PartSlot,
} from "./parts.ts";
import {
  MAX_LINKS,
  MIN_LINKS,
  PRESETS,
  defaultState,
  fitChain,
  startState,
  tightChainstay,
  tightenChain,
  type ChainFit,
} from "./presets.ts";
import {
  HANDS,
  LEANS,
  POSITIONS,
  type Hands,
  type Position,
  type RiderState,
  heightLimits,
  isLeanFree,
  positionOf,
  riderHeight,
} from "./rider.ts";
import { fitSaddle, saddleLimits } from "./saddle.ts";
import { decode, encode, type Shared } from "./share/share.ts";
import { computeSkidPatches, TRACK_CHAIN_LINE } from "./sim/chain.ts";
import type { Effort } from "./sim/effort.ts";
import { chooseGear } from "./sim/road/auto-shift.ts";
import type { RoadParts } from "./sim/road/parts.ts";
import { Ride } from "./sim/road/ride.ts";
import { Simulation } from "./sim/simulation.ts";
import type { AxleSlot, BikeModel, RoadState, State } from "./state.ts";
import { partPages } from "./ui/configurator.ts";
import {
  byId,
  checkbox,
  create,
  select,
  slider,
  type Refresh,
  type SliderOptions,
} from "./ui/controls.ts";
import { readableAccent } from "./ui/color.ts";
import { explainButton, setupExplanations } from "./ui/explain.ts";
import { setupExport, type ExportedBike } from "./ui/export.ts";
import { setupHelp } from "./ui/help.ts";
import { History } from "./ui/history.ts";
import { Hud, type HudValues } from "./ui/hud.ts";
import { setupKeys } from "./ui/keys.ts";
import { selectTab, setupPanels } from "./ui/panel.ts";
import { PartPages, type PageId } from "./ui/part-pages.ts";
import { Progress } from "./ui/progress.ts";
import { Shifter } from "./ui/shifter.ts";
import { setupShooting } from "./ui/shooting.ts";
import { live, translatePage } from "./ui/texts.ts";
import type { FreeView, SharedView, ViewName } from "./view/camera.ts";
import { PHONE } from "./view/device.ts";
import { Viewer } from "./view/viewer.ts";

const MIN_CHAINSTAY = 350;
const MAX_CHAINSTAY = 450;
/** Shortest track ends */
const MIN_SLOT = 2;
/** A tab in the background does not catch up, ms */
const MAX_FRAME = 100;
/** Below this cadence, the gear is too hard for the power, rpm */
const HARD_CADENCE = 40;
/** Between two values on the GPS computer, ms */
const GPS_PERIOD = 500;
/** Between two updates of the address, ms; Safari refuses more than 3 per s */
const ADDRESS_PERIOD = 1000;
/** How long a notice is shown, ms: longer when it has a button */
const NOTICE = 2500;
const NOTICE_WITH_ACTION = 8000;

interface GeometryOptions {
  step?: number;
  unit?: string;
  only?: BikeStyle;
}

// Before anything is written on the page
startLanguage();

const readAddress = () => decode(location.hash.slice(1));

const opened = readAddress();
let state: State = opened?.state ?? defaultState();
let geometry: BikeGeometry;
const simulation = new Simulation();
const ride = new Ride();
let parts: RoadParts;
const progress = new Progress(byId("progress"));
const viewer = createViewer();
const refreshers: Refresh[] = [];
let finder: FinderUi;
let pages: PartPages;

function createViewer(): Viewer {
  try {
    return new Viewer(byId("scene"), progress);
  } catch (error) {
    byId("progress").replaceChildren();
    byId("scene").replaceChildren(create("p", {}, t.noWebgl));
    throw error;
  }
}

/** Neither the gear nor the pause are changes to undo */
const changes = new History(state, (s) =>
  JSON.stringify({
    ...s,
    paused: 0,
    followPin: 0,
    road: { ...s.road, ring: 0, cog: 0 },
  }),
);

const bike = () => state.bikes[state.style];
/** What is on the bike, but for its road drivetrain */
const fitted = () => mountedParts(state.style, bike());
const drive = () => simulation[state.style];
/** What the rider does */
const effort = (): Effort =>
  state.byPower ? { power: state.power, grade: state.grade / 100 } : state.rpm;
/** The one which is drawn */
const saddleHeight = () => {
  const { model, params, saddleHeight } = bike();
  return fitSaddle(state.style, model, params, saddleHeight, fitted());
};

/** The body of the rider: it is only loaded when it is wanted */
let riderModel: RiderModel | null = null;

/** The rider who is drawn, if any */
function riderSpec(): RiderSpec | null {
  const { shown, hands, lean } = state.rider;
  if (!shown) return null;
  if (!riderModel) {
    loadRider().then(
      (model) => {
        if (riderModel) return;
        riderModel = model;
        update();
      },
      () => notify(t.rider.failed),
    );
    return null;
  }
  const height = 10 * riderHeight(state.rider, saddleHeight());
  return { height, hands, lean, model: riderModel };
}

/** To call after each change of the dimensions */
function update(): void {
  const { params, paint, model, cockpit, saddleHeight } = bike();
  const { chainring } = state;
  parts = roadParts(state.road);
  geometry = computeGeometry(params);
  if (state.style === "track") {
    const { sprocket, links, wear } = state;
    simulation.configureTrack(geometry, {
      chainring,
      sprocket,
      links,
      wear: wear / 100,
    });
  }
  if (state.style === "road" || !simulation.links) {
    const { ring, cog } = state.road;
    simulation.configureRoad(geometry, parts, ring, cog);
  }
  viewer.update({
    style: state.style,
    model,
    params: { ...params },
    geometry,
    cockpit: { ...cockpit },
    fitted: fitted(),
    saddleHeight,
    chainring,
    slot: { ...state.slot },
    sprocket: state.sprocket,
    parts,
    mechanism: simulation.mechanism,
    paint,
    rider: riderSpec(),
  });
  document.documentElement.style.setProperty("--accent", readableAccent(paint));
  showName();
  showGeometry(params);
  showFit();
}

function showName(): void {
  const name = bikeName();
  document.title = `${name} – bike3d`;
  byId("scene").setAttribute("aria-label", name);
}

/** The values which come from the geometry, in mm */
const RESULTS: [keyof typeof t.values, () => number][] = [
  ["wheelbase", () => geometry.wheelbase],
  ["frontCenter", () => geometry.frontCenter],
  ["trail", () => geometry.trail],
  ["headTube", () => geometry.headTubeLength],
  ["effectiveTopTube", () => geometry.effectiveTopTube],
  ["bbHeight", () => geometry.bbHeight],
];
const results = RESULTS.map(([key, value]) => {
  const label = () => t.values[key];
  const field = create("dd");
  byId("values").append(
    create(
      "dt",
      {},
      live(label),
      explainButton(label, () => t.about.values[key]),
    ),
    field,
  );
  return () => (field.textContent = `${Math.round(value())} mm`);
});

function showGeometry(params: GeometryParams): void {
  for (const show of results) show();
  byId("warnings").replaceChildren(
    ...geometryWarnings(params, geometry).map((text) => create("li", {}, text)),
  );
}

/** The tight chain for the current gear, in the track ends */
function findTightChain(): ChainFit | null {
  const { chainring, sprocket, links, wear, slot } = state;
  return tightenChain(
    { chainring, sprocket, links, wear: wear / 100 },
    slot,
    bike().params.chainStay,
  );
}

function showFit(): void {
  if (state.style !== "track") return;
  const { chainring, sprocket, links, wear } = state;
  finder.setMounted(chainring, sprocket, links);
  const { chainStay } = bike().params;
  const ideal = tightChainstay(chainring, sprocket, links, wear / 100);
  const slack = ideal === null ? -Infinity : ideal - chainStay;
  const fit = findTightChain();
  let quality: "good" | "short" | "loose" = "good";
  if (slack < -0.15) quality = "short";
  else if (slack > 0.3) quality = "loose";
  let text = t.fit[quality];
  if (fit && fit.links !== links) {
    text += t.fit.withLinks(fit.links, decimal(fit.chainstay));
  } else if (Math.abs(slack) > 0.05 && ideal) {
    text += fit ? t.fit.at(decimal(ideal)) : t.fit.outside(decimal(ideal));
  }
  byId("fit").dataset.quality = quality;
  byId("fit-text").textContent = text;
  byId<HTMLButtonElement>("fit-button").disabled =
    !fit ||
    (fit.links === links && Math.abs(fit.chainstay - chainStay) < 0.005);
}

/** In the list of presets: a real bike whose geometry was changed */
const CHANGED = "changed";

function showPresets(): void {
  const { preset, model } = bike();
  const origin = PRESETS.find((p) => p.model === model);
  // It is not the custom bike, which can still be chosen
  const changed = !preset && origin;
  byId("preset").replaceChildren(
    new Option(t.presets.custom[state.style], ""),
    ...(changed ? [new Option(t.presets.modified(origin.name), CHANGED)] : []),
    ...PRESETS.filter(({ style }) => style === state.style).map(
      ({ name, size }) => new Option(`${name}, ${size}`, name),
    ),
  );
  byId<HTMLSelectElement>("preset").value = changed ? CHANGED : preset;
  byId("preset-details").hidden = !origin;
  byId("restore").hidden = !changed && bike().paint === origin?.paint;
  if (!origin) return;
  const { size, year, kind } = origin;
  byId("preset-text").textContent = t.presets.details(
    size,
    year,
    t.presets.kinds[kind],
  );
}

/** What can be chosen on this bike, and why not the rest */
function showCockpitNote(): void {
  const { stem, kinds } = cockpitRules(state.style, bike().model);
  const { notes } = t.cockpit;
  const lines: string[] = [];
  if (stem !== "any") lines.push(notes[stem]);
  else if (!kinds.includes("integrated")) lines.push(notes.outside);
  if (bike().cockpit.kind === "integrated") lines.push(notes.integrated);
  const note = byId("cockpit-note");
  note.textContent = lines.join(" ");
  note.hidden = !lines.length;
}

/** Puts a real bike, with its drivetrain; an empty name puts the custom one */
function applyPreset(name: string): void {
  if (name === CHANGED) return;
  const { style } = state;
  const preset = PRESETS.find((p) => p.name === name);
  const start = startState(style, preset);
  const { paint } = bike();
  const { model } = start.bikes[style];
  // The paint which was chosen stays, but not the one of a real bike
  const kept = !preset?.paint && bike().model === model;
  state.bikes[style] = start.bikes[style];
  if (kept) bike().paint = paint;
  if (style === "track") {
    const { chainring, sprocket, links, wear, slot } = start;
    Object.assign(state, { chainring, sprocket, links, wear, slot });
  } else {
    const { groupset, rings, cassette } = start.road;
    delete state.road.crankset;
    delete state.road.derailleur;
    Object.assign(state.road, { groupset, rings, cassette });
    // Most real bikes keep the current gear
    if (!preset || preset.gear) Object.assign(state.road, start.road);
    fitGear();
  }
  restart();
}

/** One of its parts was changed: it is not the real bike any more */
function changed(): void {
  bike().preset = "";
  restart();
}

function choosePart<S extends PartSlot>(slot: S, name: Parts[S]): void {
  mountPart(state.style, bike(), slot, name);
  changed();
}

function chooseRoad(change: (road: RoadState) => void): void {
  change(state.road);
  fitGear();
  changed();
}

const tooWide = (params: GeometryParams): boolean =>
  geometryWarnings(params, computeGeometry(params)).length > 0;

/** Its geometry and its paint come with it, the other parts stay if they fit */
function chooseFrame(model: BikeModel): void {
  const { style } = state;
  const before = bike();
  const replaced = mountFrame(style, before, model);
  const preset = PRESETS.find((p) => p.model === model);
  const start = startState(style, preset);
  const { tireWidth, crankLength } = before.params;
  const { params, paint } = start.bikes[style];
  before.params = {
    ...(preset ? params : DEFAULT_PARAMS[style]),
    tireWidth,
    crankLength,
  };
  before.paint = paint;
  // Its fork may be too short for the tires
  if (tooWide(before.params)) before.params.tireWidth = params.tireWidth;
  if (style === "track") {
    state.slot = start.slot;
    const { chainring, sprocket } = state;
    // The same gear, with the chain that these track ends need
    const fit =
      findTightChain() ??
      fitChain(chainring, sprocket, (start.slot.min + start.slot.max) / 2);
    const { min, max } = state.slot;
    state.links = fit.links;
    before.params.chainStay = Math.min(Math.max(fit.chainstay, min), max);
  }
  changed();
  if (!replaced.length) return;
  const names = replaced.map((slot) => t.parts.slots[slot]);
  notify(t.parts.replaced(names), { label: t.undo, run: undo });
}

/** Closer to what is chosen, seen from the drive side */
function closeView(id: PageId): SharedView | null {
  const { bb, s, seatAxis } = geometry;
  const near = (
    { x, y }: { x: number; y: number },
    yaw: number,
    zoom: number,
  ): FreeView => ({
    yaw,
    pitch: 12,
    zoom,
    target: [x - bb.x, y + geometry.wheelRadius, 0],
  });
  const saddle = along(bb, seatAxis, saddleHeight());
  const views: Partial<Record<PageId, SharedView>> = {
    stem: near({ x: s.x + 50, y: s.y + 40 }, 50, 1.8),
    bar: near({ x: s.x + 80, y: s.y + 20 }, 50, 1.2),
    saddle: near(saddle, 35, 1.6),
    seatpost: near({ x: saddle.x, y: saddle.y - 60 }, 35, 1.8),
    gear: "drivetrain",
    groupset: "drivetrain",
    crankset: "drivetrain",
    cassette: "sprocket",
    derailleur: "derailleur",
    pedals: "drivetrain",
  };
  return views[id] ?? null;
}

/** The camera follows the page, unless the user moved it */
function lookAtPart(id: PageId | null): void {
  if (!state.followPin) viewer.lookAt(id && closeView(id));
}

/** The gear has to exist in the new drivetrain */
function fitGear(): void {
  const { chainrings, cassette } = roadParts(state.road);
  state.road.ring = Math.min(state.road.ring, chainrings.length - 1);
  state.road.cog = Math.min(state.road.cog, cassette.length - 1);
}

function refresh(): void {
  showPresets();
  for (const show of refreshers) show();
  pages.refresh(state.style);
  for (const element of document.querySelectorAll<HTMLElement>("[data-only]")) {
    element.hidden = element.dataset.only !== state.style;
  }
  for (const button of document.querySelectorAll<HTMLElement>("[data-style]")) {
    button.setAttribute(
      "aria-pressed",
      String(button.dataset.style === state.style),
    );
  }
  byId<HTMLInputElement>("paint").value = bike().paint;
  const play = byId("play");
  const label = state.paused ? t.playback.play : t.playback.pause;
  play.title = label;
  play.setAttribute("aria-label", label);
  play
    .querySelector("use")!
    .setAttribute("href", state.paused ? "#icon-play" : "#icon-pause");
}

function record(source: unknown = null): boolean {
  const changed = changes.record(state, source, performance.now());
  showChanges();
  return changed;
}

function showChanges(): void {
  byId<HTMLButtonElement>("undo").disabled = !changes.canUndo;
  byId<HTMLButtonElement>("redo").disabled = !changes.canRedo;
}

/** Goes to a state of the history; the bike keeps riding in its gear */
function travel(next: State | null): void {
  if (!next) return;
  const { paused, followPin, road } = state;
  const { ring, cog } = road;
  state = { ...next, paused, followPin, road: { ...next.road, ring, cog } };
  fitGear();
  restart();
  showChanges();
}

const undo = () => travel(changes.undo());
const redo = () => travel(changes.redo());

function playPause(): void {
  state.paused = !state.paused;
  refresh();
  viewer.invalidate();
}

/** New state: everything has to be shown again */
function restart(): void {
  refresh();
  update();
  viewer.invalidate();
}

/** Another state, from the start of its ride */
function start(next: State): void {
  state = next;
  restart();
  ride.reset();
  simulation.reset(effort());
}

/** The part of a link which is not in the state */
function showShared({ view, finder: asked }: Shared): void {
  viewer.restoreView(view);
  finder.restore(asked);
}

/** Code of the state in the address */
let address = location.hash.slice(1);

/** The address always gives the current state: to reload, copy or bookmark */
function updateAddress(): void {
  const code = encode({ state, view: viewer.view, finder: finder.state });
  if (code === address) return;
  address = code;
  const { pathname, search } = location;
  history.replaceState(null, "", pathname + search + (code && `#${code}`));
}

let noticeTimer = 0;

function notify(
  text: string,
  action?: { label: string; run: () => void },
): void {
  const notice = byId("notice");
  const close = () => (notice.hidden = true);
  notice.replaceChildren(create("span", {}, text));
  if (action) {
    const button = create("button", { type: "button" }, action.label);
    button.addEventListener("click", () => {
      close();
      action.run();
    });
    notice.append(button);
  }
  notice.hidden = false;
  clearTimeout(noticeTimer);
  noticeTimer = window.setTimeout(close, action ? NOTICE_WITH_ACTION : NOTICE);
}

async function share(): Promise<void> {
  updateAddress();
  try {
    await navigator.clipboard.writeText(location.href);
    notify(t.linkCopied);
  } catch {
    notify(t.copyAddress);
  }
}

/** The name of the bike, as in the list of presets */
function bikeName(): string {
  const { preset, model } = bike();
  if (preset) return preset;
  const origin = PRESETS.find((p) => p.model === model);
  return origin
    ? t.presets.modified(origin.name)
    : t.presets.custom[state.style];
}

/** The bike as it is shown, for the DXF drawing */
async function exportedBike(): Promise<ExportedBike> {
  const solids = await viewer.solids();
  const { style } = state;
  const { chainrings } = parts;
  const middle =
    chainrings.reduce((sum, { z }) => sum + z, 0) / chainrings.length;
  const { seatAxis } = geometry;
  return {
    name: bikeName(),
    params: { ...bike().params },
    bike: geometry,
    cockpit: { ...bike().cockpit },
    saddleHeight: saddleHeight(),
    slot: style === "track" ? { ...state.slot } : undefined,
    chainLine: style === "track" ? TRACK_CHAIN_LINE : middle,
    crank: drive().pose.crank,
    solids,
    axis: { x: 0, y: geometry.bbHeight, dx: seatAxis.x, dy: seatAxis.y },
  };
}

function setupSaddle(): Refresh {
  const limits = () =>
    saddleLimits(state.style, bike().model, bike().params, fitted());
  return slider(pages.settings("saddle"), {
    label: () => t.saddle.height,
    help: () => t.about.saddle.height,
    min: () => limits()[0],
    max: () => limits()[1],
    format: (v) => `${v} mm`,
    get: saddleHeight,
    set: (v) => {
      bike().saddleHeight = v;
      bike().preset = "";
      showPresets();
      pages.refresh(state.style);
      update();
    },
  });
}

function setupCockpit(): void {
  const limits = () => cockpitLimits(state.style, bike().model, bike().cockpit);
  const size = (page: "stem" | "bar", key: CockpitSize, unit = " mm") =>
    refreshers.push(
      slider(pages.settings(page), {
        label: () => t.cockpit[key],
        help: () => t.about.cockpit[key],
        min: () => limits()[key][0],
        max: () => limits()[key][1],
        step: () => limits()[key][2],
        shown: () => limits()[key][0] < limits()[key][1],
        format: (v) => `${decimal(Math.round(v * 10) / 10)}${unit}`,
        get: () => bike().cockpit[key],
        set: (v) => {
          bike().cockpit[key] = v;
          bike().preset = "";
          showPresets();
          pages.refresh(state.style);
          update();
        },
      }),
    );
  size("stem", "spacers");
  size("stem", "stemLength");
  size("stem", "stemAngle", "°");
  size("bar", "barWidth");
  size("bar", "barReach");
  size("bar", "barFlare", "°");
  const note = create("p", { className: "hint", id: "cockpit-note" });
  pages.settings("stem").append(note);
  refreshers.push(showCockpitNote);
}

/** In the list of positions: another one */
const OWN_POSITION = "own";

function setupRider(): void {
  const parent = byId("rider");
  const isShown = () => state.rider.shown;
  const isFlat = () => bike().cockpit.kind === "flat";
  const change = (changes: Partial<RiderState>) => {
    Object.assign(state.rider, changes);
    refresh();
    update();
  };
  const position = () => positionOf(state.rider);
  /** What is chosen stays in the list when the bar has not this place */
  const isOffered = (hands: Hands) =>
    hands !== "drops" || !isFlat() || state.rider.hands === hands;
  const showShown = checkbox(parent, {
    label: () => t.rider.shown,
    help: () => t.about.rider.shown,
    get: isShown,
    set: (shown) => change({ shown }),
  });
  const showPosition = select(parent, {
    label: () => t.rider.position,
    help: () => t.about.rider.position,
    shown: isShown,
    options: () => {
      const names = Object.keys(POSITIONS) as Position[];
      const offered = names.filter((name) => isOffered(POSITIONS[name].hands));
      return [
        ...offered.map((name): [string, string] => [
          name,
          t.rider.positions[name],
        ]),
        ...(position()
          ? []
          : [[OWN_POSITION, t.rider.ownPosition] as [string, string]]),
      ];
    },
    get: () => position() ?? OWN_POSITION,
    set: (name) => change({ ...POSITIONS[name as Position] }),
  });
  refreshers.push(
    showShown,
    showPosition,
    select(parent, {
      label: () => t.rider.hands,
      help: () => t.about.rider.hands,
      shown: isShown,
      options: () =>
        HANDS.filter(isOffered).map((hands) => [
          hands,
          t.rider[isFlat() ? "flatHands" : "places"][hands],
        ]),
      get: () => state.rider.hands,
      set: (hands) => change({ hands: hands as Hands }),
    }),
    slider(parent, {
      label: () => t.rider.lean,
      help: () => t.about.rider.lean,
      ...LEANS,
      format: (v) => `${v}°`,
      shown: () => isShown() && isLeanFree(state.rider.hands),
      get: () => state.rider.lean,
      set: (lean) => {
        state.rider.lean = lean;
        showPosition();
        update();
      },
    }),
    checkbox(parent, {
      label: () => t.rider.fitted,
      help: () => t.about.rider.fitted,
      shown: isShown,
      get: () => state.rider.height === 0,
      set: (fitted) => {
        const height = riderHeight(state.rider, saddleHeight());
        change({ height: fitted ? 0 : height });
      },
    }),
    slider(parent, {
      label: () => t.rider.height,
      help: () => t.about.rider.height,
      min: () => heightLimits(saddleHeight())[0],
      max: () => heightLimits(saddleHeight())[1],
      format: (v) => `${v} cm`,
      shown: () => isShown() && state.rider.height !== 0,
      get: () => riderHeight(state.rider, saddleHeight()),
      set: (height) => {
        state.rider.height = height;
        update();
      },
    }),
    () => (byId("rider-results").hidden = !isShown()),
  );
}

/** Angles of the rider who is drawn, in the same order as their fields */
const POSTURE: [keyof typeof t.rider.angles, (p: Posture) => string][] = [
  ["height", () => `${riderHeight(state.rider, saddleHeight())} cm`],
  ["trunk", ({ lean }) => `${Math.round(lean)}°`],
  ["elbow", ({ elbow }) => `${Math.round(180 - elbow)}°`],
  [
    "knee",
    ({ knee: [least, most] }) =>
      `${Math.round(180 - most)}° – ${Math.round(180 - least)}°`,
  ],
];
const postureFields = POSTURE.map(([key]) => {
  const label = () => t.rider.angles[key];
  const field = create("dd");
  byId("rider-values").append(
    create(
      "dt",
      {},
      live(label),
      explainButton(label, () => t.about.rider.angles[key]),
    ),
    field,
  );
  return field;
});
let shownPosture: Posture | null = null;

function showPosture(): void {
  const { posture } = viewer;
  if (posture === shownPosture) return;
  shownPosture = posture;
  if (!posture) return;
  POSTURE.forEach(([, text], i) => {
    postureFields[i].textContent = text(posture);
  });
}

function setupControls(): void {
  pages = new PartPages(
    byId("pane-parts"),
    partPages({
      state: () => state,
      saddleHeight,
      chooseFrame,
      choosePart,
      chooseRoad,
    }),
    lookAtPart,
  );
  const drivetrain = byId("drivetrain");
  pages.settings("gear").append(byId("gear-settings"));
  const editGeometry = create(
    "button",
    { type: "button", className: "wide" },
    live(() => t.parts.editGeometry),
  );
  editGeometry.addEventListener("click", () => selectTab("geometry"));
  pages.settings("frame").append(editGeometry);
  const simulated = byId("simulated");
  const playback = byId("playback");
  refreshers.push(
    select(simulated, {
      label: () => t.controls.effort,
      help: () => t.about.controls.effort,
      options: () => [
        ["cadence", t.controls.efforts.cadence],
        ["power", t.controls.efforts.power],
      ],
      get: () => (state.byPower ? "power" : "cadence"),
      set: (v) => {
        state.byPower = v === "power";
        restart();
      },
    }),
    checkbox(simulated, {
      label: () => t.controls.autoShift,
      help: () => t.about.controls.autoShift,
      shown: () => state.byPower && state.style === "road",
      get: () => state.autoShift,
      set: (v) => (state.autoShift = v),
    }),
  );
  const dimension = (options: SliderOptions) =>
    refreshers.push(
      slider(drivetrain, {
        ...options,
        set: (v) => {
          options.set(v);
          pages.refresh(state.style);
          update();
        },
      }),
    );
  refreshers.push(
    slider(playback, {
      label: () => t.controls.cadence,
      help: () => t.about.controls.cadence,
      min: -120,
      max: 120,
      format: (v) => `${v} ${t.units.rpm}`,
      shown: () => !state.byPower,
      get: () => state.rpm,
      set: (v) => (state.rpm = v),
    }),
    slider(playback, {
      label: () => t.controls.power,
      help: () => t.about.controls.power,
      min: 0,
      max: 1000,
      step: 10,
      format: (v) => `${v} W`,
      shown: () => state.byPower,
      get: () => state.power,
      set: (v) => (state.power = v),
    }),
    slider(playback, {
      label: () => t.controls.grade,
      help: () => t.about.controls.grade,
      min: -15,
      max: 20,
      step: 0.5,
      format: (v) => t.units.percent(decimal(v)),
      shown: () => state.byPower,
      get: () => state.grade,
      set: (v) => (state.grade = v),
    }),
    slider(playback, {
      label: () => t.controls.time,
      help: () => t.about.controls.time,
      min: 0,
      max: 200,
      step: 2,
      format: (v) => t.units.percent(String(v)),
      get: () => state.timeScale,
      set: (v) => (state.timeScale = v),
    }),
  );
  dimension({
    label: () => t.controls.chainring,
    help: () => t.about.controls.chainring,
    min: 28,
    max: 70,
    only: "track",
    format: (v) => t.units.teeth(v),
    get: () => state.chainring,
    set: (v) => (state.chainring = v),
  });
  dimension({
    label: () => t.controls.sprocket,
    help: () => t.about.controls.sprocket,
    min: 10,
    max: 25,
    format: (v) => t.units.teeth(v),
    only: "track",
    get: () => state.sprocket,
    set: (v) => (state.sprocket = v),
  });
  refreshers.push(
    select(pages.settings("crankset"), {
      label: () => t.controls.chainrings,
      help: () => t.about.controls.chainrings,
      options: () => {
        const { crankset, groupset } = state.road;
        return findGroupset(crankset ?? groupset).chainrings.map((rings, i) => [
          String(i),
          rings.toReversed().join("/"),
        ]);
      },
      only: "road",
      get: () => String(state.road.rings),
      set: (rings) => chooseRoad((road) => (road.rings = Number(rings))),
    }),
  );
  dimension({
    label: () => t.controls.links,
    help: () => t.about.controls.links,
    min: MIN_LINKS,
    max: MAX_LINKS,
    only: "track",
    get: () => state.links,
    set: (v) => (state.links = v),
  });
  dimension({
    label: () => t.controls.wear,
    help: () => t.about.controls.wear,
    min: 0,
    max: 2,
    step: 0.05,
    format: (v) => t.units.percent(decimal(v, 2)),
    only: "track",
    get: () => state.wear,
    set: (v) => (state.wear = v),
  });

  // It needs 1/100 mm on a fixed gear, as it sets the tension of the chain
  const showWheel = slider(drivetrain, {
    label: () => t.controls.wheel,
    help: () => t.about.controls.wheel,
    min: () => state.slot.min,
    max: () => state.slot.max,
    step: 0.01,
    only: "track",
    format: (v) => `${decimal(v, 2)} mm`,
    get: () => bike().params.chainStay,
    set: (v) => {
      bike().params.chainStay = v;
      update();
    },
  });
  refreshers.push(showWheel);
  /** The frame changes: the wheel has to stay in its track ends */
  const resizeSlot = (slot: AxleSlot) => {
    state.slot = slot;
    const { params } = state.bikes.track;
    params.chainStay = Math.min(Math.max(params.chainStay, slot.min), slot.max);
    state.bikes.track.preset = "";
    restart();
  };
  const slotEnd = (key: "slotFront" | "slotRear", end: "min" | "max") =>
    refreshers.push(
      slider(byId("geometry-rear"), {
        label: () => t.controls[key],
        help: () => t.about.controls[key],
        // The other end stays within the limits too
        min: MIN_CHAINSTAY + (end === "max" ? MIN_SLOT : 0),
        max: MAX_CHAINSTAY - (end === "min" ? MIN_SLOT : 0),
        only: "track",
        format: (v) => `${v} mm`,
        get: () => state.slot[end],
        set: (v) => {
          const { min, max } = state.slot;
          resizeSlot(
            end === "min"
              ? { min: v, max: Math.max(max, v + MIN_SLOT) }
              : { min: Math.min(min, v - MIN_SLOT), max: v },
          );
        },
      }),
    );
  slotEnd("slotFront", "min");
  slotEnd("slotRear", "max");
  const showSaddle = setupSaddle();
  refreshers.push(showSaddle);
  const setupGeometry = (
    parent: HTMLElement,
    key: keyof GeometryParams,
    min: number,
    max: number,
    { step = 1, unit = " mm", only }: GeometryOptions = {},
  ) =>
    slider(parent, {
      label: () => t.dimensions[key],
      help: () => t.about.dimensions[key],
      min,
      max,
      step,
      only,
      format: (v) => `${decimal(Math.round(v * 100) / 100)}${unit}`,
      get: () => bike().params[key],
      set: (v) => {
        bike().params[key] = v;
        bike().preset = "";
        showPresets();
        // The seat tube limits it
        showSaddle();
        pages.refresh(state.style);
        update();
      },
    });
  const angle = { step: 0.1, unit: "°" };
  refreshers.push(
    setupGeometry(
      byId("geometry-rear"),
      "chainStay",
      MIN_CHAINSTAY,
      MAX_CHAINSTAY,
      {
        only: "road",
      },
    ),
    setupGeometry(byId("geometry-frame"), "stack", 450, 650),
    setupGeometry(byId("geometry-frame"), "reach", 300, 450),
    setupGeometry(byId("geometry-frame"), "bbDrop", 0, 100),
    setupGeometry(byId("geometry-frame"), "seattubeCT", 350, 750),
    setupGeometry(byId("geometry-frame"), "seattubeAngle", 65, 90, angle),
    setupGeometry(byId("geometry-frame"), "headtubeAngle", 65, 90, angle),
    setupGeometry(byId("geometry-fork"), "forkLength", 300, 500),
    setupGeometry(byId("geometry-fork"), "forkOffset", 0, 70),
    setupGeometry(byId("geometry-fork"), "lowerHeadset", 0, 20),
    setupGeometry(pages.settings("wheels"), "tireWidth", 20, 40),
    setupGeometry(pages.settings("crankset"), "crankLength", 155, 185, {
      step: 2.5,
    }),
  );

  setupCockpit();
  setupRider();

  const display = byId("display");
  const toggle = (key: "frame" | "wheels" | "debug") =>
    checkbox(display, {
      label: () => t.controls[key],
      help: key === "debug" ? () => t.about.controls.debug : undefined,
      get: () => state[key],
      set: (v) => {
        state[key] = v;
        viewer.invalidate();
      },
    });
  refreshers.push(toggle("frame"), toggle("wheels"), toggle("debug"));
  byId("preset").after(
    explainButton(
      () => t.bikeModel,
      () => t.about.preset,
    ),
  );
  byId("fit-text").after(
    explainButton(
      () => t.chainTension,
      () => t.about.fit,
    ),
  );
  setupExplanations();
  byId("paint").addEventListener("input", (e) => {
    bike().paint = (e.target as HTMLInputElement).value;
    showPresets();
    update();
  });
  byId("play").addEventListener("click", playPause);
  byId("undo").addEventListener("click", undo);
  byId("redo").addEventListener("click", redo);
  byId("restore").addEventListener("click", () => {
    const { model } = bike();
    const origin = PRESETS.find((p) => p.model === model);
    if (origin) applyPreset(origin.name);
    byId("preset").focus();
  });

  refreshers.push(
    select(byId("language"), {
      label: () => t.language,
      options: () => LANGUAGES,
      get: currentLanguage,
      set: (v) => chooseLanguage(v as Language),
    }),
  );

  viewer.onTarget = () => {
    state.followPin = false;
    refresh();
  };

  finder = new FinderUi(
    byId("finder"),
    () => geometry.wheelRadius,
    (found) => {
      state.style = "track";
      state.sprocket = found.sprocket;
      state.links = found.links;
      state.wear = 0;
      state.chainring = found.chainring;
      bike().params.chainStay = found.chainstay;
      restart();
    },
    (min, max) => {
      if (max - min >= MIN_SLOT) resizeSlot({ min, max });
    },
  );
  refreshers.push(() => finder.setSlot(state.slot.min, state.slot.max));
  byId("preset").addEventListener("change", (e) =>
    applyPreset((e.target as HTMLSelectElement).value),
  );
  byId("open-finder").addEventListener("click", () => {
    finder.toggle();
    if (finder.state.open) byId("finder").focus();
  });
  byId("fit-button").addEventListener("click", () => {
    const fit = findTightChain();
    if (!fit) return;
    state.links = fit.links;
    bike().params.chainStay = fit.chainstay;
    restart();
  });
  byId("reset").addEventListener("click", () => {
    viewer.setView("bike");
    start(defaultState(state.style));
    // Without a change, it would undo the previous one
    const undone = record() ? { label: t.undo, run: undo } : undefined;
    notify(t.resetDone, undone);
  });
  setupExport(
    {
      ready: () => viewer.ready(),
      drawing: exportedBike,
      model: () => viewer.model(bikeName),
    },
    notify,
    progress,
  );
  byId("share").addEventListener("click", () => void share());
  for (const button of document.querySelectorAll<HTMLElement>("[data-style]")) {
    button.addEventListener("click", () => {
      state.style = button.dataset.style as BikeStyle;
      restart();
    });
  }
  for (const button of document.querySelectorAll<HTMLElement>("[data-view]")) {
    button.addEventListener("click", () => {
      state.followPin = false;
      refresh();
      viewer.setView(button.dataset.view as ViewName);
    });
  }
  byId("follow").addEventListener("click", () => {
    state.followPin = !state.followPin;
    refresh();
    viewer.invalidate();
  });
  setupKeys({
    playPause,
    undo,
    redo,
    help: setupHelp(),
    shoot: shooting.toggle,
  });
  // They reach the document last: the state is already the new one
  for (const type of ["change", "click", "keyup"]) {
    document.addEventListener(type, (e) => record(e.target));
  }
  showChanges();
}

const shifter = new Shifter(byId("gears"), ({ ring, cog }) => {
  // The rider takes the levers back
  if (state.autoShift) {
    state.autoShift = false;
    refresh();
  }
  Object.assign(state.road, { ring, cog });
  update();
});

const hud = new Hud(byId("hud"));

/** Tensions of the runs of the chain, N, smoothed to be readable */
const tensions = [0, 0];

function smoothTensions(elapsed: number): number[] {
  const blend = 1 - Math.exp(-elapsed / 250);
  const { upperTension, lowerTension } = drive();
  [upperTension, lowerTension].forEach((tension, i) => {
    tensions[i] += (tension - tensions[i]) * blend;
  });
  return tensions.map((tension) => Math.round(tension));
}

function showHud(elapsed: number): void {
  const track = state.style === "track";
  const { track: fixed, road } = simulation;
  const wheelSpeed = state.paused ? 0 : drive().pose.wheelSpeed;
  const [chainring, cog] = track
    ? [state.chainring, state.sprocket]
    : [parts.chainrings[road.ring].teeth, parts.cassette[road.cog].teeth];
  const ratio = chainring / cog;
  const development = (ratio * 2 * Math.PI * geometry.wheelRadius) / 1000;
  const values: HudValues["values"] = {
    gear: `${chainring} × ${cog}`,
    ratio: decimal(ratio, 2),
    development: `${decimal(development, 2)} m`,
  };
  const alerts: string[] = [];
  const debug: string[] = [];
  if (track) {
    const [single, both] = computeSkidPatches(chainring, state.sprocket);
    values.skids = t.hud.skidPatches(single, both);
    if (fixed.status === "short") alerts.push(t.hud.chainShort);
    else {
      const [upper, lower] = smoothTensions(elapsed);
      values.tensions = `${upper} / ${lower} N`;
    }
    if (state.byPower) {
      const shown = state.paused ? 0 : 1;
      const rpm = (shown * fixed.crankSpeed * 30) / Math.PI;
      // + 0 turns -0 into 0
      values.cadence = `${Math.round(rpm) + 0} ${t.units.rpm}`;
      values.power = `${Math.round(shown * fixed.power) + 0} W`;
    }
    if (fixed.status === "loose") alerts.push(t.hud.chainLoose);
    if (state.debug) debug.push(...fixed.debug);
  } else {
    const rpm = state.paused ? 0 : (road.crankSpeed * 30) / Math.PI;
    const [upper, lower] = smoothTensions(elapsed);
    values.cadence = `${Math.round(rpm) + 0} ${t.units.rpm}`;
    values.tensions = `${upper} / ${lower} N`;
    if (state.byPower) {
      const { power } = ride.values(road, geometry.wheelRadius);
      values.power = `${state.paused ? 0 : Math.round(power)} W`;
    }
    if (road.rubbing) alerts.push(t.hud.rubbing);
    if (road.slack > 0) alerts.push(t.hud.gearLoose);
    if (road.slack < 0) alerts.push(t.hud.gearShort);
    shifter.show(parts, state.road, { ring: road.ring, cog: road.cog });
    if (state.debug) {
      debug.push(
        t.debug.links(simulation.links),
        t.debug.lowerRun(road.lowerTension.toFixed(0)),
      );
    }
  }
  if (state.byPower && !state.paused && state.power > 0) {
    const { stalled, moving, crankSpeed, pose } = drive();
    const cadence = (crankSpeed * 30) / Math.PI;
    // Legs which rest behind a fast wheel are not slow
    const pushed = track || crankSpeed * road.ratio > 0.97 * pose.wheelSpeed;
    if (stalled) alerts.push(t.hud.stalled);
    else if (moving && pushed && cadence < HARD_CADENCE) {
      alerts.push(t.hud.hardGear);
    }
  }
  if (state.debug) {
    debug.push(
      t.debug.lastDraw(decimal(viewer.drawDuration, 1)),
      t.debug.fps((elapsed > 0 ? 1000 / elapsed : 0).toFixed(0)),
    );
  }
  // + 0 turns -0 into 0
  const speed =
    Math.round((wheelSpeed * geometry.wheelRadius * 36) / 1000) / 10 + 0;
  hud.show({ speed: `${decimal(speed, 1)} km/h`, values, alerts, debug });
}

const viewButtons = [
  ...document.querySelectorAll<HTMLElement>("#views button"),
];
let shownView: string | null | undefined;

/** The button of the current view, none once the camera was moved */
function showView(): void {
  const view = state.followPin ? "follow" : viewer.named;
  if (view === shownView) return;
  shownView = view;
  for (const button of viewButtons) {
    const active = (button.dataset.view ?? "follow") === view;
    button.setAttribute("aria-pressed", String(active));
    // On a phone the views do not fit: this one has to be seen
    if (active) button.scrollIntoView({ block: "nearest", inline: "nearest" });
  }
}

let gpsTime = -Infinity;

function showGps(now: number): void {
  if (state.style !== "road" || now - gpsTime < GPS_PERIOD) return;
  gpsTime = now;
  const values = ride.values(simulation.road, geometry.wheelRadius);
  // As on the panel, nothing moves during a pause
  if (state.paused) Object.assign(values, { speed: 0, cadence: 0, power: 0 });
  viewer.showRide(values);
}

/** Keeps a good cadence, once the previous shift is done */
function shiftByItself(): void {
  const { road } = simulation;
  if (!state.byPower || !state.autoShift || state.style !== "road") return;
  if (!road.moving && !road.stalled) return;
  const { ring, cog } = state.road;
  if (road.ring !== ring || road.cog !== cog) return;
  const gear = chooseGear(parts, { ring, cog }, road.pose.wheelSpeed);
  if (gear.ring === ring && gear.cog === cog) return;
  Object.assign(state.road, gear);
  update();
}

let previous = performance.now();

function frame(now: number): void {
  const elapsed = now - previous;
  previous = now;
  const running = !state.paused && state.timeScale > 0;
  const { moving: coasting, stalled } = drive();
  const pedalling = state.byPower
    ? state.power > 0 && !stalled
    : state.rpm !== 0;
  const moving = running && (pedalling || coasting);
  // A stopped bike has to feel the slope or the gear which change
  if ((moving || (running && state.byPower)) && elapsed > 0) {
    const dt = Math.min(elapsed, MAX_FRAME) / 1000;
    simulation.step(
      state.style,
      (dt * state.timeScale) / 100,
      effort(),
      state.debug ? currentLanguage() : null,
    );
  }
  if (running) shiftByItself();
  // It stays still on the track bike
  ride.roll(simulation.takeTurn(), geometry.wheelRadius);
  showGps(now);
  viewer.render(
    elapsed,
    drive().pose,
    simulation.road,
    {
      frame: state.frame,
      wheels: state.wheels,
      debug: state.debug,
      marked: state.followPin,
    },
    { moving, following: state.followPin },
  );
  showHud(elapsed);
  showView();
  showPosture();
  requestAnimationFrame(frame);
}

let layout = () => {};
const { shooting, refresh: refreshShooting } = setupShooting({
  viewer,
  layout: () => layout(),
  name: bikeName,
  following: () => state.followPin,
  notify,
  progress,
});
refreshers.push(refreshShooting);

translatePage();
setupControls();
restart();
simulation.reset(effort());
// The other bikes, once the first one does not need the processor any more. It
// takes more than a minute on a phone, whose heat then slows the images down:
// there, a bike is only computed when it is chosen.
if (!PHONE) void viewer.ready().then(prepareCarbon);
// What is written again with each value of the state
onLanguage(() => {
  refresh();
  showName();
  showGeometry(bike().params);
  showFit();
});
layout = setupPanels(shooting.setInsets);
// Nothing is empty any more in the panels
document.documentElement.classList.remove("starting");
if (opened) showShared(opened);
else notify(t.wrongLink);
setInterval(updateAddress, ADDRESS_PERIOD);
// Another link was put in the address of the page
window.addEventListener("hashchange", () => {
  const shared = readAddress();
  address = location.hash.slice(1);
  if (!shared) {
    // The address of the bike which stays comes back
    notify(t.wrongLink);
    return;
  }
  start(shared.state);
  showShared(shared);
  record();
});
requestAnimationFrame(frame);
