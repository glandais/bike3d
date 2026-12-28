import type { Drawing } from "../decals.ts";
import { traced } from "../metal/drawings.ts";

/* Markings of the All-City Big Block, traced on photos */

const PANEL = "#26282b";
const SCRIPT = "#0b0c0d";

const NAME =
  "M532.2 0.1L520.4 2.3L508.6 6.3L499.3 10.6L488.6 16.9L474.3 27.2L465.5 35L455.7 45.2L447.3 55.9L441.1 66.2L437 75.4L434.7 83.1L433.5 94.4L434.7 106.2L436.8 112.8L438.9 116.9L441 120L443.2 122.6L447.6 126.5L451.2 128.6L456.3 130.7L464 132.4L468.1 132.9L476.3 132.9L483.5 132.4L492.5 130.8L499.3 128.7L512.7 122.5L519.9 118.3L526 114L532.7 108.1L536.5 104.1L540.4 99.5L544.8 93.4L548.9 87.2L551 83.1L551.3 81.1L550.6 80.2L549.6 80.2L548.5 81.1L542.4 89.3L534.7 97.6L530.1 101.8L524 106.1L516.8 110L511.7 112.2L504.6 114.4L493.2 116L488.6 115.6L481.9 114.3L477.3 112.1L474.2 110L470 105.7L468 102.6L465.8 97.5L465.3 95.4L464.7 88.7L465.3 80.5L465.7 77.5L467.6 71.2L471.8 61.6L479.9 48.3L488.6 37.7L497.3 29.1L509.6 18.7L518.8 12.6L527.5 8.4L533.2 6.4L541.4 4.8L547.5 4.6L553.9 6.2L557 8.3L559 10.3L561.4 14.4L562.5 21.6L561.3 29.8L559 35.4L555.2 42.3L552.7 45.9L548.6 50.5L543.4 54.7L536.8 58.8L531.1 60.7L527.5 61.3L520.9 61.1L515.2 58.7L512.9 56.5L511.2 52.9L510.7 50.8L510.8 48.3L512.9 42.6L516.8 37.5L522.3 32.9L525.5 31L532 28.3L532.5 27.7L532.4 26.7L531.6 26.1L530.1 25.9L525 27L522.4 28.1L518.8 29.1L511.1 33L505.5 37.1L502.9 39.5L498.5 45.2L496.2 49.8L494.8 55.4L494.8 59.5L496.8 64.7L498.8 67L501.4 68.8L508.1 71L514.7 71.2L518.3 70.9L526 69.2L532.7 66.9L536.8 65L543.9 60.9L552.7 54.6L559.1 48.3L565.2 40.6L569.4 32.9L571.7 24.7L572 20.1L571.6 15.1L569.1 9.8L566 6.5L562.9 4.4L557.6 2.1L550.6 0.6L546 0ZM191.8 1.6L186.7 2.3L180 4.4L172.8 8.6L158.5 19L146.2 29.1L130.2 43.6L108.6 66.7L106.7 67.3L95.9 67.2L94.4 67.6L92.3 69.8L91.8 71.3L92 72.3L93.4 72.8L101.1 72.8L101.7 73.9L100.9 75.4L85.2 89.8L74.9 97.6L64.1 103.9L59 106.1L52.9 108L42.1 109.9L34.9 109.7L28.3 108L24.7 105.8L20.7 101.6L18.5 97.6L17 91.8L16.5 84.6L16.8 81.6L18.6 74.9L22.7 66.7L27.2 60.6L31.5 55.9L37 51.6L41 49.3L46.7 47.4L51.8 46.9L57 47.3L61.9 49.3L64.7 51.4L67.2 54.4L69.2 59L69.7 63.1L69.3 69.4L67.2 75.5L65 80L61.9 84.6L62.1 86.2L63.1 86.2L68.8 83.4L74.9 79.4L81.6 73.6L85.7 68.9L87.7 65.2L89.7 58L89.6 52.9L87.8 48.3L85.7 45.4L83.6 43.4L80 41.1L73.9 39L62.6 38L55.9 38.3L46.7 39.3L39.5 41.3L34.7 43.1L26.7 47.3L20.7 51.8L16.5 55.9L12.6 60.6L8.6 66.7L6.4 70.8L4.4 75.4L2.3 81.6L0.2 92.3L0 104.1L0.5 108.2L2.1 114.8L4.5 120L8.8 126L14.4 130.6L18.5 132.7L24.7 134.2L30.8 134.8L37 134.6L46.7 132.8L53 130.8L58 128.6L65.7 124.3L74.4 118.2L79 114.3L91.6 101.6L111.2 78.5L115.9 73.5L118.5 72.7L141.6 72.7L142.8 73.4L142.7 74.9L119.1 107.2L113.2 115.9L111 119.5L108.8 124.1L108.5 126.2L109.1 127.7L110.3 128L143.1 128L144.4 127.7L145.2 126.7L145.9 122.6L147.8 117.5L152.1 109.8L202.4 34.9L204.6 31.3L208.7 22.3L210.4 16.5L210.5 13.9L210.2 11.3L208.2 6.7L205.6 4.2L201.5 2.2L196.4 1.4ZM185.3 6.2L187.7 6.5L188.7 7.8L189.3 9.3L188.2 14.2L186.1 18L169.6 40L148.7 65.9L147.2 66.8L145.7 67L124.6 67L122.7 66.7L122.5 65.7L123.3 64.1L166.6 18.5L170.8 14.6L176.7 10.3L180.5 8L183.6 6.5ZM248.7 15.9L247.3 17L246.9 19.5L243.4 25.2L191 101L184.8 111.3L183.6 117.5L184.5 122.6L186.9 126.2L190.2 128.6L196.9 130.7L205.1 130.7L213.3 128.7L222 124.4L230.7 118.3L240.2 109.8L253.4 95.4L257.8 89.3L258 87.7L257.4 86.7L256.4 86.6L254.8 87.7L247.4 97.5L241.5 103.8L232.8 112.1L224.6 118.4L221 120.5L216.9 122.3L214.9 122.4L213.3 121.2L212.7 120L212.8 118.5L215.6 113.4L274.3 27.7L278.1 21.6L279.2 18L278.7 16.5L276.9 15.8ZM322 15.9L320.5 17L320.1 19.5L319.2 21.6L264.8 100.5L258.6 110.3L256.9 115.9L257.1 120L258.6 124.1L260.9 126.7L263.6 128.6L270.2 130.7L278.4 130.8L286.6 128.7L295.3 124.4L304.6 118L313 110.3L325 97.5L331.2 89.3L331.4 87.7L330.7 86.9L329.7 86.7L328.7 87.1L319 99.5L314.8 104L308.2 110.3L297.9 118.4L294.3 120.6L289.7 122.4L287.6 122.1L286.3 120.5L286 119L287.1 116.4L291.6 109.3L348 27.2L352 20.6L352.6 18L352.2 16.5L350.7 15.8ZM620.3 23.1L614.4 24.7L610.6 26.8L604.9 31.3L601.1 35.9L598.9 40.6L598.6 46.2L599 47.7L600.4 50.3L602.9 52.9L608 54.1L615.7 52.6L619.3 50.8L622.9 48.3L626.6 44.7L629 41.6L631.1 37.7L631.9 33.9L631.9 31.8L631 28.3L628.5 25.2L627.5 24.5L623.9 23.2ZM677.7 36.4L676.7 36.8L676.3 37.5L675.9 40.6L673.9 44.2L659.3 65.1L657.7 65.6L644.4 65.7L642.9 66.4L641.8 67.7L641.4 69.8L642.3 70.8L652.6 70.9L653.7 71.3L653.9 72.9L629.9 107.7L627.5 112.2L626.9 115.9L627.5 120.5L629.6 124.1L634.2 128.3L638.8 130.6L646.5 132L655.2 130.8L660.3 128.7L667.5 124.5L676.2 118L690.5 104.1L696.4 97.5L702.2 88.7L702.3 87.7L701.8 86.7L700.8 86.3L699.6 86.7L692.6 96.6L686 104.1L679.8 110L671.6 116.4L665.4 120.4L660.8 122.6L657.7 122.5L656.2 121.1L655.6 119L656.6 115.4L687 71.8L688 71.2L689.5 70.9L705.9 70.9L708.5 68.5L709.2 67.2L709.1 66.2L708 65.5L694.1 65.6L692.9 65.2L692.6 64.1L706.8 43.6L709 39.5L709.1 38L708.5 36.9L707.5 36.5L705.4 36.3ZM429.1 49.7L424 52.9L415.8 53.9L401.4 53L389.7 51.5L379.4 51.1L370.7 51.5L364 53.3L359.9 55.5L357.1 58L349 68.2L346.8 71.8L346.5 73.9L347 74.9L347.8 75.4L350.2 75.6L355.3 71.7L359.4 70.1L363.5 69.6L370.2 69.9L380.9 71.2L396.8 72.2L403 72.4L413.7 71L418.4 69L421.4 66.7L423.5 64.7L427.8 59L430.1 55.4L431.4 52.4L430.7 50.6ZM582.9 65.6L581.7 66.2L581 68.8L579.8 71.3L559.1 101.6L555.9 105.7L551.9 112.8L551.3 117.5L552 121.6L553.7 124.2L555.7 126.3L559.7 128.7L566.5 130.6L574.7 130.5L582.9 128.6L591.6 124.3L599.8 118L608 109.4L618.4 98L624.5 88.7L624.6 87.7L623.9 86.7L622.9 86.5L621.9 87L614.5 96.9L608.4 104.1L600.5 112.3L594.2 118.1L586.5 122.6L583.9 122.9L582.4 122.6L580.9 121.1L580.3 119.5L580.6 118L582.4 114.7L608.2 76.4L612.6 69.3L613 67.2L612.6 66.1L611.1 65.5ZM738.7 65.7L737.7 66.2L737.2 68.8L735.7 72L731.4 78.5L716.9 99.5L711.9 106.2L709.5 110.5L708.1 114.4L707.8 116.9L708.2 119.5L709.6 123.6L712.3 126.7L715.7 128.7L720.3 129.7L723.4 129.8L730.4 128.7L736.7 126.5L745.4 122.4L751 118.8L755.1 115.4L756.4 115.4L756.4 116.4L731.4 150.8L723 159.5L717.7 163.4L714.1 165.5L708.5 167.5L704.9 167.9L700.3 167.4L696.2 165.7L694.6 163.6L694.3 161L695.2 157.9L699.2 154.9L699.4 153.3L698.5 150.3L695.7 148L693.1 147.5L689 148L685.4 149.8L682.8 153.8L682.5 157.4L683 160.5L684.9 163.6L686.9 165.6L689.5 167.7L693.1 169.4L701.3 171.6L708.5 172L719.8 171.8L732.6 169.8L739.8 167.7L744.9 165.5L752.1 161.4L757.7 157.2L766 148.7L772.4 140L817.3 74.4L819.7 70.3L820 67.7L819.6 66.2L818.2 65.5L790 65.7L789.3 66.7L788.8 69.8L786.7 73.4L768.3 100L760.3 108.1L753.6 113.9L745.9 118.5L741.1 120.5L738.7 120.8L737.2 120.5L736.2 119.5L736 117.5L736.4 115.9L764 76.4L768 69.7L768.4 67.7L767.9 66.2L765.9 65.6Z";
