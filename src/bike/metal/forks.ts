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
