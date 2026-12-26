/**
 * Pure bike geometry: no rendering here.
 * Side view, in millimetres. Origin: rear axle, x: forward, y: up.
 */
export interface GeometryParams {
  stack: number;
  reach: number;
  chainStay: number;
  bbDrop: number;
  /** Center of the bottom bracket to the top of the seat tube */
  seattubeCT: number;
  /** Degrees */
  seattubeAngle: number;
  /** Degrees */
  headtubeAngle: number;
  /** Front axle to crown race, in a straight line */
  forkLength: number;
  forkOffset: number;
  /** Stack of the lower headset cup, between the crown race and the head tube */
  lowerHeadset: number;
  /** Mounted tire: its section is assumed to be round */
  tireWidth: number;
  crankLength: number;
}

export interface Point {
  x: number;
  y: number;
}

export interface BikeGeometry {
  /** Rear axle */
  r: Point;
  /** Bottom bracket */
  bb: Point;
  /** Seat tube top */
  j: Point;
  /** Head tube top */
  s: Point;
  /** Crown race of the fork, on the steering axis */
  c: Point;
  /** Head tube bottom */
  h: Point;
  /** Front axle */
  f: Point;
  /** Unit vector, up along the seat tube */
  seatAxis: Point;
  /** Unit vector, down along the steering axis */
  steerAxis: Point;
  /** Unit vector, perpendicular to the steering axis, forward */
  steerNormal: Point;
  /** Negative when the fork is above the head tube top */
  headTubeLength: number;
  wheelRadius: number;
  wheelbase: number;
  /** Bottom bracket to front axle */
  frontCenter: number;
  /** Bottom bracket above the ground */
  bbHeight: number;
  /** Ground distance between the steering axis and the front contact point */
  trail: number;
  effectiveTopTube: number;
}

/** 700C bead seat radius (ISO 622) */
export const RIM_RADIUS = 622 / 2;
export const wheelRadius = (tireWidth: number): number =>
  RIM_RADIUS + tireWidth;
export const SEAT_TUBE_RADIUS = 16;
export const MIN_HEAD_TUBE = 60;
/** The crown goes that far below its race */
const CROWN_CLEARANCE = 25;
/** Half height of the down tube, and some room for the tire */
const DOWN_TUBE_CLEARANCE = 20;
/** Below the lowest point of the pedal axle, to lean in a corner */
const MIN_PEDAL_HEIGHT = 75;

export type BikeStyle = "track" | "road";

export const ROAD_PARAMS: Readonly<GeometryParams> = {
  stack: 575,
  reach: 389,
  chainStay: 430,
  bbDrop: 72,
  seattubeCT: 530,
  seattubeAngle: 73.5,
  headtubeAngle: 72,
  forkLength: 395,
  forkOffset: 52,
  lowerHeadset: 0,
  tireWidth: 30,
  crankLength: 172.5,
};

/** Steep angles, short wheelbase, external headset */
export const TRACK_PARAMS: Readonly<GeometryParams> = {
  stack: 540,
  reach: 400,
  chainStay: 406,
  bbDrop: 60,
  seattubeCT: 530,
  seattubeAngle: 75.5,
  headtubeAngle: 74,
  forkLength: 365,
  forkOffset: 35,
  lowerHeadset: 12,
  tireWidth: 23,
  crankLength: 165,
};

export const DEFAULT_PARAMS: Readonly<
  Record<BikeStyle, Readonly<GeometryParams>>
> = { track: TRACK_PARAMS, road: ROAD_PARAMS };

export const deg2rad = (d: number): number => (Math.PI * d) / 180;

/** p + v * k */
export const along = (p: Point, v: Point, k: number): Point => ({
  x: p.x + v.x * k,
  y: p.y + v.y * k,
});

export const distance = (a: Point, b: Point): number =>
  Math.hypot(a.x - b.x, a.y - b.y);

function distanceToSegment(p: Point, a: Point, b: Point): number {
  const d = { x: b.x - a.x, y: b.y - a.y };
  const t = ((p.x - a.x) * d.x + (p.y - a.y) * d.y) / (d.x ** 2 + d.y ** 2);
  return distance(p, along(a, d, Math.max(0, Math.min(1, t))));
}

