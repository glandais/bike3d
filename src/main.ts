import "./main.css";
import { FinderUi } from "./finder/ui.ts";
import { calculateChainstay } from "./finder/finder.ts";
import {
  computeGeometry,
  geometryWarnings,
  type BikeGeometry,
  type BikeStyle,
  type GeometryParams,
} from "./geometry.ts";
import { PRESETS, fitChain } from "./presets.ts";
import { computeSkidPatches } from "./sim/chain.ts";
import { CASSETTE, DerailleurDrive } from "./sim/derailleur.ts";
import { FixedDrive } from "./sim/fixed.ts";
import { createState, type State } from "./state.ts";
import {
  byId,
  checkbox,
  color,
  create,
  slider,
  type Refresh,
  type SliderOptions,
} from "./ui/controls.ts";
import { setupPanels } from "./ui/panel.ts";
import type { ViewName } from "./view/camera.ts";
import { Viewer } from "./view/viewer.ts";

const MIN_CHAINSTAY = 350;
const MAX_CHAINSTAY = 450;
/** A tab in the background does not catch up, ms */
const MAX_FRAME = 100;

let state: State = createState();
let geometry: BikeGeometry;
const fixed = new FixedDrive();
const derailleur = new DerailleurDrive();
const viewer = new Viewer(byId("scene"));
const refreshers: Refresh[] = [];

const bike = () => state.bikes[state.style];
const drive = () => (state.style === "track" ? fixed : derailleur);
const cog = () =>
  state.style === "track" ? state.sprocket : CASSETTE[state.gear];

/** To call after each change of the dimensions */
function update(): void {
  const { params, chainring, paint } = bike();
  geometry = computeGeometry(params);
  if (state.style === "track") {
    const { sprocket, links, wear } = state;
    fixed.configure(geometry, { chainring, sprocket, links, wear: wear / 100 });
  } else {
    derailleur.configure(geometry, chainring, state.gear);
  }
  viewer.update({
    style: state.style,
    params: { ...params },
    geometry,
    chainring,
    sprocket: state.sprocket,
    gear: state.gear,
    cageAngle: derailleur.cageAngle,
    paint,
  });
  document.documentElement.style.setProperty("--accent", paint);
  showGeometry(params);
  showFit();
}

function showGeometry(params: GeometryParams): void {
  const mm = (v: number) => `${Math.round(v)} mm`;
  const values: [string, string][] = [
    ["Wheelbase", mm(geometry.wheelbase)],
    ["Front center", mm(geometry.frontCenter)],
    ["Trail", mm(geometry.trail)],
    ["Head tube", mm(geometry.headTubeLength)],
    ["Effective top tube", mm(geometry.effectiveTopTube)],
    ["Bottom bracket height", mm(geometry.bbHeight)],
  ];
  byId("values").replaceChildren(
    ...values.flatMap(([label, value]) => [
      create("dt", {}, label),
      create("dd", {}, value),
    ]),
  );
  byId("warnings").replaceChildren(
    ...geometryWarnings(params, geometry).map((text) => create("li", {}, text)),
  );
}

/** Chainstay for a tensioned chain: 0.2 mm less than a taut one */
function idealChainstay(): number | null {
  const { sprocket, links, wear } = state;
  const ideal = calculateChainstay(
    bike().chainring,
    sprocket,
    links,
    wear / 100,
  );
  return ideal && Math.round(ideal * 100) / 100;
}

function showFit(): void {
  if (state.style !== "track") return;
  const ideal = idealChainstay();
  const slack = ideal === null ? -Infinity : ideal - bike().params.chainStay;
  const reachable =
    ideal !== null && ideal >= MIN_CHAINSTAY && ideal <= MAX_CHAINSTAY;
  let text = "Chain well tensioned";
  if (slack < -0.15) text = "Chain too short";
  else if (slack > 0.3) text = "Chain loose";
  if (Math.abs(slack) > 0.05 && ideal) text += `, tight at ${ideal} mm`;
  byId("fit-text").textContent = text;
  byId<HTMLButtonElement>("fit-button").disabled =
    !reachable || Math.abs(slack) < 0.005;
}

function showPresets(): void {
  byId("preset").replaceChildren(
    new Option(`Custom ${state.style} bike`, ""),
    ...PRESETS.filter(({ style }) => style === state.style).map(
      ({ name, size, year, kind }) =>
        new Option(`${name}, ${size} (${year}, ${kind})`, name),
    ),
  );
  byId<HTMLSelectElement>("preset").value = bike().preset;
}

