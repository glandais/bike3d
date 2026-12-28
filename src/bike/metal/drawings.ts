import type { Drawing } from "../decals.ts";

/** Fills a path traced on a photo, whose top left corner is at 0, 0 */
export const traced = (
  name: string,
  path: string,
  [width, height]: [number, number],
  color: string,
): Drawing => ({
  name: `${name} ${color}`,
  aspect: width / height,
  draw: (ctx, w, h) => {
    ctx.scale(w / width, h / height);
    ctx.fillStyle = color;
    ctx.fill(new Path2D(path), "evenodd");
  },
});

/** Text on one line, which fills the height */
export const written = (
  text: string,
  aspect: number,
  color: string,
  font = "bold $px sans-serif",
  back?: string,
): Drawing => ({
  name: [text, aspect, color, font, back].join(" "),
  aspect,
  draw: (ctx, w, h) => {
    if (back) {
      ctx.fillStyle = back;
      ctx.fillRect(0, 0, w, h);
    }
    ctx.fillStyle = color;
    ctx.font = font.replace("$", String(0.9 * h));
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, w / 2, 0.54 * h, 0.96 * w);
  },
});
