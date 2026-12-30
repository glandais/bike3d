import { COCKPITS, type BarSizes } from "../cockpit.ts";
import { decimal, t } from "../i18n/i18n.ts";
import {
  FRAMES,
  barKind,
  barSizes,
  hasLevers,
  isOwnStem,
  type BarName,
  type Origin,
  type Parts,
  type PartSlot,
} from "../parts.ts";
import { PRESETS } from "../presets.ts";
import { SADDLES } from "../saddle.ts";
import type { PartText } from "./part-pages.ts";

/* Names of the parts, and what sets them apart */

/** The bike it comes from */
function originName(origin: Origin): string {
  if (origin === "track" || origin === "road") return t.parts.custom[origin];
  return PRESETS.find(({ model }) => model === origin)!.name;
}

export function barDetail(name: BarName, sizes: BarSizes): string {
  const [width, reach] = [sizes.barWidth, sizes.barReach].map(Math.round);
  if (barKind(name) === "flat") return t.parts.flat(width);
  if (barKind(name) === "integrated") return t.parts.onePiece(width);
  return (hasLevers(name) ? t.parts.drops : t.parts.trackDrops)(width, reach);
}

function stemDetail(name: Origin): string {
  const { stems } = t.parts;
  if (COCKPITS[name].stem === "quill") return stems.quill;
  return isOwnStem(name) ? stems.own : stems.threadless;
}

function postDetail(name: Origin): string {
  const { posts, setback } = t.parts;
  const back = Math.round(SADDLES[name].setback);
  return `${posts[FRAMES[name].post]}, ${setback(back)}`;
}

/** As it is in the catalogue */
const TEXTS: { [S in PartSlot]: (name: Parts[S]) => PartText } = {
  stem: (name) => ({ name: originName(name), detail: stemDetail(name) }),
  bar: (name) => {
    const { names } = t.parts;
    const detail = barDetail(name, barSizes(name));
    if (name === "flat" || name === "integrated") {
      return { name: names[name], detail };
    }
    return {
      name: name === "venge" ? names.aerofly : originName(name),
      detail,
    };
  },
  seatpost: (name) => ({ name: originName(name), detail: postDetail(name) }),
  saddle: (name) => ({
    name: name === "tarmac-sl8" ? t.parts.names.power : originName(name),
  }),
  wheels: (name) => ({ name: t.parts.wheels[name] }),
  crankset: (name) => ({ name: t.parts.cranksets[name] }),
  pedals: (name) => ({ name: t.parts.pedals[name] }),
};

export const partText = <S extends PartSlot>(
  slot: S,
  name: Parts[S],
): PartText => TEXTS[slot](name);

export const millimetres = (v: number): string =>
  decimal(Math.round(v * 10) / 10);
