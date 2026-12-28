import { along, type BikeGeometry, distance } from "../../geometry.ts";
import { Tube } from "../road/blend.ts";
import { at, curveThrough, splined, v3 } from "../shapes.ts";

/** [distance from the crown, half size] */
type Sizes = [number, number][];

export interface UnibodyFork {
  /** The blades go that far ahead of the steering axis below the crown */
  ahead: number;
  /** Half sizes of the blades, for a distance from the crown to the axle */
  fore: (crown: number, length: number) => Sizes;
  lateral: (crown: number, length: number) => Sizes;
  /** Further apart than for a tire of 23 mm */
  wider?: number;
  /** Half sizes of the crown race */
  race: [lateral: number, fore: number];
  raceLength?: number;
  exponent?: number;
  fillet?: number;
}

/** Moulded fork, whose blades and crown are one piece, up to the axle */
export function unibodyFork(g: BikeGeometry, shape: UnibodyFork): Tube[] {
  const { ahead, wider = 0, exponent = 2.6, fillet = 12 } = shape;
  const fromCrown = { x: g.f.x - g.c.x, y: g.f.y - g.c.y };
  const length = fromCrown.x * g.steerAxis.x + fromCrown.y * g.steerAxis.y;
  const offset = fromCrown.x * g.steerNormal.x + fromCrown.y * g.steerNormal.y;
  const position = (d: number, z: number) => {
    const shift =
      d < 45
        ? ahead * Math.max(0, (d - 15) / 30)
        : (offset - ahead) * ((d - 45) / (length - 45)) + ahead;
    return at(along(along(g.c, g.steerAxis, d), g.steerNormal, shift), z);
  };
  const crown = Math.min(
    15,
    Math.max(6, distance(g.c, g.f) - g.wheelRadius - 19),
  );
  const half: [number, number][] = [
    [length + 13, 55],
    [length - 25, 54.6],
    [length - 90, 51 + 0.3 * wider],
    [length * 0.5, 44.6 + 0.7 * wider],
    [105, 38.8 + wider],
    [62, 35.2 + wider],
    [38, 31 + wider],
    [21, 21 + 0.7 * wider],
  ];
  const curve = curveThrough([
    ...half.map(([d, z]) => position(d, z)),
    position(crown, 0),
    ...half.toReversed().map(([d, z]) => position(d, -z)),
  ]);
  /** A size known by its distance from the crown */
  const sized = (size: (d: number) => number) => {
    const point = v3();
    return (t: number) => {
      curve.getPointAt(Math.min(Math.max(t, 0), 1), point);
      return size(
        (point.x - g.c.x) * g.steerAxis.x + (point.y - g.c.y) * g.steerAxis.y,
      );
    };
  };
  const blades = new Tube(curve, {
    side: v3(g.steerNormal.x, g.steerNormal.y, 0),
    width: sized(
      splined(
        ...shape.fore(crown, length),
        // Round end
        [length + 6, 12],
        [length + 10, 9],
        [length + 13, 4],
      ),
    ),
    up: sized(splined(...shape.lateral(crown, length))),
    exponent,
    fillet,
    segments: 110,
    radial: 32,
    // Enough for smooth reflections around the tight curve of the crown
    samples: 220,
  });
  const [lateral, fore] = shape.race;
  const race = new Tube(
    curveThrough([
      at(g.c),
      at(along(g.c, g.steerAxis, shape.raceLength ?? 15)),
    ]),
    {
      side: v3(0, 0, 1),
      width: lateral,
      up: fore,
      fillet: 16,
      open: [true, false],
      segments: 10,
      radial: 44,
    },
  );
  return [race, blades];
}

export interface CrownFork {
  /** How far the blades are ahead of the steering axis at the crown */
  ahead: number;
  /** Then more and more, from there; by default straight to the axle */
  rake?: Sizes;
  /** Half distance between the blades at the crown, and at the axle */
  spread: [crown: number, axle: number];
  /** Half sizes of the blades, for a distance from the crown */
  fore: Sizes;
  lateral: Sizes;
  /**
   * Half sizes of the crown between them, its middle below the race, and how
   * far its shoulders are below the top of its arch
   */
  crown: { fore: number; up: number; below: number; arch: number };
  /** Radius of the seat of the headset */
  race: number;
  /** Top of the blades below the race, when it is not hidden in the crown */
  top?: number;
}

/** The blades stop that far above the axle, at their flat ends */
const TIP = 21;

/** Middle of a blade, at a distance from the crown along the steering axis */
export function bladePoint(g: BikeGeometry, shape: CrownFork, side: number) {
  const { ahead, rake, spread } = shape;
  const fromCrown = { x: g.f.x - g.c.x, y: g.f.y - g.c.y };
  const length = fromCrown.x * g.steerAxis.x + fromCrown.y * g.steerAxis.y;
  const offset = fromCrown.x * g.steerNormal.x + fromCrown.y * g.steerNormal.y;
  const last = rake?.at(-1);
  const curve = rake && splined(...rake);
  const shift = (d: number) => {
    if (!curve || !last) return ahead + (offset - ahead) * (d / length);
    // Any other rake keeps the same bend
    return ahead + ((offset - ahead) / last[1]) * curve((d / length) * last[0]);
  };
  const at3 = (d: number) =>
    at(
      along(along(g.c, g.steerAxis, d), g.steerNormal, shift(d)),
      side * (spread[0] + (spread[1] - spread[0]) * (d / length)),
    );
  return { at: at3, length };
}

/** Steel fork: two blades in a crown, see crown.ts for its lugs */
export function crownFork(g: BikeGeometry, shape: CrownFork): Tube[] {
  const { crown, spread, race } = shape;
  const normal = v3(g.steerNormal.x, g.steerNormal.y, 0);
  const blades = [1, -1].map((side) => {
    const { at: point, length } = bladePoint(g, shape, side);
    const [from, to] = [shape.top ?? crown.below - 4, length - TIP];
    const curve = curveThrough(
      Array.from({ length: 12 }, (_, i) =>
        point(from + ((to - from) * i) / 11),
      ),
    );
    const sized = (sizes: Sizes) => {
      const size = splined(...sizes);
      return (t: number) => size(from + t * (to - from));
    };
    return new Tube(curve, {
      side: normal,
      width: sized(shape.fore),
      up: sized(shape.lateral),
      fillet: 3,
      segments: 60,
      radial: 32,
      samples: 60,
    });
  });
  const middle = along(
    along(g.c, g.steerAxis, crown.below),
    g.steerNormal,
    0.6 * shape.ahead,
  );
  const z = spread[0] + 2;
  // Arched above the tire, with its shoulders below
  const arch = [-1, -0.55, 0, 0.55, 1].map((part) =>
    at(along(middle, g.steerAxis, crown.arch * (part ** 2 - 0.6)), part * z),
  );
  const bridge = new Tube(curveThrough(arch), {
    side: normal,
    width: crown.fore,
    up: crown.up,
    exponent: 2.6,
    fillet: 5,
    segments: 30,
    radial: 36,
  });
  const seat = new Tube(
    curveThrough([at(g.c), at(along(g.c, g.steerAxis, crown.below))]),
    {
      side: v3(0, 0, 1),
      width: race,
      up: race,
      fillet: 5,
      open: [true, false],
      segments: 8,
      radial: 44,
    },
  );
  return [seat, bridge, ...blades];
}