export function computeGeometry(p: GeometryParams): BikeGeometry {
  const sta = deg2rad(p.seattubeAngle);
  const hta = deg2rad(p.headtubeAngle);
  const seatAxis = { x: -Math.cos(sta), y: Math.sin(sta) };
  const steerAxis = { x: Math.cos(hta), y: -Math.sin(hta) };
  const steerNormal = { x: Math.sin(hta), y: Math.cos(hta) };

  const r = { x: 0, y: 0 };
  const bb = { x: Math.sqrt(p.chainStay ** 2 - p.bbDrop ** 2), y: -p.bbDrop };
  const j = along(bb, seatAxis, p.seattubeCT);
  const s = { x: bb.x + p.reach, y: bb.y + p.stack };

  // The front axle is on the parallel to the steering axis shifted by the
  // fork offset, at the same height as the rear axle.
  const shifted = along(s, steerNormal, p.forkOffset);
  const f = along(shifted, steerAxis, shifted.y / Math.sin(hta));

  // The crown is on the steering axis, at the fork length from the axle.
  const foot = along(f, steerNormal, -p.forkOffset);
  const c = along(
    foot,
    steerAxis,
    -Math.sqrt(p.forkLength ** 2 - p.forkOffset ** 2),
  );

  const h = along(c, steerAxis, -p.lowerHeadset);
  const radius = wheelRadius(p.tireWidth);

  return {
    r,
    bb,
    j,
    s,
    c,
    h,
    f,
    seatAxis,
    steerAxis,
    steerNormal,
    headTubeLength: (h.x - s.x) * steerAxis.x + (h.y - s.y) * steerAxis.y,
    wheelRadius: radius,
    wheelbase: f.x - r.x,
    frontCenter: distance(bb, f),
    bbHeight: radius - p.bbDrop,
    trail: (radius * Math.cos(hta) - p.forkOffset) / Math.sin(hta),
    effectiveTopTube: s.x - (bb.x - (s.y - bb.y) / Math.tan(sta)),
  };
}

/** Top of the drawn head tube, even if the fork is too long */
export const headTubeTop = (g: BikeGeometry): Point =>
  along(g.h, g.steerAxis, -Math.max(g.headTubeLength, MIN_HEAD_TUBE));

/** Reasons why such a bike could not be built. */
export function geometryWarnings(p: GeometryParams, g: BikeGeometry): string[] {
  const warnings: string[] = [];
  if (g.headTubeLength < MIN_HEAD_TUBE) {
    warnings.push(
      `Head tube too short (${Math.round(g.headTubeLength)}mm), drawn with ${MIN_HEAD_TUBE}mm`,
    );
  }
  if (distance(g.c, g.f) < g.wheelRadius + CROWN_CLEARANCE) {
    warnings.push("Fork too short: the front tire hits the crown");
  }
  // Distance from the rear axle to the seat tube axis
  const toSeatTube = Math.abs(g.bb.x * g.seatAxis.y - g.bb.y * g.seatAxis.x);
  if (toSeatTube < g.wheelRadius + SEAT_TUBE_RADIUS) {
    warnings.push("Rear tire would hit a straight seat tube");
  }
  // The down tube joins the head tube a bit above its bottom
  const toFrontAxle = distanceToSegment(
    g.f,
    g.bb,
    along(g.h, g.steerAxis, -30),
  );
  if (toFrontAxle < g.wheelRadius + DOWN_TUBE_CLEARANCE) {
    warnings.push("Front tire hits the down tube");
  }
  if (g.trail < 0) {
    warnings.push("Negative trail: the steering is unstable");
  }
  if (g.bbHeight - p.crankLength < MIN_PEDAL_HEIGHT) {
    warnings.push("Low pedals: they may hit the ground in corners");
  }
  if (p.seattubeCT > p.stack / g.seatAxis.y + 60) {
    warnings.push("Seat tube much higher than the head tube");
  }
  return warnings;
}