/** Puts a real bike, with its drivetrain; an empty name restores the defaults */
function applyPreset(name: string): void {
  const defaults = createState().bikes[state.style];
  const preset = PRESETS.find((p) => p.name === name);
  const { params, chainring } = preset ?? defaults;
  Object.assign(bike(), { params: { ...params }, chainring, preset: name });
  if (preset?.sprocket) {
    const { sprocket } = preset;
    const { links, chainstay } = fitChain(
      chainring,
      sprocket,
      params.chainStay,
    );
    Object.assign(state, { sprocket, links, wear: 0 });
    bike().params.chainStay = chainstay;
  } else if (state.style === "track") {
    const { sprocket, links, wear } = createState();
    Object.assign(state, { sprocket, links, wear });
  }
  restart();
}

function refresh(): void {
  showPresets();
  for (const show of refreshers) show();
  for (const element of document.querySelectorAll<HTMLElement>("[data-only]")) {
    element.hidden = element.dataset.only !== state.style;
  }
  for (const button of document.querySelectorAll<HTMLElement>("[data-style]")) {
    button.setAttribute(
      "aria-pressed",
      String(button.dataset.style === state.style),
    );
  }
}

/** New state: everything has to be shown again */
function restart(): void {
  refresh();
  update();
  viewer.invalidate();
}

function setupControls(): void {
  const drivetrain = byId("drivetrain");
  const dimension = (options: SliderOptions) =>
    refreshers.push(
      slider(drivetrain, {
        ...options,
        set: (v) => {
          options.set(v);
          update();
        },
      }),
    );
  refreshers.push(
    slider(drivetrain, {
      label: "Cadence",
      min: -120,
      max: 120,
      format: (v) => `${v} rpm`,
      get: () => state.rpm,
      set: (v) => (state.rpm = v),
    }),
    slider(drivetrain, {
      label: "Time",
      min: 0,
      max: 200,
      step: 2,
      format: (v) => `${v}%`,
      get: () => state.timeScale,
      set: (v) => (state.timeScale = v),
    }),
  );
  dimension({
    label: "Chainring",
    min: 28,
    max: 70,
    format: (v) => `${v}T`,
    get: () => bike().chainring,
    set: (v) => (bike().chainring = v),
  });
  dimension({
    label: "Sprocket",
    min: 10,
    max: 25,
    format: (v) => `${v}T`,
    only: "track",
    get: () => state.sprocket,
    set: (v) => (state.sprocket = v),
  });
  dimension({
    label: "Cassette",
    min: 0,
    max: CASSETTE.length - 1,
    format: (v) => `${CASSETTE[v]}T`,
    only: "road",
    get: () => state.gear,
    set: (v) => (state.gear = v),
  });
  dimension({
    label: "Chain links",
    min: 80,
    max: 130,
    only: "track",
    get: () => state.links,
    set: (v) => (state.links = v),
  });
  dimension({
    label: "Chain wear",
    min: 0,
    max: 2,
    step: 0.05,
    format: (v) => `${v.toFixed(2)}%`,
    only: "track",
    get: () => state.wear,
    set: (v) => (state.wear = v),
  });

  // The chainstay needs 1/100 mm on a fixed gear: it sets the chain tension
  const showFine = slider(drivetrain, {
    label: "Chainstay, fine",
    min: 0,
    max: 0.99,
    step: 0.01,
    only: "track",
    format: () => `${bike().params.chainStay.toFixed(2)} mm`,
    get: () => bike().params.chainStay % 1,
    set: (v) => {
      const { params } = bike();
      params.chainStay = Math.floor(params.chainStay) + v;
      bike().preset = "";
      showPresets();
      showCoarse();
      update();
    },
  });
  const setupGeometry = (
    key: keyof GeometryParams,
    label: string,
    min: number,
    max: number,
    { step = 1, unit = " mm" } = {},
  ) =>
    slider(byId("geometry"), {
      label,
      min,
      max,
      step,
      format: (v) => `${Math.round(v * 100) / 100}${unit}`,
      get: () => bike().params[key],
      set: (v) => {
        bike().params[key] = v;
        bike().preset = "";
        showPresets();
        update();
        if (key === "chainStay") showFine();
      },
    });
  const angle = { step: 0.1, unit: "°" };
  const showCoarse = setupGeometry(
    "chainStay",
    "Chainstay",
    MIN_CHAINSTAY,
    MAX_CHAINSTAY,
  );
  refreshers.push(
    showFine,
    showCoarse,
    setupGeometry("stack", "Stack", 450, 650),
    setupGeometry("reach", "Reach", 300, 450),
    setupGeometry("bbDrop", "Bottom bracket drop", 0, 100),
    setupGeometry("seattubeCT", "Seat tube (C-T)", 350, 750),
    setupGeometry("seattubeAngle", "Seat tube angle", 65, 90, angle),
    setupGeometry("headtubeAngle", "Head tube angle", 65, 90, angle),
    setupGeometry("forkLength", "Fork length, straight line", 300, 500),
    setupGeometry("forkOffset", "Fork offset", 0, 70),
    setupGeometry("lowerHeadset", "Lower headset cup", 0, 20),
    setupGeometry("tireWidth", "Mounted tire width", 20, 40),
    setupGeometry("crankLength", "Crank length", 155, 185, { step: 2.5 }),
  );

  const display = byId("display");
  const toggle = (
    label: string,
    key: "paused" | "frame" | "wheels" | "debug" | "followPin",
  ) =>
    checkbox(display, {
      label,
      get: () => state[key],
      set: (v) => {
        state[key] = v;
        viewer.invalidate();
      },
    });
  refreshers.push(
    toggle("Paused", "paused"),
    toggle("Follow a pin of the chain", "followPin"),
    toggle("Chain load and geometry lines", "debug"),
    toggle("Frame", "frame"),
    toggle("Wheels", "wheels"),
    color(display, {
      label: "Paint",
      get: () => bike().paint,
      set: (v) => {
        bike().paint = v;
        update();
      },
    }),
  );

  const finder = new FinderUi(
    byId("finder"),
    () => geometry.wheelRadius,
    (found) => {
      state.style = "track";
      state.sprocket = found.sprocket;
      state.links = found.links;
      state.wear = 0;
      bike().chainring = found.chainring;
      bike().params.chainStay = found.chainstay;
      bike().preset = "";
      restart();
    },
  );
  byId("preset").addEventListener("change", (e) =>
    applyPreset((e.target as HTMLSelectElement).value),
  );
  byId("open-finder").addEventListener("click", () => finder.toggle());
  byId("fit-button").addEventListener("click", () => {
    const ideal = idealChainstay();
    if (ideal) bike().params.chainStay = ideal;
    bike().preset = "";
    restart();
  });
  byId("reset").addEventListener("click", () => {
    state = createState(state.style);
    fixed.reset();
    viewer.setView("bike");
    restart();
  });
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
}

