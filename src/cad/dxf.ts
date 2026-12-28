import type { Point } from "../geometry.ts";

/**
 * DXF of AutoCAD R12, in ASCII: the version which every CAD program reads. It
 * has no units: they are millimetres, as written on the drawing.
 */

const DIGITS = 4;

export interface Layer {
  name: string;
  /** AutoCAD color index; 7: black or white, against the background */
  color: number;
  /** Dash-dot line of the axes */
  center?: boolean;
}

/** Heights and lengths of the dimensions, on the paper, mm */
const TEXT = 3.5;
const ARROW = 3;
const GAP = 1;
const BEYOND = 1.5;

export type Dimension =
  | {
      kind: "linear";
      a: Point;
      b: Point;
      /** Direction which is measured, a unit vector */
      along: Point;
      /** Where the dimension line goes */
      through: Point;
      /** Before the value */
      label: string;
      /** Value as it is written */
      value: string;
    }
  | {
      kind: "angle";
      vertex: Point;
      /** Counterclockwise, rad */
      from: number;
      to: number;
      radius: number;
      label: string;
      value: string;
    };

/** Precise enough for the programs which measure the dimensions again */
const number = (v: number): string => {
  const text = v.toFixed(DIGITS).replace(/\.?0+$/, "");
  return text === "-0" ? "0" : text;
};

/** Out of ASCII, letters are written with their codes; few fonts have the rest */
const escaped = (text: string): string =>
  text
    .replaceAll("°", "%%d")
    .replaceAll("’", "'")
    .replaceAll("–", "-")
    .replace(
      /[^ -~]/g,
      (c) =>
        `\\U+${c.charCodeAt(0).toString(16).toUpperCase().padStart(4, "0")}`,
    );

export type Align = "left" | "center" | "right";

const turn = (p: Point, d: Point, k: number): Point => ({
  x: p.x + d.x * k,
  y: p.y + d.y * k,
});

export class DxfWriter {
  private readonly layers: Layer[];
  private readonly scale: number;
  private readonly entities: string[] = [];
  private readonly blocks: string[] = [];
  private output = this.entities;
  private dimensions = 0;

  /** scale: size on the bike of 1 mm on the paper, for texts and arrows */
  constructor(layers: Layer[], scale: number) {
    this.layers = layers;
    this.scale = scale;
  }

  private add(...pairs: [code: number, value: string | number][]): void {
    for (const [code, value] of pairs) {
      this.output.push(
        String(code),
        typeof value === "number" && (code < 60 || code > 79)
          ? number(value)
          : String(value),
      );
    }
  }

  line(layer: string, a: Point, b: Point): void {
    this.add([0, "LINE"], [8, layer]);
    this.add([10, a.x], [20, a.y], [30, 0], [11, b.x], [21, b.y], [31, 0]);
  }

  circle(layer: string, { x, y }: Point, radius: number): void {
    this.add(
      [0, "CIRCLE"],
      [8, layer],
      [10, x],
      [20, y],
      [30, 0],
      [40, radius],
    );
  }

  /** Angles: counterclockwise, rad */
  private arc(layer: string, c: Point, r: number, from: number, to: number) {
    const degrees = (a: number) => (a * 180) / Math.PI;
    this.add([0, "ARC"], [8, layer], [10, c.x], [20, c.y], [30, 0], [40, r]);
    this.add([50, degrees(from)], [51, degrees(to)]);
  }

  /** x, y of the points; closed when it comes back to its start */
  polyline(layer: string, points: number[], dx = 0, dy = 0): void {
    const n = points.length;
    const at = (i: number): Point => ({
      x: Math.round((points[i] + dx) * 100) / 100,
      y: Math.round((points[i + 1] + dy) * 100) / 100,
    });
    if (n === 4) {
      this.line(layer, at(0), at(2));
      return;
    }
    const closed =
      n > 6 && points[0] === points[n - 2] && points[1] === points[n - 1];
    this.add([0, "POLYLINE"], [8, layer], [66, 1], [70, closed ? 1 : 0]);
    this.add([10, 0], [20, 0], [30, 0]);
    for (let i = 0; i < (closed ? n - 2 : n); i += 2) {
      const { x, y } = at(i);
      this.add([0, "VERTEX"], [8, layer], [10, x], [20, y]);
    }
    this.add([0, "SEQEND"]);
  }

  /** Height: on the paper; on its base line, angle in rad */
  text(
    layer: string,
    text: string,
    { x, y }: Point,
    { height = TEXT, align = "left" as Align, angle = 0 } = {},
  ): void {
    this.add([0, "TEXT"], [8, layer], [10, x], [20, y], [30, 0]);
    this.add([40, height * this.scale], [1, escaped(text)]);
    this.add([50, (angle * 180) / Math.PI], [7, "STANDARD"]);
    if (align === "left") return;
    this.add([72, align === "center" ? 1 : 2], [11, x], [21, y], [31, 0]);
  }