const NAME_SIZE: [number, number] = [820, 172];

export const SADDLE_NAME = traced("all-city", NAME, NAME_SIZE, "#e8e9ea");

function script(
  ctx: CanvasRenderingContext2D,
  [x, y, w]: [number, number, number],
  color: string,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(w / NAME_SIZE[0], w / NAME_SIZE[0]);
  ctx.fillStyle = color;
  ctx.fill(new Path2D(NAME), "evenodd");
  ctx.restore();
}

/**
 * Dull area of a tube, between two slanted edges which go forward by a part of
 * its height; name: from and to, along the drawing, for the brand on it
 */
const panel = (
  aspect: number,
  [start, end]: [start: number, end: number],
  brand?: [from: number, to: number],
): Drawing => ({
  name: `all-city panel ${[aspect, start, end, brand].join(" ")}`,
  aspect,
  draw: (ctx, w, h) => {
    const slant = (part: number) => [
      Math.max(0, part) * h,
      Math.max(0, -part) * h,
    ];
    const [a0, a1] = slant(start);
    const [b0, b1] = slant(end);
    ctx.fillStyle = PANEL;
    ctx.beginPath();
    ctx.moveTo(a0, 0);
    ctx.lineTo(w - b1, 0);
    ctx.lineTo(w - b0, h);
    ctx.lineTo(a1, h);
    ctx.fill();
    if (!brand) return;
    const width = (brand[1] - brand[0]) * w;
    const height = (width * NAME_SIZE[1]) / NAME_SIZE[0];
    script(ctx, [brand[0] * w, (h - height) / 2, width], SCRIPT);
  },
});

