import type { Cockpit } from "../cockpit.ts";
import type { BikeGeometry, GeometryParams, Point } from "../geometry.ts";
import { decimal, t } from "../i18n/i18n.ts";
import type { AxleSlot } from "../state.ts";
import { DxfWriter, type Layer } from "./dxf.ts";
import type { Box, Tracing, ViewSide } from "./outlines.ts";

/** Millimetres on the bike for one on the paper: the texts suit 1:5, on A1 */
const SCALE = 5;
/** From the bike to the first dimension line, then between two of them */
const FIRST = 60;
const STEP = 45;
/** Between two views, with their dimensions */
const VIEW_GAP = 130;
const LINE_HEIGHT = 32;
const TABLE_WIDTH = 680;

const LAYERS: Layer[] = [
  { name: "FRAME", color: 7 },
  { name: "COCKPIT", color: 4 },
  { name: "WHEELS", color: 8 },
  { name: "DRIVETRAIN", color: 30 },
  { name: "AXES", color: 1, center: true },
  { name: "GEOMETRY_DIMS", color: 5 },
  { name: "SIZE_DIMS", color: 3 },
  { name: "TEXT", color: 7 },
];

/** Used when nothing is shown of the bike, mm */
const EMPTY: Box = { min: [-700, 0, -250], max: [1000, 1000, 250] };

export interface DrawingOptions {
  views: ViewSide[];
  /** Dimensions of the geometry, as on the charts of the makers */
  geometry: boolean;
  /** Overall sizes, and height of the saddle */
  sizes: boolean;
}

export interface DrawingJob extends DrawingOptions {
  name: string;
  params: GeometryParams;
  bike: BikeGeometry;
  cockpit: Cockpit;
  saddleHeight: number;
  /** Of the track bike */
  slot?: AxleSlot;
  /** From the middle of the bike to the chain, or between both chainrings */
  chainLine: number;
  /** Angle of the crank on the drive side, rad */
  crank: number;
  tracing: Tracing;
}

/** To 0.1, without a useless zero */
const written = (v: number) => decimal(Math.round(v * 10) / 10);

const merge = (boxes: Box[]): Box | null =>
  boxes.length
    ? {
        min: [0, 1, 2].map((k) =>
          Math.min(...boxes.map(({ min }) => min[k])),
        ) as Box["min"],
        max: [0, 1, 2].map((k) =>
          Math.max(...boxes.map(({ max }) => max[k])),
        ) as Box["max"],
      }
    : null;

const move = ({ x, y }: Point, d: Point, k = 1): Point => ({
  x: x + d.x * k,
  y: y + d.y * k,
});

const RIGHT = { x: 1, y: 0 };
const UP = { x: 0, y: 1 };

/**
 * The views are placed in first-angle projection, as in Europe: what is seen
 * from the left goes to the right, and what is seen from above goes below. The
 * origin is on the ground below the bottom bracket.
 */