  private arrow(layer: string, tip: Point, direction: Point): void {
    const length = ARROW * this.scale;
    const back = turn(tip, direction, -length);
    const side = { x: -direction.y, y: direction.x };
    const [p, q] = [1, -1].map((s) => turn(back, side, (s * length) / 6));
    this.add([0, "SOLID"], [8, layer]);
    [tip, p, q, q].forEach(({ x, y }, i) =>
      this.add([10 + i, x], [20 + i, y], [30 + i, 0]),
    );
  }

  /** A real dimension, with the block which shows it in every program */
  dimension(layer: string, d: Dimension): void {
    const name = `*D${++this.dimensions}`;
    this.output = this.blocks;
    this.add([0, "BLOCK"], [8, layer], [2, name], [70, 1]);
    this.add([10, 0], [20, 0], [30, 0], [3, name]);
    const written = d.label ? `${d.label} ${d.value}` : d.value;
    const definition =
      d.kind === "linear"
        ? this.drawLinear(layer, d, written)
        : this.drawAngle(layer, d, written);
    this.add([0, "ENDBLK"], [8, layer]);
    this.output = this.entities;
    this.add([0, "DIMENSION"], [8, layer], [2, name], ...definition);
    // The programs do not agree on the number of decimals: it is written
    this.add([1, escaped(written)]);
    this.add([3, "STANDARD"]);
  }

