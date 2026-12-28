import type { Drawing } from "../decals.ts";
import { traced } from "../metal/drawings.ts";

/* Markings of the Cinelli Tipo Pista, traced on photos */

const DARK = "#26292c";
const WHITE = "#eceded";

/** Letters as tall as the tube, whose dots and tops are out of sight */
const WING =
  "M125 370L170 335L340 255L435 255L355 300L200 385L240 408L300 420L370 385L600 262L640 249L735 249L795 290L850 255L940 249L795 325L765 300L700 280L650 290L615 330L605 390L625 435L660 460L710 465L750 455L775 432L925 510L880 547L805 547L860 512L790 480L740 497L690 500L640 490L600 478L500 520L520 547L460 547L450 525L390 520L330 500L270 460L200 435ZM335 460L450 400L565 345L562 390L580 435L510 480L430 495L380 490Z";
const LETTERS =
  "M985 247L1125 247L1130 330L1125 440L1102 550L965 550L990 430L992 320ZM1160 247L1500 247L1545 262L1560 310L1560 420L1530 560L1390 560L1415 440L1425 330L1405 290L1365 278L1325 290L1305 330L1300 420L1278 560L1140 560L1160 440L1165 330ZM1665 247L1965 247L2008 290L2030 350L2033 436L1725 436L1745 485L1790 515L1850 521L1905 505L1945 482L2030 516L1995 560L1645 560L1602 495L1587 415L1592 340L1615 288ZM1735 336L1745 295L1775 268L1810 258L1845 268L1868 295L1875 336ZM2060 247L2186 247L2190 400L2178 560L2050 560L2064 400ZM2231 247L2372 247L2376 400L2366 560L2222 560L2236 400ZM2411 247L2548 247L2552 400L2542 560L2402 560L2416 400Z";
/** From 125, 247 to 2552, 547 */
const band = (name: string, color: string, dots = 0): Drawing => ({
  name: `cinelli ${name}`,
  aspect: 2427 / (300 + dots),
  draw: (ctx, w, h) => {
    ctx.scale(w / 2427, h / (300 + dots));
    ctx.translate(-125, dots - 247);
    ctx.fillStyle = color;
    ctx.fill(new Path2D(WING), "evenodd");
    ctx.fill(new Path2D(LETTERS), "evenodd");
    if (!dots) return;
    // Whole letters: a dot on each i, and two taller l
    ctx.fillRect(1000, 247 - dots, 130, 0.6 * dots);
    ctx.fillRect(2416, 247 - dots, 134, 0.6 * dots);
    ctx.fillRect(2062, 247 - dots, 126, dots + 2);
    ctx.fillRect(2234, 247 - dots, 140, dots + 2);
  },
});
export const BRAND = band("band", DARK);
export const SMALL_BRAND = band("whole", WHITE, 110);

