import type { Object3D } from "three";
import {
  createDrawing,
  type DrawingJob,
  type DrawingOptions,
} from "../cad/drawing.ts";
import { toGlb } from "../cad/model.ts";
import type { TraceJob, Tracing, ViewSide } from "../cad/outlines.ts";
import { t } from "../i18n/i18n.ts";
import { byId, checkbox } from "./controls.ts";
import { type Progress, type Task, painted } from "./progress.ts";

/** What the drawing needs to know about the bike which is shown */
export type ExportedBike = Omit<DrawingJob, keyof DrawingOptions | "tracing"> &
  Pick<TraceJob, "solids" | "axis">;

const VIEWS: ViewSide[] = ["side", "front", "rear", "top"];

/** Usual time of the steps, ms; only for the progress bar */
const COLLECT = 300;
const VIEW = 700;
const WRITE = 300;

function trace(
  job: TraceJob,
  onView: (view: ViewSide) => void,
): Promise<Tracing> {
  const worker = new Worker(
    new URL("../cad/outline-worker.ts", import.meta.url),
    { type: "module" },
  );
  return new Promise<Tracing>((resolve, reject) => {
    worker.onmessage = ({ data }: MessageEvent<ViewSide | Tracing>) =>
      typeof data === "string" ? onView(data) : resolve(data);
    worker.onerror = (event) => reject(new Error(event.message));
    worker.postMessage(job);
  }).finally(() => worker.terminate());
}

export function download(name: string, content: BlobPart, type: string): void {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = Object.assign(document.createElement("a"), {
    href: url,
    download: name,
  });
  link.click();
  // The browser reads it after the click
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Letters, digits and dashes only */
export const fileName = (name: string, extension: string): string =>
  `${name
    .normalize("NFD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .toLowerCase()}.${extension}`;

interface ExportSources {
  /** Once the bike which was asked for is built */
  ready: () => Promise<void>;
  /** For the DXF drawing */
  drawing: () => Promise<ExportedBike>;
  /** For the glTF file; its name is the one of the bike */
  model: () => Promise<Object3D>;
}

/** Menu which makes files of the bike for other programs */
export function setupExport(
  sources: ExportSources,
  notify: (text: string) => void,
  progress: Progress,
): void {
  const chosen = new Set<ViewSide>(VIEWS);
  const dimensions = { geometry: true, sizes: true };
  const options = byId("export-options");
  const button = byId<HTMLButtonElement>("export-button");
  const working = new Set<HTMLButtonElement>();
  for (const view of VIEWS) {
    checkbox(options, {
      label: () => t.views[view],
      get: () => chosen.has(view),
      set: (v) => {
        if (v) chosen.add(view);
        else chosen.delete(view);
        button.disabled = working.has(button) || !chosen.size;
      },
    })();
  }
  for (const key of ["geometry", "sizes"] as const) {
    checkbox(byId("export-dimensions"), {
      label: () => t.drawing[key],
      help: () => t.about.drawing[key],
      get: () => dimensions[key],
      set: (v) => (dimensions[key] = v),
    })();
  }
  /** Makes a file at each click, and tells when it takes time or fails */
  const onClick = (
    button: HTMLButtonElement,
    label: () => string,
    enabled: () => boolean,
    title: () => string,
    make: (task: Task) => Promise<void>,
  ) =>
    button.addEventListener("click", async () => {
      const { activeElement } = document;
      working.add(button);
      button.disabled = true;
      button.textContent = t.drawing.working;
      // Its own card comes first
      await sources.ready();
      const task = progress.start(title());
      try {
        await make(task);
      } catch (error) {
        console.error(error);
        notify(t.drawing.failed);
      } finally {
        task.end();
      }
      working.delete(button);
      button.textContent = label();
      button.disabled = !enabled();
      // It lost the focus while it was disabled
      if (
        activeElement === button &&
        document.activeElement === document.body
      ) {
        button.focus();
      }
    });
  onClick(
    button,
    () => t.drawing.make,
    () => chosen.size > 0,
    () => t.progress.drawing,
    async (task) => {
      const views = VIEWS.filter((view) => chosen.has(view));
      const total = COLLECT + VIEW * views.length + WRITE;
      let done = 0;
      const step = (label: string, time: number) => {
        done += time;
        task.step(label, done / total, time);
        return painted();
      };
      await step(t.progress.collect, COLLECT);
      const { solids, axis, ...bike } = await sources.drawing();
      const options = { views, ...dimensions };
      const tracing = await trace(
        { solids, axis, views },
        (view) => void step(t.progress.view(t.views[view]), VIEW),
      );
      await step(t.progress.write, WRITE);
      download(
        fileName(bike.name, "dxf"),
        createDrawing({ ...bike, ...options, tracing }),
        "image/vnd.dxf",
      );
    },
  );
  onClick(
    byId<HTMLButtonElement>("export-model"),
    () => t.drawing.makeModel,
    () => true,
    () => t.progress.model,
    async (task) => {
      task.step(t.progress.collect, 0.3, COLLECT);
      await painted();
      const model = await sources.model();
      task.step(t.progress.write, 1, 2 * COLLECT);
      await painted();
      const file = await toGlb(model);
      download(fileName(model.name, "glb"), file, "model/gltf-binary");
    },
  );
}
