import type { Size } from "./frame.ts";

/** From the most to the least widely read */
const TYPES = [
  "video/mp4;codecs=avc1.64002a",
  "video/mp4;codecs=avc1",
  "video/webm;codecs=vp9",
  "video/webm;codecs=vp8",
  "video/webm",
  "video/mp4",
];

/** Bits per second for each pixel: enough for the spokes and the chain */
const BITS = 8;

/** The best kind of video which can be made, null when there is none */
export const filmType = (
  supported: (type: string) => boolean = (type) =>
    typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(type),
): string | null => TYPES.find(supported) ?? null;

export interface Film {
  /** The file, once it is stopped */
  done: Promise<Blob>;
  stop: () => void;
}

/** Films the canvas, whose size must not change, as it is drawn */
export function startFilm(canvas: HTMLCanvasElement, size: Size): Film {
  const mimeType = filmType();
  if (!mimeType) throw new Error("No video can be made");
  const stream = canvas.captureStream();
  const recorder = new MediaRecorder(stream, {
    mimeType,
    videoBitsPerSecond: BITS * size.width * size.height,
  });
  const chunks: Blob[] = [];
  const done = new Promise<Blob>((resolve, reject) => {
    recorder.ondataavailable = ({ data }) => chunks.push(data);
    recorder.onstop = () => {
      // Without the codecs, which a file does not need
      const blob = new Blob(chunks, { type: mimeType.split(";")[0] });
      if (blob.size) resolve(blob);
      else reject(new Error("Empty video"));
    };
    recorder.onerror = () => reject(new Error("The video stopped"));
  }).finally(() => {
    for (const track of stream.getTracks()) track.stop();
  });
  recorder.start();
  return {
    done,
    stop: () => {
      if (recorder.state !== "inactive") recorder.stop();
    },
  };
}
