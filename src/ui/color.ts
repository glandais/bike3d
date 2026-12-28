/** The least contrast of a text, as asked by WCAG AA */
const CONTRAST = 4.5;

const channels = (hex: string) =>
  [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

function luminance(rgb: number[]): number {
  const [r, g, b] = rgb.map((v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Contrast of white on a color such as #0b5563 */
export const contrastWithWhite = (hex: string): number =>
  1.05 / (luminance(channels(hex)) + 0.05);

/** The paint of the bike, darker if a white text could not be read on it */
export function readableAccent(paint: string): string {
  const rgb = channels(paint);
  const darker = (k: number) =>
    "#" +
    rgb
      .map((v) =>
        Math.round(v * k)
          .toString(16)
          .padStart(2, "0"),
      )
      .join("");
  let k = 1;
  while (contrastWithWhite(darker(k)) < CONTRAST) k -= 0.02;
  return darker(k);
}