  private drawLinear(
    layer: string,
    { a, b, along, through }: Extract<Dimension, { kind: "linear" }>,
    written: string,
  ): [number, string | number][] {
    const s = this.scale;
    const onLine = (p: Point) =>
      turn(
        through,
        along,
        (p.x - through.x) * along.x + (p.y - through.y) * along.y,
      );
    const [p, q] = [onLine(a), onLine(b)];
    for (const [from, to] of [
      [a, p],
      [b, q],
    ]) {
      const length = Math.hypot(to.x - from.x, to.y - from.y);
      if (length < 2 * GAP * s) continue;
      const d = { x: (to.x - from.x) / length, y: (to.y - from.y) / length };
      this.line(layer, turn(from, d, GAP * s), turn(to, d, BEYOND * s));
    }
    const length = Math.hypot(q.x - p.x, q.y - p.y);
    const d = { x: (q.x - p.x) / length, y: (q.y - p.y) / length };
    // The arrows come from outside when there is no room between them
    const outside = length < 3 * ARROW * s;
    const out = outside ? 2 * ARROW * s : 0;
    this.line(layer, turn(p, d, -out), turn(q, d, out));
    const sign = outside ? 1 : -1;
    this.arrow(layer, p, { x: d.x * sign, y: d.y * sign });
    this.arrow(layer, q, { x: -d.x * sign, y: -d.y * sign });
    // Read from below or from the right
    let angle = Math.atan2(d.y, d.x);
    if (angle > Math.PI / 2 + 1e-6) angle -= Math.PI;
    if (angle <= -Math.PI / 2 + 1e-6) angle += Math.PI;
    const above = { x: -Math.sin(angle), y: Math.cos(angle) };
    const middle = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 };
    const base = turn(middle, above, GAP * s);
    this.text(layer, written, base, { align: "center", angle });
    const center = turn(middle, above, (GAP + TEXT / 2) * s);
    return [
      [10, q.x],
      [20, q.y],
      [30, 0],
      [11, center.x],
      [21, center.y],
      [31, 0],
      [70, 0],
      [13, a.x],
      [23, a.y],
      [33, 0],
      [14, b.x],
      [24, b.y],
      [34, 0],
      [50, (Math.atan2(along.y, along.x) * 180) / Math.PI],
    ];
  }

  private drawAngle(
    layer: string,
    { vertex, from, to, radius }: Extract<Dimension, { kind: "angle" }>,
    written: string,
  ): [number, string | number][] {
    const s = this.scale;
    const at = (a: number, r = radius) => ({
      x: vertex.x + r * Math.cos(a),
      y: vertex.y + r * Math.sin(a),
    });
    this.arc(layer, vertex, radius, from, to);
    // The arrows follow the arc
    const bend = (ARROW * s) / radius / 2;
    this.arrow(layer, at(from), {
      x: Math.sin(from + bend),
      y: -Math.cos(from + bend),
    });
    this.arrow(layer, at(to), {
      x: -Math.sin(to - bend),
      y: Math.cos(to - bend),
    });
    const middle = (from + to) / 2;
    const align = Math.cos(middle) < 0 ? "right" : "left";
    const place = at(middle, radius + 2 * GAP * s);
    this.text(layer, written, place, { align });
    const width = written.length * TEXT * s * 0.4;
    const center = {
      x: place.x + (align === "right" ? -width : width),
      y: place.y + (TEXT * s) / 2,
    };
    const [a, b, arc] = [at(from), at(to), at(middle)];
    // Angle between two lines: the first one, then the second one
    return [
      [10, b.x],
      [20, b.y],
      [30, 0],
      [11, center.x],
      [21, center.y],
      [31, 0],
      [70, 2],
      [13, vertex.x],
      [23, vertex.y],
      [33, 0],
      [14, a.x],
      [24, a.y],
      [34, 0],
      [15, vertex.x],
      [25, vertex.y],
      [35, 0],
      [16, arc.x],
      [26, arc.y],
      [36, 0],
    ];
  }

  /** The file; the corners of what is drawn are where a program opens it */
  toString(min: Point, max: Point): string {
    const { entities, blocks, layers } = this;
    const lines: string[] = [];
    this.output = lines;
    const sizes: [string, number][] = [
      ["$LTSCALE", 1],
      ["$DIMSCALE", this.scale],
      ["$DIMASZ", ARROW],
      ["$DIMTXT", TEXT],
      ["$DIMEXO", GAP],
      ["$DIMEXE", BEYOND],
      ["$DIMGAP", GAP],
      ["$DIMRND", 0.1],
    ];
    this.add([0, "SECTION"], [2, "HEADER"], [9, "$ACADVER"], [1, "AC1009"]);
    this.add([9, "$EXTMIN"], [10, min.x], [20, min.y], [30, 0]);
    this.add([9, "$EXTMAX"], [10, max.x], [20, max.y], [30, 0]);
    for (const [name, value] of sizes) this.add([9, name], [40, value]);
    // Text above the line and along it, no useless zeros
    this.add([9, "$DIMTAD"], [70, 1], [9, "$DIMTIH"], [70, 0]);
    this.add([9, "$LUPREC"], [70, 1], [9, "$AUPREC"], [70, 1]);
    this.add([9, "$DIMTOH"], [70, 0], [9, "$DIMZIN"], [70, 8]);
    this.add([0, "ENDSEC"], [0, "SECTION"], [2, "TABLES"]);
    this.add([0, "TABLE"], [2, "LTYPE"], [70, 2]);
    this.add([0, "LTYPE"], [2, "CONTINUOUS"], [70, 0], [3, "Solid line"]);
    this.add([72, 65], [73, 0], [40, 0]);
    this.add([0, "LTYPE"], [2, "CENTER"], [70, 0], [3, "____ _ ____ _"]);
    this.add([72, 65], [73, 4], [40, 50]);
    for (const dash of [32, -6, 6, -6]) this.add([49, dash]);
    this.add(
      [0, "ENDTAB"],
      [0, "TABLE"],
      [2, "LAYER"],
      [70, layers.length + 1],
    );
    for (const { name, color, center } of [
      { name: "0", color: 7 } as Layer,
      ...layers,
    ]) {
      this.add([0, "LAYER"], [2, name], [70, 0], [62, color]);
      this.add([6, center ? "CENTER" : "CONTINUOUS"]);
    }
    this.add([0, "ENDTAB"], [0, "TABLE"], [2, "STYLE"], [70, 1]);
    this.add([0, "STYLE"], [2, "STANDARD"], [70, 0], [40, 0], [41, 1]);
    this.add([50, 0], [71, 0], [42, TEXT], [3, "txt"], [4, ""]);
    this.add([0, "ENDTAB"], [0, "TABLE"], [2, "DIMSTYLE"], [70, 1]);
    this.add([0, "DIMSTYLE"], [2, "STANDARD"], [70, 0]);
    this.add([40, this.scale], [41, ARROW], [42, GAP], [44, BEYOND]);
    this.add([45, 0.1], [73, 0], [74, 0], [77, 1], [78, 8]);
    this.add([140, TEXT], [147, GAP]);
    this.add([0, "ENDTAB"], [0, "ENDSEC"], [0, "SECTION"], [2, "BLOCKS"]);
    for (const text of blocks) lines.push(text);
    this.add([0, "ENDSEC"], [0, "SECTION"], [2, "ENTITIES"]);
    for (const text of entities) lines.push(text);
    this.add([0, "ENDSEC"], [0, "EOF"]);
    this.output = entities;
    return lines.join("\n") + "\n";
  }
}
