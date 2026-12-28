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

/** What the drawing needs to know about the bike which is shown */
export type ExportedBike = Omit<DrawingJob, keyof DrawingOptions | "tracing"> &
  Pick<TraceJob, "solids" | "axis">;

const VIEWS: ViewSide[] = ["side", "front", "rear", "top"];

function trace(job: TraceJob): Promise<Tracing> {
  const worker = new Worker(
    new URL("../cad/outline-worker.ts", import.meta.url),
    { type: "module" },
  );
  return new Promise<Tracing>((resolve, reject) => {
    worker.onmessage = ({ data }: MessageEvent<Tracing>) => resolve(data);
    worker.onerror = (event) => reject(new Error(event.message));
    worker.postMessage(job);
  }).finally(() => worker.terminate());
}

function download(name: string, content: BlobPart, type: string): void {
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
  /** For the DXF drawing */
  drawing: () => Promise<ExportedBike>;
  /** For the glTF file; its name is the one of the bike */
  model: () => Promise<Object3D>;
}

/** Menu which makes files of the bike for other programs */
export function setupExport(
  sources: ExportSources,
  notify: (text: string) => void,
): void {
  const chosen = new Set<ViewSide>(VIEWS);
  const dimensions = { geometry: true, sizes: true };
  const options = byId("export-options");
  const button = byId<HTMLButtonElement>("export-button");
  for (const view of VIEWS) {
    checkbox(options, {
      label: () => t.views[view],
      get: () => chosen.has(view),
      set: (v) => {
        if (v) chosen.add(view);
        else chosen.delete(view);
        button.disabled = !chosen.size;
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
    make: () => Promise<void>,
  ) =>
    button.addEventListener("click", async () => {
      button.disabled = true;
      button.textContent = t.drawing.working;
      try {
        await make();
      } catch (error) {
        console.error(error);
        notify(t.drawing.failed);
      }
      button.textContent = label();
      button.disabled = !enabled();
    });
  onClick(
    button,
    () => t.drawing.make,
    () => chosen.size > 0,
    async () => {
      const { solids, axis, ...bike } = await sources.drawing();
      const views = VIEWS.filter((view) => chosen.has(view));
      const options = { views, ...dimensions };
      const tracing = await trace({ solids, axis, views });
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
    async () => {
      const model = await sources.model();
      const file = await toGlb(model);
      download(fileName(model.name, "glb"), file, "model/gltf-binary");
    },
  );
}
