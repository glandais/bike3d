import type { Drawing } from "../decals.ts";

/* Markings of the Look 875 Madison RS, traced on photos */

type Outline = [number, number][];

/** Fills outlines, whose holes go the other way or not: even-odd */
const filled = (
  name: string,
  outlines: Outline[],
  [x0, y0, x1, y1]: [number, number, number, number],
  finish?: (ctx: CanvasRenderingContext2D) => void,
): Drawing => ({
  name,
  aspect: (x1 - x0) / (y1 - y0),
  draw: (ctx, width, height) => {
    ctx.scale(width / (x1 - x0), height / (y1 - y0));
    ctx.translate(-x0, -y0);
    ctx.fillStyle = "#f4f5f6";
    ctx.beginPath();
    for (const points of outlines) {
      points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.closePath();
    }
    ctx.fill("evenodd");
    finish?.(ctx);
  },
});

const shifted = (outline: Outline, dx: number): Outline =>
  outline.map(([x, y]) => [x + dx, y]);

const O: Outline[] = [
  [
    [520, 821],
    [800, 823],
    [846, 850],
    [789, 944],
    [752, 965],
    [478, 965],
    [430, 930],
    [487, 838],
  ],
  [
    [602, 852],
    [722, 853],
    [675, 931],
    [555, 930],
  ],
];

const LOGO: Outline[] = [
  [
    [262, 817],
    [360, 818],
    [298, 926],
    [395, 928],
    [450, 961],
    [222, 961],
    [170, 922],
    [226, 834],
  ],
  ...O,
  ...O.map((outline) => shifted(outline, 385)),
  [
    [1285, 827],
    [1405, 825],
    [1360, 876],
    [1515, 821],
    [1668, 822],
    [1478, 890],
    [1585, 965],
    [1428, 965],
    [1337, 908],
    [1306, 965],
    [1256, 965],
    [1203, 929],
    [1259, 838],
  ],
];

export const LOOK = filled("look", LOGO, [166, 813, 1672, 969]);

const MODEL: Outline[] = [
  // 8
  [
    [648, 668],
    [728, 668],
    [740, 679],
    [729, 697],
    [709, 704],
    [722, 713],
    [712, 731],
    [698, 740],
    [612, 740],
    [602, 730],
    [612, 712],
    [633, 704],
    [622, 695],
    [634, 676],
  ],
  [
    [664, 681],
    [706, 681],
    [699, 697],
    [656, 697],
  ],
  [
    [642, 711],
    [688, 711],
    [680, 727],
    [634, 727],
  ],
  // 7
  [
    [757, 668],
    [872, 668],
    [866, 690],
    [795, 740],
    [742, 740],
    [820, 687],
    [749, 687],
  ],
  // 5
  [
    [890, 668],
    [1002, 668],
    [995, 687],
    [920, 687],
    [916, 696],
    [968, 696],
    [985, 704],
    [978, 727],
    [958, 740],
    [865, 740],
    [872, 721],
    [940, 721],
    [944, 712],
    [880, 712],
  ],
  // R, in two pieces
  [
    [1212, 668],
    [1298, 668],
    [1316, 680],
    [1308, 702],
    [1288, 712],
    [1318, 740],
    [1282, 740],
    [1236, 699],
    [1284, 699],
    [1291, 685],
    [1234, 685],
  ],
  [
    [1212, 740],
    [1244, 713],
    [1266, 740],
  ],
  // S
  [
    [1346, 668],
    [1426, 668],
    [1421, 684],
    [1352, 684],
    [1348, 694],
    [1404, 694],
    [1423, 705],
    [1415, 728],
    [1398, 740],
    [1322, 740],
    [1327, 724],
    [1395, 724],
    [1399, 711],
    [1342, 711],
    [1327, 701],
    [1333, 678],
  ],
];

export const MODEL_NAME = filled(
  "875 madison rs",
  MODEL,
  [598, 660, 1430, 748],
  (ctx) => {
    ctx.font = "italic bold 38px Arial, sans-serif";
    ctx.textBaseline = "alphabetic";
    ctx.fillText("MADISON", 1000, 734, 196);
  },
);

/** Plain stripe */
const plain = (color: string): Drawing => ({
  name: color,
  aspect: 1,
  draw: (ctx, width, height) => {
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, width, height);
  },
});

