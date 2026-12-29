import { t } from "../i18n/i18n.ts";
import { PHONE } from "../view/device.ts";
import { filmType } from "../view/film.ts";
import {
  FORMATS,
  around,
  frameIn,
  imageSize,
  type Format,
} from "../view/frame.ts";
import type { Viewer } from "../view/viewer.ts";
import { byId, select, type Refresh } from "./controls.ts";
import { download, fileName } from "./export.ts";
import { isDialogOpen } from "./keys.ts";
import type { Insets } from "./panel.ts";
import type { Progress } from "./progress.ts";

type Kind = "photo" | "film";

/** Smallest side of the files, pixels */
const SIZES = {
  photo: { 1080: "1080p", 1440: "1440p", 2160: "4K" },
  film: { 720: "720p", 1080: "1080p" },
};
/** Of a whole turn around the bike, s */
const TURNS = [5, 10, 15, 20, 30];
/** Between two updates of the time of the film, ms */
const CLOCK = 200;
/** Usual time of an image of the long exposure, ms; only for its bar */
const IMAGE = 30;

interface Shooting {
  /** Enters the mode, or leaves it */
  toggle: () => void;
  /** To call with what is hidden on each side of the scene */
  setInsets: (insets: Insets) => void;
}

interface Options {
  viewer: Viewer;
  /** Computes the insets again */
  layout: () => void;
  /** Of the bike */
  name: () => string;
  following: () => boolean;
  notify: (text: string) => void;
  progress: Progress;
}

/** Photos and videos of the bike: only the image and its settings are shown */
export function setupShooting({
  viewer,
  layout,
  name,
  following,
  notify,
  progress,
}: Options): { shooting: Shooting; refresh: Refresh } {
  const root = document.documentElement;
  const frame = byId("frame");
  const shutter = byId<HTMLButtonElement>("shutter");
  const settings = byId("shooting-settings");
  const kinds = [...settings.querySelectorAll<HTMLElement>("[data-shot]")];
  const options = byId("shooting-options");
  let active = false;
  let kind: Kind = "photo";
  let format: Format = innerWidth > innerHeight ? "16:9" : "4:5";
  const sizes = { photo: PHONE ? 1080 : 2160, film: PHONE ? 720 : 1080 };
  /** Whole turn, or the camera is moved by hand */
  let turning = true;
  let seconds = 10;
  let working = false;
  /** Of the film which is made */
  let stop: AbortController | null = null;
  /** When it started, ms */
  let started: number | null = null;

  const list = (names: Record<string, string>): [string, string][] =>
    Object.entries(names);
  const refreshers = [
    select(options, {
      label: () => t.shooting.format,
      options: () => Object.keys(FORMATS).map((key) => [key, key]),
      get: () => format,
      set: (v) => {
        format = v as Format;
        layout();
      },
    }),
    select(options, {
      label: () => t.shooting.size,
      options: () => list(SIZES[kind]),
      get: () => String(sizes[kind]),
      set: (v) => (sizes[kind] = Number(v)),
    }),
    select(options, {
      label: () => t.shooting.camera,
      shown: () => kind === "film",
      options: () => list(t.shooting.cameras),
      get: () => (turning ? "turn" : "free"),
      set: (v) => {
        turning = v === "turn";
        refresh();
      },
    }),
    select(options, {
      label: () => t.shooting.duration,
      shown: () => kind === "film" && turning,
      options: () => TURNS.map((s) => [String(s), t.shooting.seconds(s)]),
      get: () => String(seconds),
      set: (v) => (seconds = Number(v)),
    }),
  ];

  const showShutter = () => {
    shutter.disabled = working && !stop;
    shutter.classList.toggle("recording", stop !== null);
    shutter.textContent = !stop
      ? t.shooting[kind === "photo" ? "take" : "record"]
      : started === null
        ? t.shooting.stop
        : t.shooting.stopAfter(
            Math.floor((performance.now() - started) / 1000),
          );
  };
  const refresh = () => {
    for (const show of refreshers) show();
    for (const button of kinds) {
      button.setAttribute("aria-pressed", String(button.dataset.shot === kind));
    }
    root.classList.toggle("filming", active && kind === "film");
    settings.inert = working;
    showShutter();
  };

  const photo = async () => {
    const task = progress.start(t.shooting.exposing);
    // The one which is in front of the camera: it may be changed meanwhile
    let bike: string | undefined;
    try {
      const blob = await viewer.photo(
        imageSize(format, sizes.photo),
        following(),
        (share) => {
          bike ??= name();
          task.step("", share, IMAGE);
        },
      );
      download(fileName(bike ?? name(), "png"), blob, blob.type);
    } finally {
      task.end();
    }
  };
  const film = async () => {
    stop = new AbortController();
    showShutter();
    const clock = setInterval(showShutter, CLOCK);
    try {
      const blob = await viewer.film(
        imageSize(format, sizes.film),
        turning ? 1000 * seconds : null,
        stop.signal,
        () => (started = performance.now()),
      );
      if (!blob) return;
      const extension = blob.type === "video/mp4" ? "mp4" : "webm";
      download(fileName(name(), extension), blob, blob.type);
    } finally {
      clearInterval(clock);
      stop = started = null;
    }
  };
  const shoot = async () => {
    if (stop) return stop.abort();
    if (working) return;
    working = true;
    refresh();
    try {
      await (kind === "photo" ? photo() : film());
    } catch (error) {
      console.error(error);
      notify(t.shooting.failed);
    } finally {
      working = false;
      refresh();
      // It was disabled during a photo
      if (document.activeElement === document.body) shutter.focus();
    }
  };

  const toggle = () => {
    if (working) return;
    active = !active;
    root.classList.toggle("shooting", active);
    refresh();
    layout();
    if (active) shutter.focus();
    else byId("shoot").focus();
  };

  const canFilm = filmType() !== null;
  for (const button of kinds) {
    button.hidden = button.dataset.shot === "film" && !canFilm;
    button.addEventListener("click", () => {
      kind = button.dataset.shot as Kind;
      refresh();
    });
  }
  shutter.addEventListener("click", () => void shoot());
  byId("shoot").addEventListener("click", toggle);
  byId("leave-shooting").addEventListener("click", toggle);
  document.addEventListener("keydown", (e) => {
    if (!active || e.key !== "Escape" || e.defaultPrevented) return;
    // It closes the list of a field, or the help
    if (e.target instanceof HTMLSelectElement || isDialogOpen()) return;
    // The finder, which is hidden, stays open
    e.preventDefault();
    if (stop) stop.abort();
    else toggle();
  });
  // The browser does not draw any more
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stop?.abort();
  });

  return {
    refresh,
    shooting: {
      toggle,
      setInsets(insets) {
        frame.hidden = !active;
        if (!active) {
          viewer.setFrame(null);
          viewer.setInsets(insets);
          return;
        }
        const page = { width: innerWidth, height: innerHeight };
        const image = frameIn(page, insets, format);
        for (const key of ["left", "top", "width", "height"] as const) {
          frame.style[key] = `${image[key]}px`;
        }
        viewer.setInsets(around(page, image), true);
        viewer.setFrame(image);
      },
    },
  };
}