/** The same area on the right and on the left, where the brand is readable */
export const panels = (
  aspect: number,
  [start, end]: [number, number],
  brand?: [number, number],
): [right: Drawing, left: Drawing] => [
  panel(aspect, [start, end], brand),
  panel(aspect, [-end, -start], brand && [1 - brand[1], 1 - brand[0]]),
];

/** Sticker of the tubes, on the front of the seat tube */
export const TUBES: Drawing = {
  name: "all-city 612 select",
  aspect: 0.86,
  draw: (ctx, w, h) => {
    ctx.scale(w / 86, h / 100);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const text = (
      words: string,
      y: number,
      size: number,
      color: string,
      width: number,
    ) => {
      ctx.fillStyle = color;
      ctx.font = `${size}px Futura, "Century Gothic", Arial, sans-serif`;
      ctx.fillText(words, 43, y, width);
    };
    ctx.fillStyle = "#1a1c1e";
    ctx.beginPath();
    ctx.roundRect(0, 0, 86, 100, 7);
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = "#f1f4f6";
    ctx.fillRect(0, 0, 86, 32);
    ctx.fillRect(0, 85, 86, 15);
    ctx.fillStyle = "#cfeaf4";
    ctx.fillRect(0, 67, 86, 13);
    ctx.restore();
    text("GUARANTEED BUILT WITH", 7.5, 6.6, "#23262a", 74);
    script(ctx, [12, 14, 62], "#16181b");
    ctx.strokeStyle = "#cfeaf4";
    ctx.lineWidth = 1.2;
    ctx.font = 'bold 34px Futura, "Century Gothic", Arial, sans-serif';
    ctx.strokeText("612", 43, 51, 66);
    text("SELECT", 74, 10, "#16181b", 60);
    text("DOUBLE BUTTED CRMO TUBING", 93, 6.4, "#23262a", 78);
  },
};

