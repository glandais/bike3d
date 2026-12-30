/* The rider: size, and position on the bike; no rendering here */

/**
 * Where the hands are. level: on the hoods, with level forearms; paws: the
 * forearms lie on the tops. A flat bar has its grips instead of the hoods and
 * of the drops.
 */
export const HANDS = ["tops", "hoods", "level", "drops", "paws"] as const;
export type Hands = (typeof HANDS)[number];

export interface RiderState {
  shown: boolean;
  hands: Hands;
  /**
   * Wanted angle of the trunk, from the hips to the shoulders, with the ground,
   * in degrees; the arms limit it. The forearms set it with level and paws.
   */
  lean: number;
  /** cm; 0: the one for which the saddle is at the right height */
  height: number;
}

export const LEANS = { min: 10, max: 75 };

/**
 * Usual positions. Trunk: tests in a wind tunnel and on a velodrome give 45 to
 * 50° on the tops, 37° on the hoods, 25 to 30° in the drops. The ones of
 * tourists and couriers, more upright, are assumed.
 */
export const POSITIONS = {
  touring: { hands: "tops", lean: 52 },
  courier: { hands: "tops", lean: 60 },
  endurance: { hands: "hoods", lean: 43 },
  sport: { hands: "hoods", lean: 37 },
  drops: { hands: "drops", lean: 28 },
  aero: { hands: "level", lean: 28 },
  paws: { hands: "paws", lean: 28 },
} as const satisfies Record<string, { hands: Hands; lean: number }>;

export type Position = keyof typeof POSITIONS;

export const usualRider = (): RiderState => ({
  shown: false,
  ...POSITIONS.sport,
  height: 0,
});

/** The forearms, and not the rider, choose the angle of the trunk */
export const isLeanFree = (hands: Hands): boolean =>
  hands !== "level" && hands !== "paws";

/** The usual position which this one is, if any */
export function positionOf({ hands, lean }: RiderState): Position | null {
  const names = Object.keys(POSITIONS) as Position[];
  const same = (name: Position) =>
    POSITIONS[name].hands === hands &&
    (!isLeanFree(hands) || POSITIONS[name].lean === lean);
  return names.find(same) ?? null;
}

/** See SADDLES: the saddle is at 0.883 × the inseam, itself 0.47 × the height */
const SADDLE = 0.883 * 0.47;
/** The legs reach the pedals, without a knee which goes too high */
const SHORTEST = 0.95;
const TALLEST = 1.12;

/** Height of the rider for a height of the saddle, mm to cm */
export const fittedHeight = (saddleHeight: number): number =>
  Math.round(saddleHeight / SADDLE / 10);

/** What can be chosen for a height of the saddle, cm */
export const heightLimits = (saddleHeight: number): [number, number] => {
  const fitted = saddleHeight / SADDLE / 10;
  return [Math.ceil(SHORTEST * fitted), Math.floor(TALLEST * fitted)];
};

/** The one which is drawn, cm */
export function riderHeight({ height }: RiderState, saddle: number): number {
  if (!height) return fittedHeight(saddle);
  const [min, max] = heightLimits(saddle);
  return Math.min(Math.max(height, min), max);
}