const hud = byId("hud");

function showHud(fps: number): void {
  const { chainring } = bike();
  const wheelSpeed = state.paused ? 0 : drive().pose.wheelSpeed;
  const ratio = chainring / cog();
  const development = (ratio * 2 * Math.PI * geometry.wheelRadius) / 1000;
  const lines = [
    `${((wheelSpeed * geometry.wheelRadius * 3.6) / 1000).toFixed(1)} km/h`,
    `${chainring} × ${cog()} = ${ratio.toFixed(2)}, ${development.toFixed(2)} m`,
  ];
  if (state.style === "track") {
    const [single, both] = computeSkidPatches(chainring, state.sprocket);
    lines.push(`Skid patches: ${single}, ${both} with both feet`);
  }
  if (state.debug) {
    lines.push("");
    if (state.style === "track") lines.push(...fixed.debugLines());
    else lines.push(`Chain links: ${derailleur.links}`);
    lines.push(
      `Last draw: ${viewer.drawDuration.toFixed(1)} ms`,
      `FPS: ${fps.toFixed(0)}`,
    );
  }
  lines.forEach((text, i) => {
    const line = hud.children[i] ?? hud.appendChild(create("div"));
    if (line.textContent !== text) line.textContent = text;
  });
  while (hud.children.length > lines.length) hud.lastChild!.remove();
}

let previous = performance.now();

function frame(now: number): void {
  const elapsed = now - previous;
  previous = now;
  const moving = !state.paused && state.timeScale > 0 && state.rpm !== 0;
  if (moving && elapsed > 0) {
    const dt = Math.min(elapsed, MAX_FRAME) / 1000;
    drive().step((dt * state.timeScale) / 100, state.rpm);
  }
  viewer.render(
    elapsed,
    drive().pose,
    {
      frame: state.frame,
      wheels: state.wheels,
      debug: state.debug,
      marked: state.followPin,
    },
    { moving, following: state.followPin },
  );
  showHud(elapsed > 0 ? 1000 / elapsed : 0);
  requestAnimationFrame(frame);
}

setupControls();
restart();
setupPanels((left, right) => viewer.setInsets(left, right));
requestAnimationFrame(frame);