const EMBLEM =
  "M100.8 0L79 4.1L63.9 10.7L47.9 24.9L41.5 33.2L31.4 51.5L25.4 70.1L23 81L21.2 109.8L12.2 131.9L5.4 144.3L0 167.9L0.8 175L7.1 184.4L12.4 187L20 185.3L22.3 186L31.3 196.7L44.5 202.3L56 217.9L65.6 226.2L90 236L103.3 235.3L122.3 228.8L143.3 215.6L160.5 199.6L178 176.7L192.8 147.8L197 134.5L200 116.4L200 98.7L197 80.1L191.1 64L175.4 39.4L161.1 25.1L142.4 13L121 3.5ZM93.1 11.2L107.3 11.8L131.8 17.1L143.1 22.5L159.1 34.8L169.1 44.9L181 64.6L186.4 78.3L190.6 104.3L190 125.4L186.3 140.6L179.9 158.9L164.9 180.4L143.6 203.6L128 215.1L110.5 222.9L99.2 225.9L90.2 225.9L69.2 218.1L54.6 204.2L52 200.2L52.1 196.6L57.1 194.1L61 194.8L69.7 202.1L78.1 206.9L86.8 209.4L94 210L107.3 208.2L115.9 205.2L130.2 198L146.4 184.3L159.1 167.9L171.1 144.7L168.5 141.1L157.2 136.4L124.3 126.2L120.1 128.6L116.1 137.2L111 143.5L102.3 149.1L95.6 151.5L85.6 146.6L78 137.6L74.4 116.8L76.9 107L83.7 95.3L89.9 90.4L97.1 87.3L104.6 88L114.8 94.8L118.4 94.2L155.6 54.6L153.8 50.8L141.5 40.9L125.3 32.5L113.9 28.9L106.7 28.3L92.7 28.9L75.7 33.8L66.1 39.2L58.2 47.7L41.5 73.3L37.2 82.2L34.1 84.9L30.8 82.9L31.3 76L39.1 55L47.9 39.1L55.2 30L72.3 17.7ZM96 41.9L104.9 41.9L122.9 46.1L135.8 51.6L136.2 57.4L114.7 76L110.3 76L104.2 73.7L91.5 74.3L78.3 81.3L73.8 86.5L67.7 101.2L60.4 109.9L39.1 144.1L25.1 173.9L17.2 178.7L10.2 177.4L6 171.9L6.6 165.5L14.3 146.5L47.4 83.4L61.6 62L68.9 54.6L85.2 44.4ZM62.4 126.9L65.4 127.7L67.1 130.1L68 139.4L74.3 151.5L73.7 155.9L54.2 183.8L45.3 188.1L31.6 186.9L29 183.1L29 179.7L35.8 174.4L58 131.2ZM129.1 143.4L148.3 147.6L152.4 149.7L154 153.3L145.2 167.1L124.9 185.6L114.1 191.6L96.8 197L83.6 195.7L73.4 190.4L68.1 185.7L67.4 183.4L68.6 180.1L82.1 162.4L85.6 161.1L93.1 164.5L96.8 164.6L107.6 162.1L115.1 157.7L124.6 146.5Z";
const emblem = (color: string) =>
  traced("cinelli emblem", EMBLEM, [200, 236], color);
export const DARK_EMBLEM = emblem(DARK);
export const WHITE_EMBLEM = emblem(WHITE);

/** Spaced letters, and the small flag after them */
export const NAME: Drawing = {
  name: "tipo pista",
  aspect: 16,
  draw: (ctx, w, h) => {
    ctx.fillStyle = "#4a4d50";
    ctx.font = `500 ${0.94 * h}px "Arial Narrow", Arial, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    [..."TIPO PISTA"].forEach((letter, i) =>
      ctx.fillText(letter, (0.04 + 0.09 * i) * w, 0.55 * h),
    );
    const [x, size] = [0.935 * w, 0.055 * w];
    ["#3f7fb5", "#e4e6e8", "#b8383a"].forEach((color, i) => {
      ctx.fillStyle = color;
      ctx.fillRect(x, (0.12 + 0.26 * i) * h, size, 0.26 * h);
    });
  },
};

/** Dark areas of the seat stays, with two slanted gaps */
export const PATCHES: Drawing = {
  name: "cinelli patches",
  aspect: 15,
  draw: (ctx, w, h) => {
    ctx.fillStyle = DARK;
    // From 0 to 283 mm; the gaps are 7 mm wide
    for (const [from, to] of [
      [0, 75],
      [82, 182],
      [189, 283],
    ]) {
      const [a, b] = [(from / 283) * w, (to / 283) * w];
      const slant = 0.7 * h;
      ctx.beginPath();
      ctx.moveTo(from ? a + slant / 2 : a, 0);
      ctx.lineTo(to < 283 ? b + slant / 2 : b, 0);
      ctx.lineTo(to < 283 ? b - slant / 2 : b, h);
      ctx.lineTo(from ? a - slant / 2 : a, h);
      ctx.fill();
    }
  },
};
