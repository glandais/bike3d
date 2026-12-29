import type { RoadParts } from "./parts.ts";

/** Indexes from the smallest sprocket */
interface Gear {
  ring: number;
  cog: number;
}

/** rpm: the best cadence, and the ones between which nothing is shifted */
const BEST = 85;
const SLOWEST = 70;
const FASTEST = 100;
/** The other chainring has to be better than this: a ratio of cadences, log2 */
const OTHER_RING = 0.15;

/** Gear for a speed of the wheel, rad/s: the same one as long as it is fine */
export function chooseGear(
  { chainrings, cassette }: Pick<RoadParts, "chainrings" | "cassette">,
  wanted: Gear,
  wheelSpeed: number,
): Gear {
  const wheel = (Math.max(1e-3, wheelSpeed) * 30) / Math.PI;
  const cadence = ({ ring, cog }: Gear) =>
    (wheel * cassette[cog].teeth) / chainrings[ring].teeth;
  const now = cadence(wanted);
  if (now >= SLOWEST && now <= FASTEST) return wanted;
  const cost = (gear: Gear) =>
    Math.abs(Math.log2(cadence(gear) / BEST)) +
    (gear.ring === wanted.ring ? 0 : OTHER_RING);
  let best = wanted;
  chainrings.forEach((_, ring) =>
    cassette.forEach((_, cog) => {
      // The chain would be slack, or too much aslant
      const crossed =
        chainrings.length > 1 &&
        (ring === 0 ? cog < 2 : cog === cassette.length - 1);
      if (!crossed && cost({ ring, cog }) < cost(best)) best = { ring, cog };
    }),
  );
  return best;
}