export const RED = plain("#d8121b");
export const YELLOW = plain("#f3dc12");
export const WHITE = plain("#d9dad6");
export const BLUE = plain("#1238b4");

/** On the top tube, right below the lights of the studio */
export const TOP_COLORS = [
  plain("#9c0a10"),
  plain("#b3a008"),
  plain("#a3a4a0"),
  plain("#0b2580"),
] as const;

/** Rectangles and small logo, on the stem and on the seatpost */
export const LABEL: Drawing = {
  name: "label",
  aspect: 4,
  draw: (ctx, width, height) => {
    // Slanted as the letters are
    const box = (x0: number, x1: number, y0: number, y1: number) => {
      const lean = (y: number) => 0.045 * (0.5 - y) * width;
      ctx.beginPath();
      ctx.moveTo(x0 * width + lean(y0), y0 * height);
      ctx.lineTo(x1 * width + lean(y0), y0 * height);
      ctx.lineTo(x1 * width + lean(y1), y1 * height);
      ctx.lineTo(x0 * width + lean(y1), y1 * height);
      ctx.fill();
    };
    ctx.fillStyle = "#e3e6e7";
    box(0.03, 0.17, 0, 0.58);
    ctx.fillStyle = "#64696b";
    box(0.03, 0.17, 0.68, 1);
    ctx.fillStyle = "#a9adaf";
    box(0.2, 0.43, 0, 1);
    ctx.fillStyle = "#4b5255";
    box(0.46, 0.97, 0, 1);
    ctx.save();
    ctx.translate(0.51 * width, 0.56 * height);
    LOOK.draw(ctx, 0.36 * width, 0.25 * height);
    ctx.restore();
  },
};

const circle = (
  ctx: CanvasRenderingContext2D,
  size: number,
  radius: number,
  color: string,
): void => {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, (radius * size) / 2, 0, 2 * Math.PI);
  ctx.fill();
};

const centred = (
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  size: number,
  color: string,
): void => {
  ctx.fillStyle = color;
  ctx.font = `bold ${size}px Arial, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, x, y);
};

/** Sticker of the frames approved by the UCI */
export const APPROVED: Drawing = {
  name: "approved",
  aspect: 1,
  draw: (ctx, size) => {
    circle(ctx, size, 0.98, "#f1f1ee");
    circle(ctx, size, 0.9, "#1b1c1e");
    circle(ctx, size, 0.82, "#f1f1ee");
    ["#1238b4", "#d8121b", "#17181a", "#f3dc12", "#1e8a4b"].forEach(
      (color, i) => {
        ctx.fillStyle = color;
        ctx.fillRect(
          0.06 * size,
          (0.35 + 0.06 * i) * size,
          0.88 * size,
          0.06 * size,
        );
      },
    );
    ctx.fillStyle = "#17181a";
    ctx.fillRect(0.2 * size, 0.32 * size, 0.6 * size, 0.36 * size);
    centred(ctx, "UCI", size / 2, 0.51 * size, 0.29 * size, "#f1f1ee");
  },
};

export const SIZE: Drawing = {
  name: "size",
  aspect: 1,
  draw: (ctx, size) => {
    circle(ctx, size, 0.98, "#f1f1ee");
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, size, 0.68 * size);
    ctx.clip();
    circle(ctx, size, 0.88, "#17181a");
    ctx.restore();
    centred(ctx, "M", size / 2, 0.42 * size, 0.46 * size, "#f1f1ee");
    centred(ctx, "SIZE", size / 2, 0.79 * size, 0.16 * size, "#17181a");
  },
};

/** Band around the bar at the start of its tape: rows of small logos */
export const TAPE_BAND: Drawing = {
  name: "tape band",
  aspect: 5.6,
  draw: (ctx, width, height) => {
    ctx.fillStyle = "#1a1b1d";
    ctx.fillRect(0, 0, width, height);
    const rows = 14;
    for (let i = 0; i < rows; i++) {
      ctx.save();
      ctx.translate(((i + 0.2) * width) / rows, (i % 2 ? 0.98 : 0.86) * height);
      ctx.rotate(-Math.PI / 2);
      LOOK.draw(ctx, 0.82 * height, (0.55 * width) / rows);
      ctx.restore();
    }
  },
};
