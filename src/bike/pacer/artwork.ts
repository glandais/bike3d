import type { Drawing } from "../decals.ts";
import { written } from "../metal/drawings.ts";

/* Markings of the Surly Pacer, drawn from photos */

const BLACK = "#17171a";

export const NAME: Drawing = {
  name: "pacer",
  aspect: 330 / 80,
  draw: (ctx, w, h) => {
    ctx.scale(w / 330, h / 80);
    ctx.translate(-422, -273);
    ctx.strokeStyle = BLACK;
    ctx.lineWidth = 8;
    ctx.lineCap = ctx.lineJoin = "round";
    const lines: [number, number][][] = [
      [
        [447, 279],
        [428, 345],
      ],
      [
        [437, 280],
        [477, 280],
        [485, 288],
        [479, 304],
        [471, 309],
        [441, 309],
      ],
      [
        [522, 308],
        [499, 308],
        [489, 318],
        [484, 337],
        [490, 345],
        [512, 345],
        [523, 308],
        [513, 345],
        [528, 345],
      ],
      [
        [576, 309],
        [551, 309],
        [541, 318],
        [536, 337],
        [542, 345],
        [574, 345],
      ],
      [
        [590, 327],
        [622, 327],
        [628, 314],
        [622, 308],
        [603, 308],
        [593, 317],
        [586, 338],
        [592, 346],
        [632, 346],
      ],
      [
        [660, 309],
        [648, 346],
      ],
      [
        [655, 324],
        [672, 309],
        [706, 309],
        [712, 316],
        [702, 338],
        [708, 346],
        [746, 346],
      ],
    ];
    ctx.beginPath();
    for (const [[x, y], ...others] of lines) {
      ctx.moveTo(x, y);
      for (const [a, b] of others) ctx.lineTo(a, b);
    }
    ctx.stroke();
  },
};

/** One below the other on the blades of the fork */
export const LETTERS = [..."SURLY"].map((letter) =>
  written(letter, 0.9, BLACK, "900 $px Impact, Arial, sans-serif"),
);