/** Shield of cast metal on the head tube: a bridge, the brand and a star */
export const BADGE: Drawing = {
  name: "all-city badge",
  aspect: 255 / 415,
  draw: (ctx, w, h) => {
    ctx.scale(w / 255, h / 415);
    const shield = (d: number) => {
      ctx.beginPath();
      ctx.moveTo(127, d);
      ctx.bezierCurveTo(195, d, 253 - d, 45, 253 - d, 130);
      ctx.bezierCurveTo(253 - d, 270, 215 - d, 345, 127, 413 - 1.3 * d);
      ctx.bezierCurveTo(40 + d, 345, 2 + d, 270, 2 + d, 130);
      ctx.bezierCurveTo(2 + d, 45, 60, d, 127, d);
      ctx.closePath();
    };
    const metal = (dark: string, light: string) => {
      const shade = ctx.createLinearGradient(0, 0, 255, 60);
      shade.addColorStop(0, dark);
      shade.addColorStop(0.45, light);
      shade.addColorStop(0.6, light);
      shade.addColorStop(1, dark);
      return shade;
    };
    shield(1);
    ctx.fillStyle = metal("#716d67", "#b9b5ad");
    ctx.fill();
    shield(9);
    ctx.lineWidth = 4;
    ctx.strokeStyle = "#5b5853";
    ctx.stroke();
    ctx.save();
    ctx.clip();
    // Hollow behind the bridge
    ctx.fillStyle = metal("#45423e", "#7d7972");
    ctx.fillRect(0, 0, 255, 262);
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#aaa69f";
    const lines = (...points: [number, number, number, number][]) => {
      ctx.beginPath();
      for (const [x0, y0, x1, y1] of points) {
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
      }
      ctx.stroke();
    };
    lines(
      [66, 128, 126, 190],
      [60, 158, 126, 116],
      [60, 150, 120, 112],
      [160, 110, 224, 222],
      [168, 110, 224, 206],
      [0, 150, 40, 126],
      [0, 170, 40, 146],
      [0, 192, 40, 168],
    );
    // Its three towers, the deck above them and the arches
    ctx.fillStyle = metal("#807c75", "#c4c0b8");
    ctx.strokeStyle = "#4a4743";
    ctx.beginPath();
    ctx.moveTo(38, 265);
    for (const [x, y] of [
      [38, 105],
      [40, 88],
      [48, 74],
      [58, 88],
      [60, 98],
      [108, 84],
      [112, 62],
      [130, 40],
      [150, 62],
      [152, 74],
      [206, 66],
      [214, 44],
      [234, 66],
      [240, 265],
      [224, 265],
      [224, 112],
      [190, 100],
      [160, 112],
      [160, 265],
      [126, 265],
      [126, 122],
      [96, 112],
      [66, 134],
      [66, 265],
    ]) {
      ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.fill();
    ctx.restore();
    script(ctx, [66, 280, 160 * 0.86], "#33312e");
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (Math.PI * i) / 5 - Math.PI / 2;
      const r = i % 2 ? 9 : 21;
      ctx.lineTo(136 + r * Math.cos(a), 338 + r * Math.sin(a));
    }
    ctx.closePath();
    ctx.lineWidth = 5;
    ctx.strokeStyle = "#3b3935";
    ctx.stroke();
  },
};

/** White shield of the saddle */
export const SHIELD: Drawing = {
  name: "all-city shield",
  aspect: 0.86,
  draw: (ctx, w, h) => {
    ctx.scale(w / 86, h / 100);
    ctx.lineWidth = 7;
    ctx.strokeStyle = "#e8e9ea";
    ctx.fillStyle = "#e8e9ea";
    ctx.beginPath();
    ctx.moveTo(43, 5);
    ctx.bezierCurveTo(75, 5, 82, 20, 82, 38);
    ctx.bezierCurveTo(82, 70, 66, 84, 43, 95);
    ctx.bezierCurveTo(20, 84, 4, 70, 4, 38);
    ctx.bezierCurveTo(4, 20, 11, 5, 43, 5);
    ctx.stroke();
    ctx.fillRect(18, 28, 50, 8);
    for (const x of [22, 39, 56]) ctx.fillRect(x, 20, 8, 40);
    script(ctx, [18, 66, 50], "#e8e9ea");
  },
};