export function createDrawing(job: DrawingJob): string {
  const { params: p, bike: g, cockpit: fitted, tracing, views } = job;
  const { boxes } = tracing;
  const whole = merge(Object.values(boxes)) ?? EMPTY;
  const cockpit = merge(
    ["FRAME", "COCKPIT"].flatMap((layer) => boxes[layer] ?? []),
  );
  const [x0, y0, z0] = whole.min;
  const [x1, y1, z1] = whole.max;
  const dxf = new DxfWriter(LAYERS, SCALE);
  const min = { x: Infinity, y: Infinity };
  const max = { x: -Infinity, y: -Infinity };
  const extend = ({ x, y }: Point) => {
    [min.x, min.y] = [Math.min(min.x, x), Math.min(min.y, y)];
    [max.x, max.y] = [Math.max(max.x, x), Math.max(max.y, y)];
  };

  const linear = (
    layer: string,
    label: string,
    a: Point,
    b: Point,
    along: Point,
    through: Point,
  ) => {
    const value = Math.abs((b.x - a.x) * along.x + (b.y - a.y) * along.y);
    // Two points at the same place have no dimension
    if (value < 0.05) return;
    extend(through);
    dxf.dimension(layer, {
      kind: "linear",
      a,
      b,
      along,
      through,
      label,
      value: written(value),
    });
  };
  /** Along both points; offset: to the left when going from a to b */
  const aligned = (
    layer: string,
    label: string,
    a: Point,
    b: Point,
    offset: number,
  ) => {
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    if (length < 0.05) return;
    const along = { x: (b.x - a.x) / length, y: (b.y - a.y) / length };
    const left = { x: -along.y, y: along.x };
    linear(layer, label, a, b, along, move(a, left, offset));
  };
  const caption = (text: string, x: number, y: number) => {
    dxf.text("TEXT", text, { x, y }, { height: 5, align: "center" });
    extend({ x, y: y - 20 });
  };
  /** The lines of the bike, with the origin of the view at a point */
  const outlines = (view: ViewSide, at: Point) => {
    for (const [layer, lines] of Object.entries(tracing.outlines[view] ?? {}))
      for (const line of lines) dxf.polyline(layer, line, at.x, at.y);
  };

  /** From the axes of the geometry to the ones of the drawing */
  const place = ({ x, y }: Point) => ({ x: x - g.bb.x, y: y + g.wheelRadius });
  const names = t.drawing;
  const bottom = Math.min(0, y0);
  const captionY = bottom - FIRST - 3 * STEP - 30;

  const drawSide = () => {
    outlines("side", { x: 0, y: 0 });
    const [r, bb, j, s, c, f] = [g.r, g.bb, g.j, g.s, g.c, g.f].map(place);
    const tubeTop = Math.max(tracing.reach, p.seattubeCT) + 40;
    const up = { x: -g.steerAxis.x, y: -g.steerAxis.y };
    /** Of the steering axis on the ground */
    const ground = move(s, up, -s.y / up.y);
    dxf.line("AXES", { x: x0 - 30, y: 0 }, { x: x1 + 30, y: 0 });
    dxf.line("AXES", move(bb, g.seatAxis, -40), move(bb, g.seatAxis, tubeTop));
    dxf.line("AXES", ground, move(s, up, 150));
    dxf.line("AXES", r, bb);
    for (const hub of [r, f]) {
      dxf.circle("AXES", hub, g.wheelRadius);
      dxf.line("AXES", move(hub, RIGHT, -40), move(hub, RIGHT, 40));
      dxf.line("AXES", move(hub, UP, -40), move(hub, UP, 40));
    }
    const crank = { x: Math.cos(job.crank), y: Math.sin(job.crank) };
    const left = x0 - FIRST;
    const below = bottom - FIRST;
    if (job.geometry) {
      const layer = "GEOMETRY_DIMS";
      const above = y1 + FIRST;
      const column = (k: number) => ({ x: left - k * STEP, y: 0 });
      linear(layer, names.bbDrop, r, bb, UP, column(0));
      linear(layer, names.bbHeight, { x: x0, y: 0 }, bb, UP, column(1));
      linear(layer, names.stack, bb, s, UP, column(2));
      const virtual = move(s, RIGHT, -g.effectiveTopTube);
      linear(layer, names.reach, bb, s, RIGHT, { x: 0, y: above });
      linear(layer, names.effectiveTopTube, virtual, s, RIGHT, {
        x: 0,
        y: above + STEP,
      });
      const contact = { x: f.x, y: 0 };
      linear(layer, names.trail, contact, ground, RIGHT, { x: 0, y: below });
      linear(layer, names.wheelbase, r, f, RIGHT, { x: 0, y: below - STEP });
      aligned(layer, names.chainStay, r, bb, -130);
      aligned(layer, names.frontCenter, bb, f, -130);
      aligned(layer, names.seattubeCT, bb, j, 90);
      aligned(layer, names.crankLength, bb, move(bb, crank, p.crankLength), 30);
      // The head tube ends at the fork, or at the cup which is below it
      if (g.headTubeLength > 0) {
        aligned(layer, names.headTube, s, place(g.h), 90);
      }
      aligned(layer, names.forkLength, c, f, 160);
      const foot = move(f, g.steerNormal, -p.forkOffset);
      aligned(layer, names.forkOffset, foot, f, -80);
      const angle = (
        label: string,
        vertex: Point,
        degrees: number,
        radius: number,
      ) =>
        dxf.dimension(layer, {
          kind: "angle",
          vertex,
          from: Math.PI * (1 - degrees / 180),
          to: Math.PI,
          radius,
          label,
          value: `${written(degrees)}°`,
        });
      angle("", bb, p.seattubeAngle, 320);
      dxf.line(layer, bb, move(bb, RIGHT, -330));
      angle("", ground, p.headtubeAngle, 200);
    }
    if (job.sizes) {
      const layer = "SIZE_DIMS";
      const line = { x: 0, y: below - 2 * STEP };
      const right = { x: x1 + FIRST, y: 0 };
      linear(
        layer,
        names.length,
        { x: x0, y: g.wheelRadius },
        { x: x1, y: g.wheelRadius },
        RIGHT,
        line,
      );
      linear(layer, names.height, { x: x1, y: 0 }, { x: x1, y: y1 }, UP, right);
      linear(
        layer,
        names.wheel,
        { x: f.x, y: 0 },
        { x: f.x, y: 2 * g.wheelRadius },
        UP,
        {
          x: x1 + FIRST - STEP + 10,
          y: 0,
        },
      );
      if (tracing.reach > p.seattubeCT) {
        const saddle = move(bb, g.seatAxis, tracing.reach);
        aligned(layer, names.saddle, bb, saddle, 90 + STEP);
      }
    }
    caption(t.views.side, (x0 + x1) / 2, captionY);
  };

  /** From the front or the rear; sign: of z, to the right */
  const drawEnd = (view: "front" | "rear", sign: number, x: number) => {
    outlines(view, { x, y: 0 });
    const [near, far] = [
      Math.min(sign * z0, sign * z1),
      Math.max(sign * z0, sign * z1),
    ];
    dxf.line("AXES", { x, y: bottom - 30 }, { x, y: y1 + 30 });
    dxf.line("AXES", { x: x + near - 30, y: 0 }, { x: x + far + 30, y: 0 });
    if (job.sizes) {
      const width = (
        label: string,
        from: number,
        to: number,
        y: number,
        line: number,
      ) =>
        linear(
          "SIZE_DIMS",
          label,
          { x: x + sign * from, y },
          { x: x + sign * to, y },
          RIGHT,
          { x, y: line },
        );
      const tire = p.tireWidth / 2;
      const middle = g.wheelRadius;
      width(
        names.tire,
        -tire,
        tire,
        middle - g.wheelRadius + tire,
        bottom - FIRST,
      );
      if (view === "front" && cockpit) {
        width(names.bar, cockpit.min[2], cockpit.max[2], s0(), y1 + FIRST);
      }
      const pedals = boxes.DRIVETRAIN;
      if (view === "rear" && pedals) {
        width(
          names.pedals,
          pedals.min[2],
          pedals.max[2],
          middle - p.bbDrop,
          bottom - FIRST - STEP,
        );
      }
    }
    extend({ x: x + near, y: y1 });
    extend({ x: x + far, y: y1 });
    caption(t.views[view], x, captionY);
  };
  /** Height of the top of the head tube, close to the one of the bar */
  const s0 = () => place(g.s).y;

  const drawTop = () => {
    // Below the side view, or in its place
    const y = views.length > 1 ? captionY - VIEW_GAP + z0 : 0;
    outlines("top", { x: 0, y });
    dxf.line("AXES", { x: x0 - 30, y }, { x: x1 + 30, y });
    dxf.line("AXES", { x: 0, y: y - z0 + 30 }, { x: 0, y: y - z1 - 30 });
    if (job.geometry) {
      linear(
        "GEOMETRY_DIMS",
        names.chainLine,
        { x: 0, y },
        { x: 0, y: y - job.chainLine },
        UP,
        { x: x0 - FIRST, y },
      );
    }
    if (job.sizes) {
      const [a, b] = [y - z1, y - z0].map((v) => ({ x: x1 - 200, y: v }));
      linear("SIZE_DIMS", names.width, a, b, UP, { x: x1 + FIRST, y });
    }
    extend({ x: x0, y: y - z0 });
    caption(t.views.top, (x0 + x1) / 2, y - z1 - FIRST);
  };

  const side = views.includes("side");
  const half = Math.max(-z0, z1);
  // Without the side view, the others come closer
  const leftOfSide = side ? x0 - FIRST - 3 * STEP : 0;
  const rightOfSide = side || views.includes("top") ? x1 + FIRST : 0;
  if (side) drawSide();
  if (views.includes("front"))
    drawEnd("front", -1, leftOfSide - VIEW_GAP - half);
  if (views.includes("rear")) drawEnd("rear", 1, rightOfSide + VIEW_GAP + half);
  if (views.includes("top")) drawTop();
  extend({ x: x0, y: y1 });
  extend({ x: x1, y: bottom });

  // Every value, for the ones which are hard to read on the views
  const mm = (v: number) => `${written(v)} mm`;
  const { chainStay, seattubeAngle, headtubeAngle, ...lengths } = p;
  const rows: [string, string][] = [
    [t.dimensions.chainStay, mm(chainStay)],
    ...(job.slot
      ? ([
          [t.controls.slotFront, mm(job.slot.min)],
          [t.controls.slotRear, mm(job.slot.max)],
        ] as [string, string][])
      : []),
    [t.dimensions.seattubeAngle, `${written(seattubeAngle)}°`],
    [t.dimensions.headtubeAngle, `${written(headtubeAngle)}°`],
    ...Object.entries(lengths).map(([key, v]): [string, string] => [
      t.dimensions[key as keyof GeometryParams],
      mm(v),
    ]),
    [t.saddle.height, mm(job.saddleHeight)],
    [t.cockpit.spacers, mm(fitted.spacers)],
    [t.cockpit.stemLength, mm(fitted.stemLength)],
    [t.cockpit.stemAngle, `${written(fitted.stemAngle)}°`],
    [t.cockpit.barWidth, mm(fitted.barWidth)],
    ...(fitted.kind === "flat"
      ? []
      : ([
          [t.cockpit.barReach, mm(fitted.barReach)],
          [t.cockpit.barFlare, `${written(fitted.barFlare)}°`],
        ] as [string, string][])),
    [t.values.wheelbase, mm(g.wheelbase)],
    [t.values.frontCenter, mm(g.frontCenter)],
    [t.values.trail, mm(g.trail)],
    [t.values.headTube, mm(g.headTubeLength)],
    [t.values.effectiveTopTube, mm(g.effectiveTopTube)],
    [t.values.bbHeight, mm(g.bbHeight)],
  ];
  const x = Math.max(max.x, x1 + FIRST) + VIEW_GAP;
  let y = y1;
  dxf.text("TEXT", job.name, { x, y }, { height: 7 });
  y -= 1.5 * LINE_HEIGHT;
  for (const note of names.notes) {
    dxf.text("TEXT", note, { x, y });
    y -= LINE_HEIGHT;
  }
  y -= LINE_HEIGHT / 2;
  for (const [label, value] of rows) {
    dxf.text("TEXT", label, { x, y });
    dxf.text("TEXT", value, { x: x + TABLE_WIDTH, y }, { align: "right" });
    y -= LINE_HEIGHT;
  }
  extend({ x: x + TABLE_WIDTH, y });
  extend({ x, y: y1 + 40 });
  return dxf.toString(
    move(min, { x: -50, y: -50 }),
    move(max, { x: 50, y: 50 }),
  );
}
